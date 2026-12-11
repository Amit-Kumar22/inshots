// Text / caption / sticker editor: content, font, colours, box, stroke, shadow, size,
// position, in/out animation and mood.
import { useState } from 'react';
import { StyleSheet, TextInput, View } from 'react-native';

import { MOOD_LOOKS, MOODS } from '../../../features/mood';
import { styleCaption } from '../../../features/myStyle';
import { useEditor } from '../../../state/editorStore';
import type { TextAnimIn, TextAnimOut, TextItem } from '../../../state/types';
import { colors, FONTS, font, radius } from '../../../theme';
import { AppText } from '../../components/AppText';
import { Chip, ChipRow, Label, Segmented, SliderRow, Swatches } from '../../components/Controls';
import { Panel } from '../../components/Panel';
import { useSelectedText } from './useSelected';

const ANIM_IN: { v: TextAnimIn; label: string }[] = [
  { v: 'none', label: 'None' }, { v: 'pop', label: 'Pop' }, { v: 'typewriter', label: 'Typewriter' },
  { v: 'bounce', label: 'Bounce' }, { v: 'fade', label: 'Fade' }, { v: 'zoom', label: 'Zoom' }, { v: 'slide_up', label: 'Slide up' },
];
const ANIM_OUT: { v: TextAnimOut; label: string }[] = [
  { v: 'none', label: 'None' }, { v: 'fade', label: 'Fade' }, { v: 'pop', label: 'Pop' }, { v: 'slide_down', label: 'Slide down' },
];

const PRESETS: { name: string; patch: (t: TextItem) => Partial<TextItem> }[] = [
  { name: 'Reel box', patch: (t) => ({ style: { ...t.style, font: 'Poppins-ExtraBold', color: '#FFFFFF', box: '#E53935', strokeWidth: 0, shadow: true } }) },
  { name: 'Yellow pop', patch: (t) => ({ style: { ...t.style, font: 'Poppins-Black', color: '#FFEB3B', box: null, strokeColor: '#000000', strokeWidth: 5, shadow: true } }) },
  { name: 'Clean', patch: (t) => ({ style: { ...t.style, font: 'Poppins-SemiBold', color: '#FFFFFF', box: null, strokeWidth: 0, shadow: true } }) },
  { name: 'Meme', patch: (t) => ({ style: { ...t.style, font: 'Anton-Regular', color: '#FFFFFF', box: null, strokeColor: '#000000', strokeWidth: 6, uppercase: true } }) },
  { name: 'Pink sweet', patch: (t) => ({ style: { ...t.style, font: 'Poppins-ExtraBold', color: '#FFFFFF', box: '#FF6FB5', strokeWidth: 0 } }) },
  { name: 'Black pill', patch: (t) => ({ style: { ...t.style, font: 'Poppins-Bold', color: '#FFFFFF', box: '#111111', boxRadius: 80 } }) },
];

