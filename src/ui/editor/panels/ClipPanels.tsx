// Panels that edit the selected main-track clip: speed, volume, filters & adjust,
// crop/rotate/flip, transition, keyframes and watermark removal.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { useEditor } from '../../../state/editorStore';
import { clipDuration } from '../../../state/project';
import { getWatermarkPresets, saveWatermarkPreset } from '../../../state/storage';
import type { Adjust, Keyframe, SfxName, TransitionType, VideoItem, WatermarkMode } from '../../../state/types';
import { colors, font, formatTime, radius } from '../../../theme';
import { AppText } from '../../components/AppText';
import { GhostButton, GradientButton } from '../../components/Buttons';
import { Chip, ChipRow, Label, Segmented, SliderRow } from '../../components/Controls';
import { Panel } from '../../components/Panel';
import { PressableScale } from '../../components/PressableScale';
import { toast } from '../../components/Toast';
import { useSelectedVideo } from './useSelected';

type P = { onClose: () => void };

function useClip() {
  const v = useSelectedVideo();
  const update = useEditor((s) => s.updateVideo);
  return { v, up: (patch: Partial<VideoItem>, key?: string) => v && update(v.id, patch, key) };
}

export function SpeedPanel({ onClose }: P) {
  const { v, up } = useClip();
  if (!v) return null;
  const presets = [0.25, 0.5, 0.75, 1, 1.5, 2, 3, 4];
  return (
    <Panel title="Speed" onClose={onClose}>
      {v.type === 'image' ? <AppText variant="body">Speed works on video clips. For photos, drag the clip edge to change how long it shows.</AppText> : (
        <>
          <ChipRow>{presets.map((s) => <Chip key={s} label={`${s}x`} active={v.speed === s} onPress={() => up({ speed: s })} />)}</ChipRow>
          <SliderRow label="Custom" value={v.speed} min={0.2} max={4} step={0.05} onChange={(s) => up({ speed: Math.round(s * 100) / 100 }, 'speed')} format={(s) => `${s.toFixed(2)}x`} />
          <AppText variant="caption" style={{ marginTop: 8 }}>Voice pitch is kept natural. New length: {formatTime(clipDuration(v))}</AppText>
        </>
      )}
    </Panel>
  );
}

export function VolumePanel({ onClose }: P) {
  const { v, up } = useClip();
  if (!v) return null;
  return (
    <Panel title="Clip volume" onClose={onClose}>
      <SliderRow label="Original sound" value={v.volume} min={0} max={2} step={0.01} onChange={(x) => up({ volume: x }, 'vol')} format={(x) => `${Math.round(x * 100)}%`} />
      <View style={styles.row}>
        <Chip label="Mute" active={v.volume === 0} onPress={() => up({ volume: v.volume === 0 ? 1 : 0 })} />
        <Chip label="100%" onPress={() => up({ volume: 1 })} />
        <Chip label="Boost 150%" onPress={() => up({ volume: 1.5 })} />
      </View>
    </Panel>
  );
}

const FILTERS = ['none', 'vivid', 'warm', 'cool', 'cinematic', 'sweet', 'sunset', 'emerald', 'vintage', 'fade', 'drama', 'mono', 'noir'];
const FILTER_TINT: Record<string, string> = {
  none: '#3A3A55', vivid: '#FF3D7F', warm: '#FF9F1C', cool: '#22D3EE', cinematic: '#0EA5E9', sweet: '#FF6FB5', sunset: '#F97316',
  emerald: '#10B981', vintage: '#A16207', fade: '#94A3B8', drama: '#7C3AED', mono: '#9CA3AF', noir: '#111827',
};

