// Multi-track timeline. The playhead is fixed in the centre; scrolling the tracks seeks.
// Rows: ruler, main video (filmstrip), text, stickers, audio (waveform), effects.
// Pinch to zoom. Tap an item to select it; selected items show trim handles.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useCallback, useEffect, useMemo, useRef } from 'react';
import { Pressable, StyleSheet, useWindowDimensions, View, type NativeScrollEvent, type NativeSyntheticEvent, type ScrollViewInstance } from 'react-native';
import { GestureDetector, ScrollView, usePinchGesture } from 'react-native-gesture-handler';

import { preview } from '../../../engine/usePreviewSync';
import { useEditor } from '../../../state/editorStore';
import { audios, clipDuration, effects, projectDuration, stickers, texts, videos } from '../../../state/project';
import type { AudioItem, TextItem } from '../../../state/types';
import { colors, font, formatTime } from '../../../theme';
import { AppText } from '../../components/AppText';
import { Filmstrip } from './Filmstrip';
import { TrackBlock } from './TrackBlock';
import { Waveform } from './Waveform';

const RULER_H = 20;
const VIDEO_H = 54;
const TEXT_H = 24;
const STICKER_H = 22;
const AUDIO_H = 30;
const FX_H = 18;
const GAP = 6;

/** Pack overlapping items into rows so nothing hides behind something else. */
function lanes<T extends { timelineStart: number }>(items: T[], len: (x: T) => number): (T & { lane: number })[] {
  const ends: number[] = [];
  return [...items].sort((a, b) => a.timelineStart - b.timelineStart).map((it) => {
    let lane = ends.findIndex((e) => e <= it.timelineStart);
    if (lane < 0) { lane = ends.length; ends.push(0); }
    ends[lane] = it.timelineStart + len(it);
    return { ...it, lane };
  });
}

