// Bottom toolbar. Shows the main tools, or the tools for the selected item.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, View } from 'react-native';

import { colors, font } from '../../theme';
import { AppText } from '../components/AppText';
import type { IconName } from '../components/Buttons';
import { PressableScale } from '../components/PressableScale';

export type Tool = { id: string; label: string; icon: IconName; danger?: boolean; highlight?: boolean };

export function Toolbar({ tools, onTool, title, onBack }: { tools: Tool[]; onTool: (id: string) => void; title?: string; onBack?: () => void }) {
  return (
    <View style={styles.bar}>
      {onBack && (
        <PressableScale onPress={onBack} style={styles.back}>
          <MaterialCommunityIcons name="chevron-down" size={22} color={colors.text} />
          {title ? <AppText style={styles.backLabel} numberOfLines={1}>{title}</AppText> : null}
        </PressableScale>
      )}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.row}>
        {tools.map((t) => (
          <PressableScale key={t.id} onPress={() => onTool(t.id)} style={styles.tool}>
            <View style={[styles.iconWrap, t.highlight && styles.highlight]}>
              <MaterialCommunityIcons name={t.icon} size={22} color={t.danger ? colors.danger : t.highlight ? '#fff' : colors.text} />
            </View>
            <AppText style={[styles.label, t.danger && { color: colors.danger }]} numberOfLines={1}>{t.label}</AppText>
          </PressableScale>
        ))}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  bar: { flexDirection: 'row', alignItems: 'center', backgroundColor: colors.bgElevated, borderTopWidth: 1, borderColor: colors.border, paddingVertical: 8 },
  back: { width: 58, alignItems: 'center', borderRightWidth: 1, borderColor: colors.border, paddingVertical: 4 },
  backLabel: { fontFamily: font.medium, fontSize: 9.5, color: colors.muted, maxWidth: 54 },
  row: { paddingHorizontal: 8, gap: 2 },
  tool: { width: 66, alignItems: 'center', gap: 4 },
  iconWrap: { width: 40, height: 40, borderRadius: 12, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface2 },
  highlight: { backgroundColor: colors.accent },
  label: { fontFamily: font.medium, fontSize: 10.5, color: colors.textDim },
});
