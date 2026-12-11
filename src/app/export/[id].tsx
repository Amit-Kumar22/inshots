// Export screen: resolution / fps / quality, estimated size, progress, cancel, open & share.
// The export runs in an Android foreground service, so you can leave the app while it works.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { PermissionsAndroid, Platform, StyleSheet, View } from 'react-native';
import Animated, { useAnimatedStyle, withTiming } from 'react-native-reanimated';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditorEngine } from '../../../modules/editor-engine';
import { projectDuration } from '../../state/project';
import { getSettings, loadDraft, setSettings } from '../../state/storage';
import { colors, font, formatTime, gradients, radius } from '../../theme';
import { AppText } from '../../ui/components/AppText';
import { GhostButton, GradientButton, IconButton } from '../../ui/components/Buttons';
import { Label, Segmented } from '../../ui/components/Controls';
import { toast } from '../../ui/components/Toast';

type Quality = '720p' | '1080p' | '4k';
type State = { phase: 'setup' } | { phase: 'running'; progress: number } | { phase: 'done'; uri: string; size: number } | { phase: 'error'; message: string };

const SHORT: Record<Quality, number> = { '720p': 720, '1080p': 1080, '4k': 2160 };

export default function ExportScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const project = useMemo(() => loadDraft(id), [id]);
  const settings = getSettings();
  const [quality, setQuality] = useState<Quality>(settings.defaultQuality);
  const [fps, setFps] = useState<30 | 60>(settings.defaultFps);
  const [hq, setHq] = useState<'standard' | 'high'>('high');
  const [supports4k, setSupports4k] = useState(false);
  const [state, setState] = useState<State>({ phase: 'setup' });

  useEffect(() => {
    EditorEngine.getDeviceInfo().then((d) => setSupports4k(d.supports4k)).catch(() => {});
    const subs = [
      EditorEngine.addListener('onExportProgress', (e) => setState({ phase: 'running', progress: e.progress })),
      EditorEngine.addListener('onExportDone', (e) => setState({ phase: 'done', uri: e.uri, size: e.sizeBytes })),
      EditorEngine.addListener('onExportError', (e) => setState({ phase: 'error', message: e.message })),
      EditorEngine.addListener('onExportCancelled', () => setState({ phase: 'setup' })),
    ];
    return () => subs.forEach((s) => s.remove());
  }, []);

  if (!project) return null;
  const duration = projectDuration(project);
  const { width: cw, height: ch } = project.canvas;
  // Short side = chosen quality; keep the canvas aspect; even numbers for the encoder.
  const k = SHORT[quality] / Math.min(cw, ch);
  const w = Math.round((cw * k) / 2) * 2;
  const h = Math.round((ch * k) / 2) * 2;
  const pixels = w * h;
  const bitrate = Math.round(pixels * fps * (hq === 'high' ? 0.16 : 0.09));
  const sizeMb = ((bitrate + 128_000) * (duration / 1000)) / 8 / 1024 / 1024;

  const start = async () => {
    if (Platform.OS === 'android' && Number(Platform.Version) >= 33) {
      await PermissionsAndroid.request(PermissionsAndroid.PERMISSIONS.POST_NOTIFICATIONS).catch(() => {});
    }
    setSettings({ defaultQuality: quality, defaultFps: fps });
    setState({ phase: 'running', progress: 0 });
    try {
      await EditorEngine.startExport(JSON.stringify(project), { width: w, height: h, fps, bitrate, name: `${project.name}_${Date.now()}` });
    } catch (e) {
      setState({ phase: 'error', message: (e as Error).message });
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <IconButton icon="close" onPress={() => router.back()} />
        <AppText variant="title">Export</AppText>
        <View style={{ width: 42 }} />
      </View>

      <View style={styles.body}>
        {state.phase === 'setup' && (
          <>
            <View style={styles.summary}>
              <MaterialCommunityIcons name="movie-roll" size={22} color={colors.cyan} />
              <AppText variant="subtitle" style={{ flex: 1 }} numberOfLines={1}>{project.name}</AppText>
              <AppText variant="mono">{formatTime(duration)}</AppText>
            </View>
            <Label>Resolution</Label>
            <Segmented<Quality>
              options={[{ value: '720p', label: '720p' }, { value: '1080p', label: '1080p HD' }, ...(supports4k ? [{ value: '4k' as Quality, label: '4K' }] : [])]}
              value={quality}
              onChange={setQuality}
            />
            <Label>Frame rate</Label>
            <Segmented options={[{ value: 30, label: '30 fps' }, { value: 60, label: '60 fps' }]} value={fps} onChange={setFps} />
            <Label>Quality</Label>
            <Segmented options={[{ value: 'standard', label: 'Standard' }, { value: 'high', label: 'High' }]} value={hq} onChange={setHq} />
            <View style={styles.stats}>
              <Stat label="Size" value={`${w}×${h}`} />
              <Stat label="Bitrate" value={`${(bitrate / 1e6).toFixed(1)} Mbps`} />
              <Stat label="Est. file" value={`~${sizeMb.toFixed(sizeMb < 10 ? 1 : 0)} MB`} />
            </View>
            <View style={{ flex: 1 }} />
            <AppText variant="caption" style={{ textAlign: 'center', marginBottom: 10 }}>No watermark · saved to Movies/MyEditor</AppText>
            <GradientButton label="Export video" icon="rocket-launch" onPress={start} />
          </>
        )}

        {state.phase === 'running' && (
          <View style={styles.center}>
            <AppText style={styles.big}>{Math.round(state.progress)}%</AppText>
            <ProgressBar value={state.progress} />
            <AppText variant="body" style={{ marginTop: 14, textAlign: 'center' }}>Rendering with hardware encoder… You can minimise the app, the export keeps going.</AppText>
            <GhostButton label="Cancel" icon="close" danger style={{ marginTop: 26 }} onPress={() => EditorEngine.cancelExport().catch(() => {})} />
          </View>
        )}

        {state.phase === 'done' && (
          <View style={styles.center}>
            <LinearGradient colors={gradients.brand} style={styles.doneIcon}>
              <MaterialCommunityIcons name="check-bold" size={44} color="#fff" />
            </LinearGradient>
            <AppText variant="display" style={{ marginTop: 18 }}>Saved!</AppText>
            <AppText variant="body">{(state.size / 1024 / 1024).toFixed(1)} MB · Movies/MyEditor</AppText>
            <View style={styles.doneRow}>
              <GradientButton label="Play" icon="play" onPress={() => EditorEngine.openVideo(state.uri).catch((e: Error) => toast.error(e.message))} style={{ flex: 1 }} />
              <GradientButton label="Share" icon="share-variant" colors={gradients.ocean} onPress={() => EditorEngine.shareVideo(state.uri).catch((e: Error) => toast.error(e.message))} style={{ flex: 1 }} />
            </View>
            <GhostButton label="Back to editor" icon="pencil" style={{ marginTop: 12, alignSelf: 'stretch' }} onPress={() => router.back()} />
            <GhostButton label="Home" icon="home-outline" style={{ marginTop: 10, alignSelf: 'stretch' }} onPress={() => router.dismissAll()} />
          </View>
        )}

        {state.phase === 'error' && (
          <View style={styles.center}>
            <MaterialCommunityIcons name="alert-octagon" size={54} color={colors.danger} />
            <AppText variant="title" style={{ marginTop: 12 }}>Export failed</AppText>
            <AppText variant="body" style={{ textAlign: 'center', marginTop: 6 }} selectable>{state.message}</AppText>
            <AppText variant="caption" style={{ textAlign: 'center', marginTop: 10 }}>Try 720p or 30 fps. Full log: adb logcat -s ExportService</AppText>
            <GradientButton label="Try again" icon="refresh" style={{ marginTop: 20 }} onPress={() => setState({ phase: 'setup' })} />
          </View>
        )}
      </View>
    </SafeAreaView>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.stat}>
      <AppText variant="caption">{label}</AppText>
      <AppText style={styles.statValue}>{value}</AppText>
    </View>
  );
}