export function Timeline({ onAddClip, onTransitionPress, onToggleMuteAll }: { onAddClip: () => void; onTransitionPress: (clipId: string) => void; onToggleMuteAll: () => void }) {
  const { width: screenW } = useWindowDimensions();
  const project = useEditor((s) => s.project)!;
  const playhead = useEditor((s) => s.playhead);
  const pps = useEditor((s) => s.pxPerSec);
  const selection = useEditor((s) => s.selection);
  const { select, setZoom, updateVideo, updateText, updateAudio, updateEffect } = useEditor.getState();

  const scroll = useRef<ScrollViewInstance>(null);
  const dragging = useRef(false);
  const momentum = useRef(false);
  const lastSeek = useRef(0);
  const pinchBase = useRef(pps);

  const pad = screenW / 2;
  const total = projectDuration(project);
  const px = (ms: number) => (ms / 1000) * pps;
  const ms = (pxv: number) => (pxv / pps) * 1000;
  const contentW = px(total) + screenW;

  const textLanes = useMemo(() => lanes<TextItem>(texts(project), (t) => t.duration), [project]);
  const stickerLanes = useMemo(() => lanes<TextItem>(stickers(project), (t) => t.duration), [project]);
  const audioLanes = useMemo(() => lanes<AudioItem>(audios(project), (a) => a.trimOut - a.trimIn), [project]);
  const fxLanes = useMemo(() => lanes(effects(project), (e) => e.duration), [project]);
  const nText = Math.max(1, ...textLanes.map((t) => t.lane + 1));
  const nSticker = stickerLanes.length ? Math.max(...stickerLanes.map((t) => t.lane + 1)) : 0;
  const nAudio = Math.max(1, ...audioLanes.map((t) => t.lane + 1));
  const nFx = fxLanes.length ? Math.max(...fxLanes.map((t) => t.lane + 1)) : 0;

  const yVideo = RULER_H + 4;
  const yText = yVideo + VIDEO_H + GAP;
  const ySticker = yText + nText * (TEXT_H + 3) + GAP;
  const yAudio = ySticker + nSticker * (STICKER_H + 3) + (nSticker ? GAP : 0);
  const yFx = yAudio + nAudio * (AUDIO_H + 3) + GAP;
  const contentH = yFx + nFx * (FX_H + 3) + 10;

  // Follow the playhead while playing / after programmatic seeks.
  useEffect(() => {
    if (dragging.current || momentum.current) return;
    scroll.current?.scrollTo({ x: px(playhead), animated: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [playhead, pps]);

  const onScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    if (!dragging.current && !momentum.current) return;
    const t = Math.max(0, Math.min(total, (e.nativeEvent.contentOffset.x / pps) * 1000));
    useEditor.getState().setPlayhead(t);
    const now = Date.now();
    if (now - lastSeek.current > 60) {
      lastSeek.current = now;
      preview.seek(t, true);
    }
  }, [total, pps]);
  const settle = () => preview.seek(useEditor.getState().playhead, false);

  const pinch = usePinchGesture({
    runOnJS: true,
    onBegin: () => { pinchBase.current = useEditor.getState().pxPerSec; },
    onUpdate: (e) => setZoom(pinchBase.current * e.scale),
  });

  // Ruler ticks adapt to the zoom level.
  const step = pps >= 160 ? 0.5 : pps >= 60 ? 1 : pps >= 30 ? 2 : pps >= 15 ? 5 : 10;
  const ticks = Math.floor(total / 1000 / step) + 1;

  const sel = (kind: NonNullable<typeof selection>['kind'], id: string) => selection?.kind === kind && selection.id === id;
  const toggle = (kind: NonNullable<typeof selection>['kind'], id: string) => select(sel(kind, id) ? null : ({ kind, id } as never));

  return (
    <View style={styles.wrap}>
      <GestureDetector gesture={pinch}>
        <ScrollView
          ref={scroll}
          horizontal
          showsHorizontalScrollIndicator={false}
          onScroll={onScroll}
          scrollEventThrottle={16}
          onScrollBeginDrag={() => { dragging.current = true; preview.pause(); }}
          onScrollEndDrag={() => { dragging.current = false; setTimeout(() => { if (!momentum.current) settle(); }, 50); }}
          onMomentumScrollBegin={() => { momentum.current = true; }}
          onMomentumScrollEnd={() => { momentum.current = false; settle(); }}
          contentContainerStyle={{ width: contentW, height: contentH }}
        >
          <Pressable style={StyleSheet.absoluteFill} onPress={() => select(null)} />
          {/* Ruler */}
          {Array.from({ length: ticks }).map((_, i) => {
            const x = pad + px(i * step * 1000);
            return (
              <View key={i} style={[styles.tick, { left: x }]}>
                <View style={styles.tickLine} />
                {i % (step < 1 ? 2 : 1) === 0 && <AppText style={styles.tickLabel}>{formatTime(i * step * 1000, false)}</AppText>}
              </View>
            );
          })}

          {/* Main video track */}
          {videos(project).map((v, i, all) => {
            const w = px(clipDuration(v));
            const isLast = i === all.length - 1;
            return (
              <View key={v.id}>
                <TrackBlock
                  left={pad + px(v.timelineStart) + 1}
                  width={w - 2}
                  height={VIDEO_H}
                  top={yVideo}
                  color={colors.trackVideo}
                  selected={sel('video', v.id)}
                  onPress={() => toggle('video', v.id)}
                  onLongPress={() => { Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {}); select({ kind: 'video', id: v.id }); }}
                  clampTrim={(side, dx) => {
                    const d = ms(dx) * v.speed;
                    if (side === 'l') return px(Math.max(-v.trimIn, Math.min(v.trimOut - v.trimIn - 100, d)) / v.speed);
                    const maxOut = v.type === 'image' ? 60000 : v.srcDuration;
                    return px(Math.max(-(v.trimOut - v.trimIn - 100), Math.min(maxOut - v.trimOut, d)) / v.speed);
                  }}
                  onTrimEnd={(side, dx) => {
                    const d = Math.round(ms(dx) * v.speed);
                    if (side === 'l') updateVideo(v.id, { trimIn: Math.max(0, Math.min(v.trimOut - 100, v.trimIn + d)) });
                    else {
                      const out = Math.max(v.trimIn + 100, v.trimOut + d);
                      updateVideo(v.id, v.type === 'image' ? { trimOut: out, srcDuration: Math.max(out, v.srcDuration) } : { trimOut: Math.min(v.srcDuration, out) });
                    }
                  }}
                >
                  {(bw) => (
                    <>
                      <Filmstrip src={v.src} trimIn={v.trimIn} trimOut={v.trimOut} width={Math.max(8, bw)} height={VIDEO_H} />
                      <View style={styles.clipBadges}>
                        {v.speed !== 1 && <AppText style={styles.badge}>{v.speed}x</AppText>}
                        {v.volume === 0 && <MaterialCommunityIcons name="volume-off" size={11} color="#fff" />}
                        {v.filter !== 'none' && <MaterialCommunityIcons name="palette" size={11} color="#fff" />}
                      </View>
                      {v.keyframes.map((k) => (
                        <View key={k.t} style={[styles.kf, { left: px(k.t) - 4 }]} />
                      ))}
                    </>
                  )}
                </TrackBlock>
                {!isLast && (
                  <Pressable
                    onPress={() => onTransitionPress(v.id)}
                    style={[styles.transition, { left: pad + px(v.timelineStart + clipDuration(v)) - 12, top: yVideo + VIDEO_H / 2 - 12 }, v.transitionOut && styles.transitionOn]}
                    hitSlop={6}
                  >
                    <MaterialCommunityIcons name={v.transitionOut ? 'transition' : 'plus'} size={13} color={v.transitionOut ? '#fff' : colors.primaryDeep} />
                  </Pressable>
                )}
              </View>
            );
          })}
          <Pressable onPress={onAddClip} style={[styles.addClip, { left: pad + px(total) + 8, top: yVideo + 8 }]}>
            <MaterialCommunityIcons name="plus" size={22} color="#fff" />
          </Pressable>

          {/* Text track */}
          {textLanes.map((t) => (
            <TrackBlock
              key={t.id}
              left={pad + px(t.timelineStart)}
              width={px(t.duration)}
              height={TEXT_H}
              top={yText + t.lane * (TEXT_H + 3)}
              color={t.role === 'cta' ? '#4B5563' : t.style.box ?? colors.trackText}
              selected={sel('text', t.id)}
              movable
              onPress={() => toggle('text', t.id)}
              onMoveEnd={(dx) => updateText(t.id, { timelineStart: Math.max(0, Math.round(t.timelineStart + ms(dx))) })}
              onTrimEnd={(side, dx) => {
                const d = Math.round(ms(dx));
                if (side === 'l') updateText(t.id, { timelineStart: Math.max(0, t.timelineStart + Math.min(d, t.duration - 200)), duration: Math.max(200, t.duration - d) });
                else updateText(t.id, { duration: Math.max(200, t.duration + d) });
              }}
            >
              {() => (
                <View style={styles.textInner}>
                  <MaterialCommunityIcons name={t.role === 'caption' ? 'closed-caption' : 'format-text'} size={12} color="#fff" />
                  <AppText numberOfLines={1} style={styles.itemLabel}>{t.text}</AppText>
                </View>
              )}
            </TrackBlock>
          ))}

          {/* Stickers */}
          {stickerLanes.map((t) => (
            <TrackBlock
              key={t.id}
              left={pad + px(t.timelineStart)}
              width={px(t.duration)}
              height={STICKER_H}
              top={ySticker + t.lane * (STICKER_H + 3)}
              color={colors.trackSticker}
              selected={sel('sticker', t.id)}
              movable
              onPress={() => toggle('sticker', t.id)}
              onMoveEnd={(dx) => updateText(t.id, { timelineStart: Math.max(0, Math.round(t.timelineStart + ms(dx))) })}
              onTrimEnd={(side, dx) => {
                const d = Math.round(ms(dx));
                if (side === 'l') updateText(t.id, { timelineStart: Math.max(0, t.timelineStart + Math.min(d, t.duration - 200)), duration: Math.max(200, t.duration - d) });
                else updateText(t.id, { duration: Math.max(200, t.duration + d) });
              }}
            >
              {() => <AppText numberOfLines={1} style={[styles.itemLabel, { paddingHorizontal: 6 }]}>{t.image ? '🖼️ sticker' : t.text}</AppText>}
            </TrackBlock>
          ))}

          {/* Audio */}
          {audioLanes.map((a) => {
            const c = a.kind === 'voice' ? colors.trackVoice : a.kind === 'sfx' ? colors.trackSfx : colors.trackAudio;
            return (
              <TrackBlock
                key={a.id}
                left={pad + px(a.timelineStart)}
                width={px(a.trimOut - a.trimIn)}
                height={AUDIO_H}
                top={yAudio + a.lane * (AUDIO_H + 3)}
                color={c + '55'}
                selected={sel('audio', a.id)}
                movable
                onPress={() => toggle('audio', a.id)}
                onMoveEnd={(dx) => updateAudio(a.id, { timelineStart: Math.max(0, Math.round(a.timelineStart + ms(dx))) })}
                clampTrim={(side, dx) => {
                  const d = ms(dx);
                  if (side === 'l') return px(Math.max(-a.trimIn, Math.min(a.trimOut - a.trimIn - 100, d)));
                  return px(Math.max(-(a.trimOut - a.trimIn - 100), Math.min(a.srcDuration - a.trimOut, d)));
                }}
                onTrimEnd={(side, dx) => {
                  const d = Math.round(ms(dx));
                  if (side === 'l') {
                    const nd = Math.max(-a.trimIn, Math.min(a.trimOut - a.trimIn - 100, d));
                    updateAudio(a.id, { trimIn: a.trimIn + nd, timelineStart: Math.max(0, a.timelineStart + nd) });
                  } else updateAudio(a.id, { trimOut: Math.max(a.trimIn + 100, Math.min(a.srcDuration, a.trimOut + d)) });
                }}
              >
                {(bw) => (
                  <>
                    <Waveform src={a.src} trimIn={a.trimIn} trimOut={a.trimOut} width={bw} height={AUDIO_H} color={c} />
                    <View style={styles.audioLabel}>
                      <MaterialCommunityIcons name={a.kind === 'voice' ? 'microphone' : a.kind === 'sfx' ? 'lightning-bolt' : 'music-note'} size={11} color="#fff" />
                      <AppText numberOfLines={1} style={styles.itemLabel}>{a.name}</AppText>
                    </View>
                  </>
                )}
              </TrackBlock>
            );
          })}

          {/* Effects */}
          {fxLanes.map((e) => (
            <TrackBlock
              key={e.id}
              left={pad + px(e.timelineStart)}
              width={px(e.duration)}
              height={FX_H}
              top={yFx + e.lane * (FX_H + 3)}
              color={e.effect === 'edge_glow' ? e.color + 'AA' : colors.trackFx + 'AA'}
              selected={sel('effect', e.id)}
              movable
              onPress={() => toggle('effect', e.id)}
              onMoveEnd={(dx) => updateEffect(e.id, { timelineStart: Math.max(0, Math.round(e.timelineStart + ms(dx))) })}
              onTrimEnd={(side, dx) => {
                const d = Math.round(ms(dx));
                if (side === 'l') updateEffect(e.id, { timelineStart: Math.max(0, e.timelineStart + Math.min(d, e.duration - 100)), duration: Math.max(100, e.duration - d) });
                else updateEffect(e.id, { duration: Math.max(100, e.duration + d) });
              }}
            >
              {() => <AppText numberOfLines={1} style={[styles.itemLabel, { fontSize: 9, paddingHorizontal: 5 }]}>{e.effect.replace('_', ' ')}</AppText>}
            </TrackBlock>
          ))}
        </ScrollView>
      </GestureDetector>
      {/* Fixed on the left like InShot: mute / unmute the original sound of every clip. */}
      {videos(project).length > 0 && (() => {
        const muted = videos(project).every((c) => c.volume === 0);
        return (
          <Pressable onPress={onToggleMuteAll} hitSlop={6} style={[styles.muteAll, { top: yVideo + VIDEO_H / 2 - 24 }, muted && styles.muteAllOn]}>
            <MaterialCommunityIcons name={muted ? 'volume-off' : 'volume-high'} size={18} color={muted ? '#fff' : colors.primaryDeep} />
            <AppText style={[styles.muteLabel, muted && { color: '#fff' }]}>{muted ? 'Muted' : 'Mute'}</AppText>
          </Pressable>
        );
      })()}

      {/* Fixed centre playhead */}
      <View pointerEvents="none" style={[styles.playhead, { left: pad - 1, height: contentH }]}>
        <View style={styles.playheadKnob} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: colors.bg },
  muteAll: {
    position: 'absolute', left: 10, width: 52, height: 48, borderRadius: 12, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong,
  },
  muteAllOn: { backgroundColor: colors.danger, borderColor: colors.danger },
  muteLabel: { fontFamily: font.semibold, fontSize: 9.5, color: colors.primaryDeep, marginTop: 1 },
  tick: { position: 'absolute', top: 0, height: RULER_H, alignItems: 'flex-start' },
  tickLine: { width: 1, height: 6, backgroundColor: colors.borderStrong },
  tickLabel: { fontFamily: font.medium, fontSize: 9, color: colors.muted, marginLeft: -8, marginTop: 1 },
  playhead: { position: 'absolute', top: 0, width: 2, backgroundColor: colors.playhead, borderRadius: 1 },
  playheadKnob: { position: 'absolute', top: -2, left: -5, width: 12, height: 12, borderRadius: 6, backgroundColor: colors.playhead },
  clipBadges: { position: 'absolute', left: 4, bottom: 3, flexDirection: 'row', gap: 4, alignItems: 'center' },
  badge: { fontFamily: font.bold, fontSize: 9, color: '#fff', backgroundColor: 'rgba(0,0,0,0.55)', paddingHorizontal: 4, borderRadius: 4 },
  kf: { position: 'absolute', top: 2, width: 8, height: 8, backgroundColor: colors.warning, transform: [{ rotate: '45deg' }] },
  transition: {
    position: 'absolute', width: 24, height: 24, borderRadius: 6, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.borderStrong, alignItems: 'center', justifyContent: 'center',
    zIndex: 10, elevation: 6,
  },
  transitionOn: { backgroundColor: colors.accent },
  addClip: { position: 'absolute', width: 38, height: 38, borderRadius: 10, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  textInner: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 6, flex: 1 },
  itemLabel: { fontFamily: font.semibold, fontSize: 10.5, color: '#fff', flexShrink: 1 },
  audioLabel: { flexDirection: 'row', alignItems: 'center', gap: 3, paddingHorizontal: 6, paddingTop: 2 },
});