export function FilterPanel({ onClose, applyAll }: P & { applyAll: (patch: Partial<VideoItem>) => void }) {
  const { v, up } = useClip();
  const [tab, setTab] = useState<'filter' | 'adjust'>('filter');
  if (!v) return null;
  const adj = (k: keyof Adjust, val: number) => up({ adjust: { ...v.adjust, [k]: val } }, `adj:${k}`);
  return (
    <Panel title="Filters & adjust" onClose={onClose} right={<Chip label="Apply to all" onPress={() => { applyAll({ filter: v.filter, filterStrength: v.filterStrength, adjust: v.adjust }); toast.success('Applied to all clips'); }} />}>
      <Segmented options={[{ value: 'filter', label: 'Filters' }, { value: 'adjust', label: 'Adjust' }]} value={tab} onChange={setTab} />
      {tab === 'filter' ? (
        <>
          <View style={styles.filters}>
            {FILTERS.map((f) => (
              <PressableScale key={f} onPress={() => up({ filter: f })} style={[styles.filter, v.filter === f && styles.filterOn]}>
                <View style={[styles.filterSwatch, { backgroundColor: FILTER_TINT[f] }]} />
                <AppText style={styles.filterLabel}>{f === 'none' ? 'Original' : f}</AppText>
              </PressableScale>
            ))}
          </View>
          {v.filter !== 'none' && (
            <SliderRow label="Strength" value={v.filterStrength} min={0} max={1} onChange={(x) => up({ filterStrength: x }, 'fstr')} format={(x) => `${Math.round(x * 100)}%`} />
          )}
        </>
      ) : (
        <>
          <SliderRow label="Brightness" value={v.adjust.brightness} min={-1} max={1} onChange={(x) => adj('brightness', x)} />
          <SliderRow label="Contrast" value={v.adjust.contrast} min={-1} max={1} onChange={(x) => adj('contrast', x)} />
          <SliderRow label="Saturation" value={v.adjust.saturation} min={-1} max={1} onChange={(x) => adj('saturation', x)} />
          <SliderRow label="Warmth" value={v.adjust.warmth} min={-1} max={1} onChange={(x) => adj('warmth', x)} />
          <SliderRow label="Vignette" value={v.adjust.vignette} min={0} max={1} onChange={(x) => adj('vignette', x)} />
          <GhostButton label="Reset" icon="restore" onPress={() => up({ adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0 } })} style={{ marginTop: 10 }} />
        </>
      )}
    </Panel>
  );
}

const CROPS: { label: string; aspect: number | null }[] = [
  { label: 'Original', aspect: null }, { label: '9:16', aspect: 9 / 16 }, { label: '1:1', aspect: 1 }, { label: '4:5', aspect: 4 / 5 }, { label: '16:9', aspect: 16 / 9 },
];

export function CropPanel({ onClose }: P) {
  const { v, up } = useClip();
  if (!v) return null;
  const srcAspect = v.srcWidth && v.srcHeight ? v.srcWidth / v.srcHeight : 9 / 16;
  const setAspect = (a: number | null) => {
    if (a == null) return up({ crop: null });
    // Centre crop to the wanted aspect (in source pixels).
    if (a < srcAspect) { const w = a / srcAspect; up({ crop: { x: (1 - w) / 2, y: 0, w, h: 1 } }); }
    else { const h = srcAspect / a; up({ crop: { x: 0, y: (1 - h) / 2, w: 1, h } }); }
  };
  const c = v.crop ?? { x: 0, y: 0, w: 1, h: 1 };
  const zoom = 1 / Math.max(c.w, c.h);
  return (
    <Panel title="Crop · Rotate · Flip" onClose={onClose}>
      <View style={styles.row}>
        <GhostButton label="Rotate" icon="rotate-right" onPress={() => up({ rotation: (((v.rotation + 90) % 360) as VideoItem['rotation']) })} />
        <GhostButton label="Flip H" icon="flip-horizontal" onPress={() => up({ flipH: !v.flipH })} />
        <GhostButton label="Flip V" icon="flip-vertical" onPress={() => up({ flipV: !v.flipV })} />
      </View>
      <Label>Crop</Label>
      <ChipRow>{CROPS.map((k) => <Chip key={k.label} label={k.label} onPress={() => setAspect(k.aspect)} />)}</ChipRow>
      <SliderRow label="Zoom" value={zoom} min={1} max={3} step={0.01} format={(x) => `${x.toFixed(2)}x`}
        onChange={(z) => {
          // Keep the crop's shape and centre, shrink it so the biggest side = 1/zoom.
          const m = Math.max(c.w, c.h);
          const nw = Math.min(1, c.w / m / z);
          const nh = Math.min(1, c.h / m / z);
          const cx = c.x + c.w / 2;
          const cy = c.y + c.h / 2;
          up({ crop: { x: Math.min(1 - nw, Math.max(0, cx - nw / 2)), y: Math.min(1 - nh, Math.max(0, cy - nh / 2)), w: nw, h: nh } }, 'czoom');
        }} />
      {v.crop && (
        <>
          <SliderRow label="Move horizontal" value={c.x} min={0} max={Math.max(0.0001, 1 - c.w)} onChange={(x) => up({ crop: { ...c, x } }, 'cx')} format={(x) => `${Math.round(x * 100)}%`} />
          <SliderRow label="Move vertical" value={c.y} min={0} max={Math.max(0.0001, 1 - c.h)} onChange={(y) => up({ crop: { ...c, y } }, 'cy')} format={(y) => `${Math.round(y * 100)}%`} />
        </>
      )}
    </Panel>
  );
}

