// The "better than InShot" panels: My Style, Auto-captions, Effects, Silence cut, Beat sync.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { beatFlashes, detectBeats, findSilences, removeSilences, snapCutsToBeats, type SilenceRegion } from '../../../features/audioSmart';
import { segmentsToCaptions, transcribe } from '../../../features/captions';
import { applyMyStyle, DEFAULT_MY_STYLE, type MyStyleOptions } from '../../../features/myStyle';
import { useEditor, withTracks } from '../../../state/editorStore';
import { audios, effects, projectDuration, texts, videos } from '../../../state/project';
import { getSettings, setSettings } from '../../../state/storage';
import type { EffectName } from '../../../state/types';
import { colors, font, formatTime, radius } from '../../../theme';
import { AppText } from '../../components/AppText';
import { GhostButton, GradientButton } from '../../components/Buttons';
import { Chip, ChipRow, Label, Segmented, SliderRow, Swatches } from '../../components/Controls';
import { Panel } from '../../components/Panel';
import { PressableScale } from '../../components/PressableScale';
import { toast } from '../../components/Toast';
import { useSelectedEffect } from './useSelected';

type P = { onClose: () => void };

export function MyStylePanel({ onClose }: P) {
  const commit = useEditor((s) => s.commit);
  const nCaptions = useEditor((s) => (s.project ? texts(s.project).filter((t) => t.role !== 'cta').length : 0));
  const [o, setO] = useState<MyStyleOptions>({ ...DEFAULT_MY_STYLE, ctaText: getSettings().ctaText });
  const toggle = (k: keyof Omit<MyStyleOptions, 'ctaText'>) => setO({ ...o, [k]: !o[k] });
  return (
    <Panel title="✨ My Style" onClose={onClose}>
      <AppText variant="body">
        One tap: big pop-in caption boxes with emoji (lower screen), mood colours, matching edge glow, shake & zoom on key moments,
        flash + zoom + whoosh at mood switches, soft flash/swish at cuts and a {o.ctaText} pill in the last 3 s.
      </AppText>
      {nCaptions === 0 && (
        <View style={styles.warn}>
          <MaterialCommunityIcons name="closed-caption-outline" size={16} color={colors.warning} />
          <AppText variant="caption" style={{ color: colors.warning, flex: 1 }}>No captions yet. Run Auto-captions first (or add texts) for mood colours & glow.</AppText>
        </View>
      )}
      <Label>Include</Label>
      <ChipRow>
        <Chip label="Edge glow" active={o.glow} onPress={() => toggle('glow')} />
        <Chip label="Shake / zoom" active={o.shake} onPress={() => toggle('shake')} />
        <Chip label="Cut flash + swish" active={o.sceneCutFx} onPress={() => toggle('sceneCutFx')} />
        <Chip label="CTA pill" active={o.ctaPill} onPress={() => toggle('ctaPill')} />
      </ChipRow>
      <GradientButton label="Apply My Style" icon="auto-fix" style={{ marginTop: 18 }} onPress={() => {
        commit((p) => applyMyStyle(p, o));
        toast.success('My Style applied — everything stays editable');
        onClose();
      }} />
    </Panel>
  );
}

