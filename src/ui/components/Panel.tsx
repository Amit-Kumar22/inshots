// Bottom tool panel used by every editor tool (title row + content), slides up when opened.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import Animated, { SlideInDown, SlideOutDown } from 'react-native-reanimated';

import { colors, radius } from '../../theme';
import { AppText } from './AppText';
import { PressableScale } from './PressableScale';

export function Panel({ title, onClose, children, right, scroll = true }: {
  title: string; onClose: () => void; children: ReactNode; right?: ReactNode; scroll?: boolean;
}) {
  return (
    <Animated.View entering={SlideInDown.duration(220)} exiting={SlideOutDown.duration(160)} style={styles.panel}>
      <View style={styles.head}>
        <AppText variant="subtitle">{title}</AppText>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          {right}
          <PressableScale onPress={onClose} style={styles.done}>
            <MaterialCommunityIcons name="check" size={20} color="#fff" />
          </PressableScale>
        </View>
      </View>
      {scroll ? (
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={styles.body} keyboardShouldPersistTaps="handled" showsVerticalScrollIndicator={false}>
          {children}
        </ScrollView>
      ) : <View style={styles.body}>{children}</View>}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: 'absolute', left: 0, right: 0, bottom: 0, maxHeight: 380, backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, borderTopWidth: 1, borderColor: colors.border,
    elevation: 20,
  },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 18, paddingTop: 14, paddingBottom: 6 },
  done: { width: 36, height: 36, borderRadius: 18, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center' },
  body: { paddingHorizontal: 18, paddingBottom: 26 },
});