const TRANSITIONS: { v: TransitionType; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }[] = [
  { v: 'none', label: 'None', icon: 'close' },
  { v: 'flash_zoom', label: 'Flash zoom', icon: 'flash' },
  { v: 'soft', label: 'Soft', icon: 'blur' },
  { v: 'flash', label: 'Flash', icon: 'white-balance-sunny' },
  { v: 'zoom', label: 'Zoom', icon: 'magnify-plus-outline' },
  { v: 'fade', label: 'Fade', icon: 'gradient-horizontal' },
  { v: 'slide', label: 'Slide', icon: 'arrow-left-right' },
  { v: 'spin', label: 'Spin', icon: 'rotate-3d-variant' },
  { v: 'glitch', label: 'Glitch', icon: 'television-classic-off' },
];

export function TransitionPanel({ onClose, applyAll }: P & { applyAll: (patch: Partial<VideoItem>) => void }) {
  const { v, up } = useClip();
  if (!v) return null;
  const t = v.transitionOut ?? { type: 'none' as TransitionType, duration: 400, sfx: null as SfxName | null };
  const set = (patch: Partial<typeof t>) => {
    const next = { ...t, ...patch };
    up({ transitionOut: next.type === 'none' ? null : next });
  };
  return (
    <Panel title="Transition (after this clip)" onClose={onClose} right={<Chip label="Apply to all" onPress={() => { applyAll({ transitionOut: v.transitionOut }); toast.success('Applied to all cuts'); }} />}>
      <View style={styles.filters}>
        {TRANSITIONS.map((x) => (
          <PressableScale key={x.v} onPress={() => set({ type: x.v, sfx: t.sfx ?? (x.v === 'none' ? null : 'whoosh') })} style={[styles.filter, t.type === x.v && styles.filterOn]}>
            <MaterialCommunityIcons name={x.icon} size={22} color={t.type === x.v ? '#fff' : colors.textDim} />
            <AppText style={styles.filterLabel}>{x.label}</AppText>
          </PressableScale>
        ))}
      </View>
      {t.type !== 'none' && (
        <>
          <SliderRow label="Duration" value={t.duration} min={200} max={1000} step={50} onChange={(d) => set({ duration: d })} format={(d) => `${Math.round(d)} ms`} />
          <Label>Sound</Label>
          <ChipRow>
            {([null, 'whoosh', 'swish', 'pop', 'boom'] as (SfxName | null)[]).map((s) => (
              <Chip key={String(s)} label={s ?? 'None'} active={t.sfx === s} onPress={() => set({ sfx: s })} />
            ))}
          </ChipRow>
        </>
      )}
    </Panel>
  );
}

export function KeyframePanel({ onClose }: P) {
  const { v, up } = useClip();
  const playhead = useEditor((s) => s.playhead);
  if (!v) return null;
  const local = Math.round(Math.max(0, Math.min(clipDuration(v), playhead - v.timelineStart)));
  const near = v.keyframes.find((k) => Math.abs(k.t - local) < 120);
  const setKf = (patch: Partial<Keyframe>, key: string) => {
    const base: Keyframe = near ?? { t: local, scale: 1, x: 0, y: 0, rotation: 0 };
    const kf = { ...base, ...patch };
    const others = v.keyframes.filter((k) => k !== near);
    up({ keyframes: [...others, kf].sort((a, b) => a.t - b.t) }, key);
  };
  const cur = near ?? { t: local, scale: 1, x: 0, y: 0, rotation: 0 };
  return (
    <Panel title="Keyframes" onClose={onClose}>
      <AppText variant="caption">Move the playhead, change values: a keyframe ◆ is saved there. Values glide smoothly between keyframes.</AppText>
      <View style={styles.row}>
        <Chip label={near ? `◆ at ${formatTime(near.t)}` : `New at ${formatTime(local)}`} active={!!near} />
        <Chip label="Ken Burns zoom" onPress={() => up({ keyframes: [{ t: 0, scale: 1, x: 0, y: 0, rotation: 0 }, { t: clipDuration(v), scale: 1.25, x: 0, y: 0, rotation: 0 }] })} />
        {near && <Chip label="Delete ◆" onPress={() => up({ keyframes: v.keyframes.filter((k) => k !== near) })} />}
        {v.keyframes.length > 0 && <Chip label="Clear all" onPress={() => up({ keyframes: [] })} />}
      </View>
      <SliderRow label="Scale" value={cur.scale} min={0.5} max={3} onChange={(x) => setKf({ scale: x }, 'kfs')} format={(x) => `${x.toFixed(2)}x`} />
      <SliderRow label="Position X" value={cur.x} min={-0.5} max={0.5} onChange={(x) => setKf({ x }, 'kfx')} />
      <SliderRow label="Position Y" value={cur.y} min={-0.5} max={0.5} onChange={(y) => setKf({ y }, 'kfy')} />
      <SliderRow label="Rotation" value={cur.rotation} min={-180} max={180} step={1} onChange={(r) => setKf({ rotation: r }, 'kfr')} format={(r) => `${Math.round(r)}°`} />
    </Panel>
  );
}