export function TextPanel({ onClose }: { onClose: () => void }) {
  const t = useSelectedText();
  const update = useEditor((s) => s.updateText);
  const [tab, setTab] = useState<'style' | 'anim' | 'mood'>('style');
  if (!t) return null;
  const up = (patch: Partial<TextItem>, key?: string) => update(t.id, patch, key);
  const st = (patch: Partial<TextItem['style']>, key?: string) => update(t.id, (x) => ({ style: { ...x.style, ...patch } }), key);
  const isSticker = t.type === 'sticker';

  return (
    <Panel title={isSticker ? 'Sticker' : t.role === 'caption' ? 'Caption' : 'Text'} onClose={onClose}>
      {!t.image && (
        <TextInput
          value={t.text}
          onChangeText={(text) => up({ text }, `text:${t.id}`)}
          style={styles.input}
          multiline
          placeholder="Type here…"
          placeholderTextColor={colors.muted}
        />
      )}
      {!isSticker && (
        <View style={{ marginTop: 12 }}>
          <Segmented options={[{ value: 'style', label: 'Style' }, { value: 'anim', label: 'Animation' }, { value: 'mood', label: 'Mood' }]} value={tab} onChange={setTab} />
        </View>
      )}

      {(tab === 'style' || isSticker) && (
        <>
          {!isSticker && (
            <>
              <Label>Quick styles</Label>
              <ChipRow>{PRESETS.map((p) => <Chip key={p.name} label={p.name} onPress={() => up(p.patch(t))} />)}</ChipRow>
              <Label>Font</Label>
              <ChipRow>
                {FONTS.map((f) => (
                  <Chip key={f.id} label={f.label} active={t.style.font === f.id} onPress={() => st({ font: f.id })} />
                ))}
              </ChipRow>
              <Label>Text colour</Label>
              <Swatches value={t.style.color} onChange={(c) => st({ color: c ?? '#FFFFFF' })} />
              <Label>Box</Label>
              <Swatches value={t.style.box} allowNone onChange={(c) => st({ box: c })} />
              <Label>Border (outline)</Label>
              <Swatches value={t.style.strokeWidth > 0 ? t.style.strokeColor : null} allowNone onChange={(c) => st({ strokeColor: c, strokeWidth: c ? Math.max(3, t.style.strokeWidth) : 0 })} />
              {t.style.strokeWidth > 0 && (
                <SliderRow label="Border width" value={t.style.strokeWidth} min={1} max={14} step={0.5} onChange={(v) => st({ strokeWidth: v }, 'stroke')} format={(v) => v.toFixed(1)} />
              )}
              <View style={styles.row}>
                <Chip label="Shadow" active={t.style.shadow} onPress={() => st({ shadow: !t.style.shadow })} />
                <Chip label="ABC" active={t.style.uppercase} onPress={() => st({ uppercase: !t.style.uppercase })} />
                <Chip label="Left" active={t.style.align === 'left'} onPress={() => st({ align: 'left' })} />
                <Chip label="Center" active={t.style.align === 'center'} onPress={() => st({ align: 'center' })} />
              </View>
            </>
          )}
          <SliderRow label="Size" value={t.style.size} min={isSticker ? 40 : 24} max={isSticker ? 400 : 160} step={1} onChange={(v) => st({ size: v }, 'size')} format={(v) => `${Math.round(v)}`} />
          <SliderRow label="Rotation" value={t.rotation} min={-45} max={45} step={1} onChange={(v) => up({ rotation: v }, 'rot')} format={(v) => `${Math.round(v)}°`} />
          <Label>Position</Label>
          <ChipRow>
            <Chip label="Top" onPress={() => up({ x: 0.5, y: 0.14 })} />
            <Chip label="Middle" onPress={() => up({ x: 0.5, y: 0.5 })} />
            <Chip label="Lower" onPress={() => up({ x: 0.5, y: 0.74 })} />
            <Chip label="Bottom" onPress={() => up({ x: 0.5, y: 0.86 })} />
          </ChipRow>
          <AppText variant="caption" style={{ marginTop: 8 }}>Tip: drag the text on the preview to move it.</AppText>
        </>
      )}

      {tab === 'anim' && !isSticker && (
        <>
          <Label>In</Label>
          <ChipRow>{ANIM_IN.map((a) => <Chip key={a.v} label={a.label} active={t.animIn === a.v} onPress={() => up({ animIn: a.v })} />)}</ChipRow>
          <Label>Out</Label>
          <ChipRow>{ANIM_OUT.map((a) => <Chip key={a.v} label={a.label} active={t.animOut === a.v} onPress={() => up({ animOut: a.v })} />)}</ChipRow>
          <SliderRow label="Duration" value={t.duration / 1000} min={0.3} max={15} step={0.1} onChange={(v) => up({ duration: Math.round(v * 1000) }, 'dur')} format={(v) => `${v.toFixed(1)}s`} />
        </>
      )}

      {tab === 'mood' && !isSticker && (
        <>
          <Label>Mood (colour + emoji + glow)</Label>
          <ChipRow>
            {MOODS.map((m) => (
              <Chip key={m} emoji={MOOD_LOOKS[m].emoji} label={m} active={t.mood === m} color={MOOD_LOOKS[m].box}
                onPress={() => up(styleCaption({ ...t, text: t.text.replace(/\s*\p{Extended_Pictographic}+\s*$/u, '') }, m))} />
            ))}
          </ChipRow>
          <AppText variant="caption" style={{ marginTop: 10 }}>Choosing a mood restyles this caption the My Style way. Run My Style again to refresh glow & effects.</AppText>
        </>
      )}
    </Panel>
  );
}

const styles = StyleSheet.create({
  input: {
    backgroundColor: colors.surface2, borderRadius: radius.md, color: colors.text, fontFamily: font.semibold, fontSize: 16,
    paddingHorizontal: 14, paddingVertical: 10, minHeight: 48, maxHeight: 110, borderWidth: 1, borderColor: colors.border,
  },
  row: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 14 },
});
