// Form controls used by the editor panels: chips, segmented control, slider row, colour swatches.
import Slider from '@react-native-community/slider';
import { ScrollView, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, font, radius, swatches } from '../../theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

export function Chip({ label, active, onPress, emoji, color }: { label: string; active?: boolean; onPress?: () => void; emoji?: string; color?: string }) {
  return (
    <PressableScale onPress={onPress} style={[styles.chip, active && styles.chipActive, color ? { borderColor: color } : null]}>
      {emoji ? <AppText style={{ fontSize: 14 }}>{emoji}</AppText> : null}
      <AppText style={[styles.chipLabel, active && { color: '#fff' }]}>{label}</AppText>
    </PressableScale>
  );
}

export function ChipRow({ children, style }: { children: React.ReactNode; style?: StyleProp<ViewStyle> }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={[{ gap: 8, paddingRight: 16 }, style]}>
      {children}
    </ScrollView>
  );
}

export function Segmented<T extends string | number>({ options, value, onChange }: {
  options: { value: T; label: string }[]; value: T; onChange: (v: T) => void;
}) {
  return (
    <View style={styles.seg}>
      {options.map((o) => (
        <PressableScale key={String(o.value)} onPress={() => onChange(o.value)} style={[styles.segItem, o.value === value && styles.segActive]}>
          <AppText style={[styles.segLabel, o.value === value && { color: '#fff' }]}>{o.label}</AppText>
        </PressableScale>
      ))}
    </View>
  );
}

export function SliderRow({ label, value, min, max, step = 0.01, onChange, format, onDone }: {
  label: string; value: number; min: number; max: number; step?: number;
  onChange: (v: number) => void; onDone?: (v: number) => void; format?: (v: number) => string;
}) {
  return (
    <View style={styles.sliderRow}>
      <View style={styles.sliderHead}>
        <AppText variant="label">{label}</AppText>
        <AppText variant="mono">{format ? format(value) : value.toFixed(2)}</AppText>
      </View>
      <Slider
        style={{ height: 32, marginHorizontal: -8 }}
        value={value}
        minimumValue={min}
        maximumValue={max}
        step={step}
        onValueChange={onChange}
        onSlidingComplete={onDone}
        minimumTrackTintColor={colors.primary}
        maximumTrackTintColor={colors.surface3}
        thumbTintColor={colors.primary}
      />
    </View>
  );
}

export function Swatches({ value, onChange, allowNone }: { value: string | null; onChange: (c: string | null) => void; allowNone?: boolean }) {
  return (
    <ChipRow>
      {allowNone && (
        <PressableScale onPress={() => onChange(null)} style={[styles.swatch, styles.none, value == null && styles.swatchActive]}>
          <View style={styles.noneLine} />
        </PressableScale>
      )}
      {swatches.map((c) => (
        <PressableScale key={c} onPress={() => onChange(c)} style={[styles.swatch, { backgroundColor: c }, value?.toLowerCase() === c.toLowerCase() && styles.swatchActive]} />
      ))}
    </ChipRow>
  );
}

export function Label({ children }: { children: string }) {
  return <AppText variant="caption" style={{ textTransform: 'uppercase', marginTop: 14, marginBottom: 8 }}>{children}</AppText>;
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 14, height: 36, borderRadius: radius.pill,
    backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipLabel: { fontFamily: font.medium, fontSize: 12.5, color: colors.textDim },
  seg: { flexDirection: 'row', backgroundColor: colors.surface2, borderRadius: radius.md, padding: 3, gap: 3 },
  segItem: { flex: 1, height: 34, alignItems: 'center', justifyContent: 'center', borderRadius: radius.sm },
  segActive: { backgroundColor: colors.primary },
  segLabel: { fontFamily: font.semibold, fontSize: 12.5, color: colors.textDim },
  sliderRow: { marginTop: 6 },
  sliderHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  swatch: { width: 32, height: 32, borderRadius: 16, borderWidth: 2, borderColor: colors.border },
  swatchActive: { borderColor: colors.primary, transform: [{ scale: 1.12 }] },
  none: { backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  noneLine: { width: 22, height: 2, backgroundColor: colors.danger, transform: [{ rotate: '45deg' }] },
});