export function WatermarkPanel({ onClose, editing, setEditing }: P & { editing: boolean; setEditing: (b: boolean) => void }) {
  const { v, up } = useClip();
  const [name, setName] = useState('');
  const [presets, setPresets] = useState(getWatermarkPresets);
  if (!v) return null;
  const wm = v.watermark;
  return (
    <Panel title="Remove watermark" onClose={() => { setEditing(false); onClose(); }}>
      <AppText variant="caption">Draw a box over the logo on the preview (KlingAI, Veo…), then choose how to remove it.</AppText>
      <View style={styles.row}>
        <GradientButton small label={editing ? 'Done drawing' : wm ? 'Adjust box' : 'Draw box'} icon="selection-drag" onPress={() => {
          if (!wm) up({ watermark: { rect: { x: 0.7, y: 0.88, w: 0.25, h: 0.08 }, mode: 'blur' } });
          setEditing(!editing);
        }} />
        {wm && <GhostButton label="Remove" icon="close" onPress={() => { up({ watermark: null }); setEditing(false); }} />}
      </View>
      {wm && (
        <>
          <Label>Method</Label>
          <Segmented<WatermarkMode>
            options={[{ value: 'blur', label: 'Blur' }, { value: 'fill', label: 'Fill' }, { value: 'crop', label: 'Crop past' }]}
            value={wm.mode}
            onChange={(mode) => up({ watermark: { ...wm, mode } })}
          />
          <Label>Save as preset</Label>
          <View style={styles.row}>
            <TextInput value={name} onChangeText={setName} placeholder="e.g. Veo bottom" placeholderTextColor={colors.muted} style={styles.input} />
            <GhostButton label="Save" icon="content-save" onPress={() => {
              if (!name.trim()) return toast('Give the preset a name');
              saveWatermarkPreset({ name: name.trim(), rect: wm.rect, mode: wm.mode });
              setPresets(getWatermarkPresets());
              setName('');
              toast.success('Preset saved');
            }} />
          </View>
        </>
      )}
      <Label>Presets</Label>
      <ChipRow>
        {presets.map((p) => <Chip key={p.name} label={p.name} onPress={() => up({ watermark: { rect: p.rect, mode: p.mode } })} />)}
      </ChipRow>
      <View style={{ marginTop: 10 }}>
        <Chip label="Apply this box to all clips" onPress={() => {
          if (!wm) return;
          useEditor.getState().commit((p) => ({ ...p, tracks: [{ ...p.tracks[0], items: p.tracks[0].items.map((c) => ({ ...c, watermark: wm })) }, p.tracks[1], p.tracks[2], p.tracks[3], p.tracks[4]] }));
          toast.success('Applied to all clips');
        }} />
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12, alignItems: 'center' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 },
  filter: {
    width: 74, paddingVertical: 10, alignItems: 'center', gap: 6, borderRadius: radius.md,
    backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border,
  },
  filterOn: { borderColor: colors.primary, backgroundColor: 'rgba(139,92,246,0.22)' },
  filterSwatch: { width: 30, height: 30, borderRadius: 8 },
  filterLabel: { fontFamily: font.medium, fontSize: 10.5, color: colors.textDim, textTransform: 'capitalize' },
  input: {
    flex: 1, minWidth: 140, height: 44, backgroundColor: colors.surface2, borderRadius: radius.pill, color: colors.text,
    paddingHorizontal: 16, fontFamily: font.medium, borderWidth: 1, borderColor: colors.border,
  },
});
