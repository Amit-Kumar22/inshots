// Canvas ratio (9:16, 1:1, 16:9, 4:5) and background (blur / colour).
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

import { useEditor } from '../../../state/editorStore';
import { canvasFor, RATIOS } from '../../../state/project';
import type { Ratio } from '../../../state/types';
import { colors, font, radius } from '../../../theme';
import { AppText } from '../../components/AppText';
import { Label, Segmented, SliderRow, Swatches } from '../../components/Controls';
import { Panel } from '../../components/Panel';
import { PressableScale } from '../../components/PressableScale';

export function CanvasPanel({ onClose }: { onClose: () => void }) {
  const canvas = useEditor((s) => s.project!.canvas);
  const commit = useEditor((s) => s.commit);
  const setCanvas = useEditor((s) => s.setCanvas);
  const bg = canvas.background;
  return (
    <Panel title="Canvas & background" onClose={onClose}>
      <Label>Ratio</Label>
      <View style={styles.ratios}>
        {(Object.keys(RATIOS) as Ratio[]).map((r) => {
          const [w, h] = r.split(':').map(Number);
          const k = 34 / Math.max(w, h);
          const active = canvas.ratio === r;
          return (
            <PressableScale key={r} onPress={() => commit((p) => ({ ...p, canvas: canvasFor(r, p.canvas) }))} style={[styles.ratio, active && styles.ratioActive]}>
              <View style={[styles.ratioBox, { width: w * k, height: h * k }, active && { borderColor: colors.primaryDeep }]} />
              <AppText style={[styles.ratioLabel, active && { color: colors.primaryDeep }]}>{r}</AppText>
              <AppText style={styles.ratioSub}>{RATIOS[r].label}</AppText>
            </PressableScale>
          );
        })}
      </View>
      <Label>Background</Label>
      <Segmented
        options={[{ value: 'blur', label: 'Blur' }, { value: 'color', label: 'Colour' }]}
        value={bg.type}
        onChange={(t) => setCanvas({ background: { ...bg, type: t } })}
      />
      {bg.type === 'blur' ? (
        <SliderRow label="Blur amount" value={bg.amount} min={4} max={60} step={1} format={(v) => `${Math.round(v)}`}
          onChange={(v) => setCanvas({ background: { ...bg, amount: v } }, 'bgblur')} />
      ) : (
        <View style={{ marginTop: 10 }}><Swatches value={bg.color} onChange={(c) => setCanvas({ background: { ...bg, color: c ?? '#000000' } })} /></View>
      )}
      <Label>Frame rate</Label>
      <Segmented options={[{ value: 30, label: '30 fps' }, { value: 60, label: '60 fps' }]} value={canvas.fps} onChange={(fps) => setCanvas({ fps })} />
      <View style={styles.note}>
        <MaterialCommunityIcons name="information-outline" size={14} color={colors.muted} />
        <AppText variant="caption">Clips are fitted inside the frame. Use Crop or Keyframes to fill.</AppText>
      </View>
    </Panel>
  );
}

const styles = StyleSheet.create({
  ratios: { flexDirection: 'row', gap: 10 },
  ratio: { flex: 1, alignItems: 'center', paddingVertical: 10, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border },
  ratioActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  ratioBox: { borderWidth: 2, borderColor: colors.muted, borderRadius: 4, marginBottom: 6 },
  ratioLabel: { fontFamily: font.bold, fontSize: 13, color: colors.textDim },
  ratioSub: { fontFamily: font.regular, fontSize: 10, color: colors.muted },
  note: { flexDirection: 'row', gap: 6, alignItems: 'center', marginTop: 14 },
});
