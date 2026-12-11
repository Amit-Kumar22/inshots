// Global toast: call toast('Saved') or toast.error('...') from anywhere.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useEffect } from 'react';
import { StyleSheet } from 'react-native';
import Animated, { FadeInUp, FadeOutUp } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';

import { colors, font, radius } from '../../theme';
import { AppText } from './AppText';

type ToastMsg = { id: number; text: string; kind: 'info' | 'error' | 'success' };
const useToasts = create<{ msg: ToastMsg | null; show: (t: string, k: ToastMsg['kind']) => void; hide: () => void }>((set) => ({
  msg: null,
  show: (text, kind) => set({ msg: { id: Date.now(), text, kind } }),
  hide: () => set({ msg: null }),
}));

export const toast = Object.assign((t: string) => useToasts.getState().show(t, 'info'), {
  error: (t: string) => {
    console.warn('[MyEditor]', t);
    useToasts.getState().show(t, 'error');
  },
  success: (t: string) => useToasts.getState().show(t, 'success'),
});

export function ToastHost() {
  const msg = useToasts((s) => s.msg);
  const hide = useToasts((s) => s.hide);
  const insets = useSafeAreaInsets();
  useEffect(() => {
    if (!msg) return;
    const t = setTimeout(hide, msg.kind === 'error' ? 4500 : 2200);
    return () => clearTimeout(t);
  }, [msg, hide]);
  if (!msg) return null;
  const icon = msg.kind === 'error' ? 'alert-circle' : msg.kind === 'success' ? 'check-circle' : 'information';
  const tint = msg.kind === 'error' ? colors.danger : msg.kind === 'success' ? colors.success : colors.primary;
  return (
    <Animated.View key={msg.id} entering={FadeInUp.springify()} exiting={FadeOutUp} style={[styles.wrap, { top: insets.top + 10 }]} pointerEvents="none">
      <MaterialCommunityIcons name={icon} size={20} color={tint} />
      <AppText style={styles.text} numberOfLines={3}>{msg.text}</AppText>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    position: 'absolute', left: 16, right: 16, zIndex: 999, flexDirection: 'row', alignItems: 'center', gap: 10,
    backgroundColor: colors.surface2, borderRadius: radius.lg, paddingHorizontal: 16, paddingVertical: 12,
    borderWidth: 1, borderColor: colors.border, elevation: 12,
  },
  text: { flex: 1, fontFamily: font.medium, fontSize: 13.5, color: colors.text },
});
