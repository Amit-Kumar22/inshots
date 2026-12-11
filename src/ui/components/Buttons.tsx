// Primary gradient button, secondary button and round icon button.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { ActivityIndicator, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import { colors, font, gradients, radius } from '../../theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

export type IconName = keyof typeof MaterialCommunityIcons.glyphMap;

export function GradientButton({ label, icon, onPress, style, loading, disabled, colors: c = gradients.brand, small }: {
  label: string; icon?: IconName; onPress?: () => void; style?: StyleProp<ViewStyle>; loading?: boolean; disabled?: boolean;
  colors?: readonly [string, string]; small?: boolean;
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled || loading} style={[styles.shadow, style]}>
      <LinearGradient colors={c} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={[styles.grad, small && styles.small]}>
        {loading ? <ActivityIndicator color="#fff" /> : (
          <>
            {icon && <MaterialCommunityIcons name={icon} size={small ? 16 : 20} color="#fff" />}
            <AppText style={[styles.label, small && { fontSize: 13 }]}>{label}</AppText>
          </>
        )}
      </LinearGradient>
    </PressableScale>
  );
}

export function GhostButton({ label, icon, onPress, style, danger, disabled }: {
  label: string; icon?: IconName; onPress?: () => void; style?: StyleProp<ViewStyle>; danger?: boolean; disabled?: boolean;
}) {
  const c = danger ? colors.danger : colors.text;
  return (
    <PressableScale onPress={onPress} disabled={disabled} style={[styles.ghost, style]}>
      {icon && <MaterialCommunityIcons name={icon} size={18} color={c} />}
      <AppText style={[styles.ghostLabel, { color: c }]}>{label}</AppText>
    </PressableScale>
  );
}

export function IconButton({ icon, onPress, size = 22, color = colors.text, active, disabled, style, badge }: {
  icon: IconName; onPress?: () => void; size?: number; color?: string; active?: boolean; disabled?: boolean;
  style?: StyleProp<ViewStyle>; badge?: boolean;
}) {
  return (
    <PressableScale onPress={onPress} disabled={disabled} style={[styles.icon, active && styles.iconActive, style]}>
      <MaterialCommunityIcons name={icon} size={size} color={active ? '#fff' : color} />
      {badge && <View style={styles.badge} />}
    </PressableScale>
  );
}

const styles = StyleSheet.create({
  shadow: { borderRadius: radius.pill, shadowColor: colors.primary, shadowOpacity: 0.5, shadowRadius: 16, elevation: 8 },
  grad: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 52, paddingHorizontal: 22, borderRadius: radius.pill },
  small: { height: 38, paddingHorizontal: 16 },
  label: { fontFamily: font.bold, fontSize: 15, color: '#fff' },
  ghost: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, height: 46, paddingHorizontal: 18,
    borderRadius: radius.pill, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface,
  },
  ghostLabel: { fontFamily: font.semibold, fontSize: 14 },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  iconActive: { backgroundColor: colors.primary },
  badge: { position: 'absolute', top: 8, right: 8, width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
});
