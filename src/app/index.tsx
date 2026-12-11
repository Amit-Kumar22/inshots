// Home: create a new project and open / manage drafts.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useState } from 'react';
import { Alert, FlatList, Image, StyleSheet, View } from 'react-native';
import Animated, { FadeInDown } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditorEngine } from '../../modules/editor-engine';
import { useEditor } from '../state/editorStore';
import { canvasFor, newProject, projectDuration, uid } from '../state/project';
import { deleteDraft, duplicateDraft, listDrafts, saveDraft, type DraftMeta } from '../state/storage';
import type { Ratio } from '../state/types';
import { colors, font, formatTime, gradients, radius } from '../theme';
import { AppText } from '../ui/components/AppText';
import { IconButton } from '../ui/components/Buttons';
import { PressableScale } from '../ui/components/PressableScale';
import { toast } from '../ui/components/Toast';

const QUICK: { ratio: Ratio; label: string; icon: React.ComponentProps<typeof MaterialCommunityIcons>['name'] }[] = [
  { ratio: '9:16', label: 'Reel 9:16', icon: 'cellphone' },
  { ratio: '1:1', label: 'Post 1:1', icon: 'square-outline' },
  { ratio: '16:9', label: 'YouTube', icon: 'monitor' },
  { ratio: '4:5', label: 'Portrait', icon: 'crop-portrait' },
];

