// Stickers, Music, Voice-over and Sound effects panels.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect, useRef, useState } from 'react';
import { PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';

import { EditorEngine } from '../../../../modules/editor-engine';
import { useEditor } from '../../../state/editorStore';
import type { SfxName } from '../../../state/types';
import { colors, font, formatTime, radius } from '../../../theme';
import { AppText } from '../../components/AppText';
import { GradientButton } from '../../components/Buttons';
import { Label, SliderRow } from '../../components/Controls';
import { Panel } from '../../components/Panel';
import { PressableScale } from '../../components/PressableScale';
import { toast } from '../../components/Toast';
import { useSelectedAudio } from './useSelected';

const EMOJI = [
  '😂', '🤣', '😍', '🥰', '😘', '😎', '🤩', '😱', '😳', '🥺', '😭', '😡', '🤬', '🤯', '🙄', '😏',
  '👀', '🔥', '💯', '✨', '⚡', '💥', '💔', '❤️', '💖', '👑', '🙏', '👏', '👍', '👎', '🤝', '💪',
  '🎉', '🎶', '📌', '✅', '❌', '⚠️', '➡️', '⬇️', '👉', '🫣', '🤫', '🤔', '💀', '🙌', '🌟', '😤',
];

export function StickerPanel({ onClose }: { onClose: () => void }) {
  const addSticker = useEditor((s) => s.addSticker);
  const pickPng = async () => {
    try {
      const [img] = await EditorEngine.pickMedia('image', false);
      if (img) addSticker('', img.uri);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Panel title="Stickers & emoji" onClose={onClose}>
      <View style={styles.grid}>
        {EMOJI.map((e) => (
          <PressableScale key={e} onPress={() => addSticker(e)} style={styles.emoji}>
            <AppText style={{ fontSize: 26 }}>{e}</AppText>
          </PressableScale>
        ))}
      </View>
      <GradientButton small label="Add my PNG sticker" icon="image-plus" onPress={pickPng} style={{ marginTop: 14 }} />
    </Panel>
  );
}

export function AudioPanel({ onClose }: { onClose: () => void }) {
  const a = useSelectedAudio();
  const addAudio = useEditor((s) => s.addAudio);
  const update = useEditor((s) => s.updateAudio);
  const pick = async () => {
    try {
      const list = await EditorEngine.pickMedia('audio', false);
      if (list[0]) addAudio(list[0], 'music', 0);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  return (
    <Panel title={a ? a.name : 'Music'} onClose={onClose}>
      {!a && (
        <>
          <AppText variant="body">Add a song from your phone. It starts at 0:00 and is trimmed to the video length. Drag it on the timeline to move it.</AppText>
          <GradientButton label="Pick a song" icon="music-note-plus" onPress={pick} style={{ marginTop: 16 }} />
        </>
      )}
      {a && (
        <>
          <SliderRow label="Volume" value={a.volume} min={0} max={2} step={0.01} onChange={(v) => update(a.id, { volume: v }, 'avol')} format={(v) => `${Math.round(v * 100)}%`} />
          <SliderRow label="Fade in" value={a.fadeIn / 1000} min={0} max={5} step={0.1} onChange={(v) => update(a.id, { fadeIn: Math.round(v * 1000) }, 'afi')} format={(v) => `${v.toFixed(1)}s`} />
          <SliderRow label="Fade out" value={a.fadeOut / 1000} min={0} max={5} step={0.1} onChange={(v) => update(a.id, { fadeOut: Math.round(v * 1000) }, 'afo')} format={(v) => `${v.toFixed(1)}s`} />
          <AppText variant="caption" style={{ marginTop: 10 }}>
            Length {formatTime(a.trimOut - a.trimIn)} · starts at {formatTime(a.timelineStart)} · drag edges on the timeline to trim
          </AppText>
        </>
      )}
    </Panel>
  );
}

export function VoicePanel({ onClose }: { onClose: () => void }) {
  const addAudio = useEditor((s) => s.addAudio);
  const [recording, setRecording] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  const startAt = useRef(0);
  const startedPlayhead = useRef(0);

  useEffect(() => {
    if (!recording) return;
    const t = setInterval(() => setElapsed(Date.now() - startAt.current), 100);
    return () => clearInterval(t);
  }, [recording]);

  const start = async () => {
    try {
      if (Platform.OS === 'android') {
        const r = await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.RECORD_AUDIO);
        if (r !== PermissionsAndroid.RESULTS.GRANTED) return toast.error('Microphone permission is needed');
      }
      startedPlayhead.current = useEditor.getState().playhead;
      await EditorEngine.previewPause();
      await EditorEngine.startVoiceRecording();
      startAt.current = Date.now();
      setElapsed(0);
      setRecording(true);
      // Play the video while recording so you can talk over it (preview audio may be heard in the mic: use earphones).
      EditorEngine.previewPlay().catch(() => {});
    } catch (e) {
      toast.error(`Mic: ${(e as Error).message}`);
    }
  };
  const stop = async () => {
    try {
      EditorEngine.previewPause().catch(() => {});
      const r = await EditorEngine.stopVoiceRecording();
      setRecording(false);
      addAudio({ uri: r.uri, durationMs: r.durationMs, name: 'Voice-over' }, 'voice', startedPlayhead.current);
      toast.success('Voice-over added');
    } catch (e) {
      setRecording(false);
      toast.error((e as Error).message);
    }
  };
  return (
    <Panel title="Voice-over" onClose={onClose}>
      <View style={{ alignItems: 'center', paddingVertical: 10 }}>
        <PressableScale onPress={recording ? stop : start} style={[styles.rec, recording && styles.recOn]}>
          <MaterialCommunityIcons name={recording ? 'stop' : 'microphone'} size={36} color="#fff" />
        </PressableScale>
        <AppText variant="title" style={{ marginTop: 12 }}>{recording ? formatTime(elapsed) : 'Tap to record'}</AppText>
        <AppText variant="caption" style={{ marginTop: 4, textAlign: 'center' }}>Recording starts at the playhead. Use earphones so the video sound is not recorded.</AppText>
      </View>
    </Panel>
  );
}

const SFX: { id: SfxName; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }[] = [
  { id: 'whoosh', label: 'Whoosh', icon: 'weather-windy' },
  { id: 'swish', label: 'Swish', icon: 'flash-outline' },
  { id: 'pop', label: 'Pop', icon: 'circle-double' },
  { id: 'ding', label: 'Ding', icon: 'bell-ring-outline' },
  { id: 'boom', label: 'Boom', icon: 'bomb' },
  { id: 'click', label: 'Click', icon: 'gesture-tap' },
];

export function SfxPanel({ onClose }: { onClose: () => void }) {
  const addAudio = useEditor((s) => s.addAudio);
  return (
    <Panel title="Sound effects" onClose={onClose}>
      <Label>Added at the playhead</Label>
      <View style={styles.sfxGrid}>
        {SFX.map((s) => (
          <PressableScale key={s.id} style={styles.sfx} onPress={() => {
            addAudio({ uri: `sfx:${s.id}`, durationMs: EditorEngine.sfxDurations[s.id] ?? 500, name: s.label }, 'sfx');
            toast.success(`${s.label} added`);
          }}>
            <MaterialCommunityIcons name={s.icon} size={24} color={colors.trackSfx} />
            <AppText style={styles.sfxLabel}>{s.label}</AppText>
          </PressableScale>
        ))}
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  emoji: { width: 44, height: 44, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  rec: { width: 84, height: 84, borderRadius: 42, backgroundColor: colors.danger, alignItems: 'center', justifyContent: 'center', borderWidth: 4, borderColor: 'rgba(255,255,255,0.15)' },
  recOn: { backgroundColor: '#B91C1C', borderColor: colors.danger },
  sfxGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  sfx: { width: '30.5%', paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  sfxLabel: { fontFamily: font.semibold, fontSize: 12, color: colors.text },
});