export function CaptionsPanel({ onClose }: P) {
  const project = useEditor((s) => s.project!);
  const commit = useEditor((s) => s.commit);
  const addText = useEditor((s) => s.addText);
  const settings = getSettings();
  const [lang, setLang] = useState(settings.captionLanguage);
  const [busy, setBusy] = useState<string | null>(null);
  const existing = texts(project).filter((t) => t.role === 'caption').length;

  const run = async () => {
    try {
      setSettings({ captionLanguage: lang });
      const segs = await transcribe(project, getSettings().captionServerUrl, lang, setBusy);
      const caps = segmentsToCaptions(segs);
      if (!caps.length) { toast('No speech found'); return; }
      commit((p) => withTracks(p, { t: [...texts(p).filter((t) => t.role !== 'caption'), ...caps] }));
      toast.success(`${caps.length} captions added`);
      onClose();
    } catch (e) {
      toast.error(`Captions: ${(e as Error).message}`);
    } finally {
      setBusy(null);
    }
  };

  return (
    <Panel title="Auto-captions" onClose={onClose}>
      <AppText variant="body">Hindi + English captions with word timing, 5–6 words each, mood-coloured. Every caption stays editable.</AppText>
      <Label>Language</Label>
      <Segmented options={[{ value: 'auto', label: 'Auto (Hinglish)' }, { value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} value={lang} onChange={setLang} />
      {!settings.captionServerUrl ? (
        <View style={styles.warn}>
          <MaterialCommunityIcons name="server-network" size={16} color={colors.warning} />
          <AppText variant="caption" style={{ color: colors.warning, flex: 1 }}>Set your Whisper server URL (VPS) in Settings first.</AppText>
          <Chip label="Settings" onPress={() => router.push('/settings')} />
        </View>
      ) : null}
      <GradientButton label={busy ?? (existing ? 'Re-generate captions' : 'Generate captions')} icon="closed-caption" loading={!!busy} style={{ marginTop: 16 }} onPress={run} disabled={!settings.captionServerUrl} />
      <GhostButton label="Add caption manually" icon="plus" style={{ marginTop: 10 }} onPress={() => {
        addText('Caption', { role: 'caption', y: 0.74 });
        onClose();
      }} />
    </Panel>
  );
}

const EFFECTS: { id: EffectName; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name']; dur: number }[] = [
  { id: 'shake', label: 'Shake', icon: 'vibrate', dur: 600 },
  { id: 'zoom_punch', label: 'Zoom punch', icon: 'magnify-plus', dur: 500 },
  { id: 'zoom_in', label: 'Slow zoom', icon: 'magnify-expand', dur: 3000 },
  { id: 'flash', label: 'Flash', icon: 'flash', dur: 350 },
  { id: 'edge_glow', label: 'Edge glow', icon: 'border-outside', dur: 3000 },
  { id: 'glitch', label: 'Glitch', icon: 'television-classic-off', dur: 600 },
  { id: 'rgb_split', label: 'RGB split', icon: 'palette-swatch-variant', dur: 600 },
];

export function EffectsPanel({ onClose }: P) {
  const e = useSelectedEffect();
  const add = useEditor((s) => s.addEffect);
  const update = useEditor((s) => s.updateEffect);
  return (
    <Panel title={e ? `Effect · ${e.effect.replace('_', ' ')}` : 'Effects'} onClose={onClose}>
      {!e ? (
        <>
          <Label>Added at the playhead</Label>
          <View style={styles.grid}>
            {EFFECTS.map((x) => (
              <PressableScale key={x.id} style={styles.tile} onPress={() => add(x.id, x.dur, x.id === 'edge_glow' ? { color: '#FF3D7F' } : {})}>
                <MaterialCommunityIcons name={x.icon} size={24} color={colors.trackFx} />
                <AppText style={styles.tileLabel}>{x.label}</AppText>
              </PressableScale>
            ))}
          </View>
        </>
      ) : (
        <>
          <SliderRow label="Intensity" value={e.intensity} min={0.05} max={1.5} onChange={(v) => update(e.id, { intensity: v }, 'fxi')} format={(v) => `${Math.round(v * 100)}%`} />
          <SliderRow label="Duration" value={e.duration / 1000} min={0.1} max={10} step={0.05} onChange={(v) => update(e.id, { duration: Math.round(v * 1000) }, 'fxd')} format={(v) => `${v.toFixed(2)}s`} />
          {e.effect === 'edge_glow' && (
            <>
              <Label>Glow colour</Label>
              <Swatches value={e.color} onChange={(c) => update(e.id, { color: c ?? '#FFFFFF' })} />
            </>
          )}
        </>
      )}
    </Panel>
  );
}

export function SmartAudioPanel({ onClose }: P) {
  const project = useEditor((s) => s.project!);
  const commit = useEditor((s) => s.commit);
  const [tab, setTab] = useState<'silence' | 'beat'>('silence');
  const [busy, setBusy] = useState(false);
  const [regions, setRegions] = useState<SilenceRegion[] | null>(null);
  const [sens, setSens] = useState(0.5);
  const [beats, setBeats] = useState<number[] | null>(null);
  const music = audios(project).find((a) => a.kind === 'music');

  const scan = async () => {
    setBusy(true);
    try {
      const r = await findSilences(project, 400, sens);
      setRegions(r);
      if (!r.length) toast('No long silences found');
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const removeAll = () => {
    if (!regions?.length) return;
    commit((p) => withTracks(p, { v: removeSilences(videos(p), regions) }));
    toast.success(`Removed ${regions.length} silent parts`);
    setRegions(null);
  };
  const findBeats = async () => {
    if (!music) return toast('Add music first');
    setBusy(true);
    try {
      const b = await detectBeats(music);
      setBeats(b);
      toast(`${b.length} beats found`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const total = projectDuration(project);
  const saved = (regions ?? []).reduce((s, r) => s + (r.to - r.from), 0);

  return (
    <Panel title="Smart audio" onClose={onClose}>
      <Segmented options={[{ value: 'silence', label: 'Silence cut' }, { value: 'beat', label: 'Beat sync' }]} value={tab} onChange={setTab} />
      {tab === 'silence' ? (
        <>
          <AppText variant="body" style={{ marginTop: 12 }}>Finds pauses longer than 0.4 s in your talking clips and removes them in one tap.</AppText>
          <SliderRow label="Sensitivity" value={sens} min={0} max={1} onChange={setSens} format={(v) => (v < 0.33 ? 'Low' : v < 0.66 ? 'Medium' : 'High')} />
          {regions && regions.length > 0 && (
            <AppText variant="subtitle" style={{ marginTop: 10 }}>{regions.length} silences · saves {formatTime(saved)} of {formatTime(total)}</AppText>
          )}
          <View style={styles.row}>
            <GhostButton label={busy ? 'Scanning…' : 'Scan'} icon="magnify" onPress={scan} disabled={busy} />
            {regions && regions.length > 0 && <GradientButton small label="Remove all" icon="content-cut" onPress={removeAll} />}
          </View>
        </>
      ) : (
        <>
          <AppText variant="body" style={{ marginTop: 12 }}>{music ? `Uses “${music.name}”.` : 'Add music first.'} Flash on beats and/or move cuts onto the nearest beat.</AppText>
          <View style={styles.row}>
            <GhostButton label={busy ? 'Detecting…' : 'Detect beats'} icon="metronome" onPress={findBeats} disabled={busy || !music} />
          </View>
          {beats && beats.length > 0 && (
            <View style={styles.row}>
              <GradientButton small label="Flash on beats" icon="flash" onPress={() => {
                commit((p) => withTracks(p, { e: [...effects(p).filter((x) => !(x.auto && x.effect === 'flash' && x.intensity === 0.35)), ...beatFlashes(beats, projectDuration(p), 2)] }));
                toast.success('Beat flashes added');
              }} />
              <GradientButton small label="Snap cuts to beats" icon="content-cut" colors={['#22D3EE', '#8B5CF6']} onPress={() => {
                commit((p) => withTracks(p, { v: snapCutsToBeats(videos(p), beats) }));
                toast.success('Cuts snapped to beats');
              }} />
            </View>
          )}
        </>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  warn: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 12, padding: 10, borderRadius: radius.md, backgroundColor: 'rgba(245,158,11,0.1)' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  tile: { width: '30.5%', paddingVertical: 14, alignItems: 'center', gap: 6, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  tileLabel: { fontFamily: font.semibold, fontSize: 11.5, color: colors.text },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 14, alignItems: 'center' },
});