function ProgressBar({ value }: { value: number }) {
  const anim = useAnimatedStyle(() => ({ width: withTiming(`${Math.max(2, value)}%`, { duration: 250 }) }));
  return (
    <View style={styles.track}>
      <Animated.View style={[styles.fillWrap, anim]}>
        <LinearGradient colors={gradients.brand} start={{ x: 0, y: 0 }} end={{ x: 1, y: 0 }} style={StyleSheet.absoluteFill} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  body: { flex: 1, padding: 20 },
  summary: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 14, borderRadius: radius.lg, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  stats: { flexDirection: 'row', gap: 10, marginTop: 20 },
  stat: { flex: 1, padding: 12, borderRadius: radius.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border },
  statValue: { fontFamily: font.bold, fontSize: 14, color: colors.text, marginTop: 2 },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  big: { fontFamily: font.black, fontSize: 64, color: colors.text },
  track: { width: '100%', height: 12, borderRadius: 6, backgroundColor: colors.surface2, overflow: 'hidden', marginTop: 10 },
  fillWrap: { height: '100%', borderRadius: 6, overflow: 'hidden' },
  doneIcon: { width: 96, height: 96, borderRadius: 48, alignItems: 'center', justifyContent: 'center' },
  doneRow: { flexDirection: 'row', gap: 12, marginTop: 26, alignSelf: 'stretch' },
});