const ago = (t: number) => {
  const s = (Date.now() - t) / 1000;
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.floor(s / 60)} min ago`;
  if (s < 86400) return `${Math.floor(s / 3600)} h ago`;
  return new Date(t).toLocaleDateString();
};

export default function Home() {
  const [drafts, setDrafts] = useState<DraftMeta[]>([]);
  const [creating, setCreating] = useState(false);

  useFocusEffect(useCallback(() => { setDrafts(listDrafts()); }, []));

  const create = async (ratio: Ratio) => {
    if (creating) return;
    setCreating(true);
    try {
      const media = await EditorEngine.pickMedia('visual', true);
      if (!media.length) return;
      const p = { ...newProject(`Reel ${new Date().toLocaleDateString()}`), canvas: canvasFor(ratio) };
      useEditor.getState().load(p);
      useEditor.getState().addMedia(media, false);
      const withClips = useEditor.getState().project!;
      saveDraft(withClips, { durationMs: projectDuration(withClips), thumb: null });
      router.push(`/editor/${p.id}`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setCreating(false);
    }
  };

  const options = (d: DraftMeta) =>
    Alert.alert(d.name, undefined, [
      { text: 'Duplicate', onPress: () => { duplicateDraft(d.id, uid('proj')); setDrafts(listDrafts()); } },
      { text: 'Delete', style: 'destructive', onPress: () => { deleteDraft(d.id); setDrafts(listDrafts()); } },
      { text: 'Cancel', style: 'cancel' },
    ]);

  const header = (
    <View>
      <View style={styles.top}>
        <View>
          <AppText variant="caption" style={{ letterSpacing: 2 }}>PERSONAL STUDIO</AppText>
          <AppText variant="display">My<AppText variant="display" style={{ color: colors.accent }}>Editor</AppText></AppText>
        </View>
        <IconButton icon="cog-outline" onPress={() => router.push('/settings')} />
      </View>

      <Animated.View entering={FadeInDown.duration(400)}>
        <PressableScale onPress={() => create('9:16')} scaleTo={0.97}>
          <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={styles.hero}>
            <View style={styles.heroGlow} />
            <View style={styles.heroIcon}><MaterialCommunityIcons name="plus" size={30} color="#fff" /></View>
            <View style={{ flex: 1 }}>
              <AppText style={styles.heroTitle}>New project</AppText>
              <AppText style={styles.heroSub}>Pick clips & photos → edit → export in HD</AppText>
            </View>
            <MaterialCommunityIcons name="chevron-right" size={28} color="#fff" />
          </LinearGradient>
        </PressableScale>
      </Animated.View>

      <View style={styles.quickRow}>
        {QUICK.map((q, i) => (
          <Animated.View key={q.ratio} entering={FadeInDown.delay(80 + i * 50)} style={{ flex: 1 }}>
            <PressableScale onPress={() => create(q.ratio)} style={styles.quick}>
              <MaterialCommunityIcons name={q.icon} size={22} color={colors.text} />
              <AppText style={styles.quickLabel}>{q.label}</AppText>
            </PressableScale>
          </Animated.View>
        ))}
      </View>

      <View style={styles.features}>
        {[
          ['auto-fix', 'My Style in 1 tap'],
          ['closed-caption', 'Hindi + English captions'],
          ['eraser', 'Watermark remover'],
          ['infinity', 'No watermark · no limits'],
        ].map(([icon, label]) => (
          <View key={label} style={styles.feature}>
            <MaterialCommunityIcons name={icon as never} size={14} color={colors.cyan} />
            <AppText style={styles.featureLabel}>{label}</AppText>
          </View>
        ))}
      </View>

      <View style={styles.sectionHead}>
        <AppText variant="title">Drafts</AppText>
        <AppText variant="caption">{drafts.length} project{drafts.length === 1 ? '' : 's'}</AppText>
      </View>
    </View>
  );

  return (
    <SafeAreaView style={styles.screen} edges={['top']}>
      <FlatList
        data={drafts}
        keyExtractor={(d) => d.id}
        numColumns={2}
        ListHeaderComponent={header}
        columnWrapperStyle={{ gap: 12 }}
        contentContainerStyle={{ padding: 16, gap: 12, paddingBottom: 40 }}
        ListEmptyComponent={
          <View style={styles.empty}>
            <MaterialCommunityIcons name="filmstrip-box-multiple" size={40} color={colors.muted} />
            <AppText variant="body" style={{ marginTop: 8 }}>No drafts yet. Your projects save automatically.</AppText>
          </View>
        }
        renderItem={({ item, index }) => (
          <Animated.View entering={FadeInDown.delay(index * 40)} style={{ flex: 1 }}>
            <PressableScale onPress={() => router.push(`/editor/${item.id}`)} onLongPress={() => options(item)} scaleTo={0.97} style={styles.card}>
              <View style={styles.thumb}>
                {item.thumb ? <Image source={{ uri: item.thumb }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : (
                  <MaterialCommunityIcons name="movie-open-outline" size={30} color={colors.muted} />
                )}
                <LinearGradient colors={['transparent', 'rgba(0,0,0,0.75)']} style={styles.thumbShade} />
                <View style={styles.pill}><AppText style={styles.pillText}>{formatTime(item.durationMs, false)}</AppText></View>
                <View style={[styles.pill, { left: 8, right: undefined }]}><AppText style={styles.pillText}>{item.ratio}</AppText></View>
              </View>
              <View style={styles.cardBody}>
                <AppText numberOfLines={1} style={styles.cardTitle}>{item.name}</AppText>
                <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                  <AppText variant="caption">{ago(item.updatedAt)}</AppText>
                  <PressableScale onPress={() => options(item)} hitSlop={10}>
                    <MaterialCommunityIcons name="dots-horizontal" size={18} color={colors.muted} />
                  </PressableScale>
                </View>
              </View>
            </PressableScale>
          </Animated.View>
        )}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18, marginTop: 6 },
  hero: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 20, borderRadius: radius.xl, overflow: 'hidden' },
  heroGlow: { position: 'absolute', right: -40, top: -60, width: 180, height: 180, borderRadius: 90, backgroundColor: 'rgba(255,255,255,0.14)' },
  heroIcon: { width: 54, height: 54, borderRadius: 18, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' },
  heroTitle: { fontFamily: font.extrabold, fontSize: 20, color: '#fff' },
  heroSub: { fontFamily: font.medium, fontSize: 12.5, color: 'rgba(255,255,255,0.85)' },
  quickRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  quick: { alignItems: 'center', gap: 6, paddingVertical: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  quickLabel: { fontFamily: font.semibold, fontSize: 11, color: colors.textDim },
  features: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 16 },
  feature: { flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 10, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: 'rgba(34,211,238,0.08)', borderWidth: 1, borderColor: 'rgba(34,211,238,0.25)' },
  featureLabel: { fontFamily: font.medium, fontSize: 11, color: colors.textDim },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 26, marginBottom: 4 },
  empty: { alignItems: 'center', padding: 30, borderRadius: radius.lg, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.border },
  card: { borderRadius: radius.lg, backgroundColor: colors.surface, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  thumb: { height: 190, backgroundColor: colors.surface2, alignItems: 'center', justifyContent: 'center' },
  thumbShade: { position: 'absolute', left: 0, right: 0, bottom: 0, height: 70 },
  pill: { position: 'absolute', right: 8, bottom: 8, paddingHorizontal: 8, paddingVertical: 2, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.6)' },
  pillText: { fontFamily: font.semibold, fontSize: 10.5, color: '#fff' },
  cardBody: { padding: 10, gap: 2 },
  cardTitle: { fontFamily: font.semibold, fontSize: 13.5, color: colors.text },
});
