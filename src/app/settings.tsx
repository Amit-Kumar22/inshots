// Settings: Whisper server for captions, caption language, CTA text, cache.
import { router } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditorEngine } from '../../modules/editor-engine';
import { getSettings, setSettings, type Settings } from '../state/storage';
import { colors, font, radius } from '../theme';
import { AppText } from '../ui/components/AppText';
import { GhostButton, GradientButton, IconButton } from '../ui/components/Buttons';
import { Label, Segmented } from '../ui/components/Controls';
import { toast } from '../ui/components/Toast';

export default function SettingsScreen() {
  const [s, setS] = useState<Settings>(getSettings);
  const up = (patch: Partial<Settings>) => setS({ ...s, ...patch });

  const testServer = async () => {
    if (!s.captionServerUrl) return toast('Enter a URL first');
    try {
      const base = s.captionServerUrl.replace(/\/transcribe\/?$/, '');
      const r = await fetch(`${base}/health`);
      toast[r.ok ? 'success' : 'error'](r.ok ? 'Server is reachable' : `Server answered ${r.status}`);
    } catch (e) {
      toast.error(`Cannot reach server: ${(e as Error).message}`);
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      <View style={styles.top}>
        <IconButton icon="arrow-left" onPress={() => router.back()} />
        <AppText variant="title">Settings</AppText>
        <View style={{ width: 42 }} />
      </View>
      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
        <AppText variant="subtitle">Auto-captions server</AppText>
        <AppText variant="caption" style={{ marginTop: 4 }}>Whisper API on your VPS (see server/README.md). Example: https://your-vps.com/transcribe</AppText>
        <TextInput
          value={s.captionServerUrl}
          onChangeText={(captionServerUrl) => up({ captionServerUrl: captionServerUrl.trim() })}
          placeholder="https://…/transcribe"
          placeholderTextColor={colors.muted}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          style={styles.input}
        />
        <GhostButton label="Test connection" icon="lan-connect" onPress={testServer} style={{ marginTop: 10, alignSelf: 'flex-start' }} />

        <Label>Caption language</Label>
        <Segmented options={[{ value: 'auto', label: 'Auto' }, { value: 'hi', label: 'हिंदी' }, { value: 'en', label: 'English' }]} value={s.captionLanguage} onChange={(captionLanguage) => up({ captionLanguage })} />

        <Label>My Style end pill text</Label>
        <TextInput value={s.ctaText} onChangeText={(ctaText) => up({ ctaText })} style={styles.input} placeholderTextColor={colors.muted} />

        <Label>Default export</Label>
        <Segmented options={[{ value: '720p', label: '720p' }, { value: '1080p', label: '1080p' }, { value: '4k', label: '4K' }]} value={s.defaultQuality} onChange={(defaultQuality) => up({ defaultQuality })} />

        <GradientButton label="Save settings" icon="content-save" style={{ marginTop: 26 }} onPress={() => { setSettings(s); toast.success('Saved'); router.back(); }} />
        <GhostButton label="Clear thumbnail cache" icon="broom" style={{ marginTop: 12 }} onPress={() => EditorEngine.clearCache().then(() => toast.success('Cache cleared'))} />

        <View style={styles.about}>
          <AppText variant="caption">MyEditor · personal build · no login, no ads, no watermark</AppText>
          <AppText variant="caption">Engine: AndroidX Media3 (Transformer + CompositionPlayer) + OpenGL shaders</AppText>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 12, paddingVertical: 8 },
  input: {
    marginTop: 10, height: 48, borderRadius: radius.md, backgroundColor: colors.surface2, borderWidth: 1, borderColor: colors.border,
    color: colors.text, paddingHorizontal: 14, fontFamily: font.medium, fontSize: 14,
  },
  about: { marginTop: 30, gap: 4, alignItems: 'center' },
});
