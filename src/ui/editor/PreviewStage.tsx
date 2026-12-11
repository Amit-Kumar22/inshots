// The preview area: native preview (exactly what export renders) at the canvas aspect ratio,
// plus touch overlays: drag/pinch the selected text or sticker, and draw the watermark box.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture, usePinchGesture, useSimultaneousGestures } from 'react-native-gesture-handler';

import { EditorPreviewView } from '../../../modules/editor-engine';
import { preview } from '../../engine/usePreviewSync';
import { useEditor } from '../../state/editorStore';
import { videos } from '../../state/project';
import type { Rect01, TextItem } from '../../state/types';
import { colors, radius } from '../../theme';
import { AppText } from '../components/AppText';
import { GradientButton } from '../components/Buttons';
import { useSelectedText, useSelectedVideo } from './panels/useSelected';

function TextHandle({ t, W, H }: { t: TextItem; W: number; H: number }) {
  const update = useEditor((s) => s.updateText);
  const [d, setD] = useState({ dx: 0, dy: 0, s: 1 });
  const k = W / 1080;
  const lines = Math.max(1, t.text.split('\n').length);
  const estW = t.image ? t.style.size * 4 * k : Math.min(W * 0.86, Math.max(40, t.text.length * t.style.size * 0.55 * k) + (t.style.box ? t.style.boxPadding * 2 * k : 0));
  const estH = t.image ? estW : t.style.size * 1.35 * lines * k + (t.style.box ? t.style.boxPadding * 1.4 * k : 0);
  const scale = t.scale * d.s;

  const pan = usePanGesture({
    runOnJS: true,
    onUpdate: (e) => setD((x) => ({ ...x, dx: e.translationX, dy: e.translationY })),
    onDeactivate: (e) => {
      setD((x) => ({ ...x, dx: 0, dy: 0 }));
      update(t.id, { x: Math.min(1, Math.max(0, t.x + e.translationX / W)), y: Math.min(1, Math.max(0, t.y + e.translationY / H)) });
    },
  });
  const pinch = usePinchGesture({
    runOnJS: true,
    onUpdate: (e) => setD((x) => ({ ...x, s: e.scale })),
    onDeactivate: (e) => {
      setD((x) => ({ ...x, s: 1 }));
      update(t.id, { scale: Math.min(5, Math.max(0.2, t.scale * e.scale)) });
    },
  });
  const both = useSimultaneousGestures(pan, pinch);
  const w = estW * scale;
  const h = estH * scale;
  return (
    <GestureDetector gesture={both}>
      <View style={[styles.handle, {
        left: t.x * W + d.dx - w / 2, top: t.y * H + d.dy - h / 2, width: w, height: h,
        transform: [{ rotate: `${t.rotation}deg` }],
      }]}>
        <View style={styles.handleDot}><MaterialCommunityIcons name="cursor-move" size={12} color="#111" /></View>
      </View>
    </GestureDetector>
  );
}

function WatermarkBox({ rect, W, H, onChange }: { rect: Rect01; W: number; H: number; onChange: (r: Rect01) => void }) {
  const [d, setD] = useState({ mx: 0, my: 0, rx: 0, ry: 0 });
  const move = usePanGesture({
    runOnJS: true,
    onUpdate: (e) => setD((x) => ({ ...x, mx: e.translationX, my: e.translationY })),
    onDeactivate: (e) => {
      setD({ mx: 0, my: 0, rx: 0, ry: 0 });
      onChange({ ...rect, x: Math.min(1 - rect.w, Math.max(0, rect.x + e.translationX / W)), y: Math.min(1 - rect.h, Math.max(0, rect.y + e.translationY / H)) });
    },
  });
  const resize = usePanGesture({
    runOnJS: true,
    onUpdate: (e) => setD((x) => ({ ...x, rx: e.translationX, ry: e.translationY })),
    onDeactivate: (e) => {
      setD({ mx: 0, my: 0, rx: 0, ry: 0 });
      onChange({ ...rect, w: Math.min(1 - rect.x, Math.max(0.03, rect.w + e.translationX / W)), h: Math.min(1 - rect.y, Math.max(0.02, rect.h + e.translationY / H)) });
    },
  });
  return (
    <GestureDetector gesture={move}>
      <View style={[styles.wm, { left: rect.x * W + d.mx, top: rect.y * H + d.my, width: Math.max(16, rect.w * W + d.rx), height: Math.max(12, rect.h * H + d.ry) }]}>
        <AppText style={styles.wmLabel}>logo</AppText>
        <GestureDetector gesture={resize}>
          <View style={styles.wmResize} hitSlop={12} />
        </GestureDetector>
      </View>
    </GestureDetector>
  );
}

export function PreviewStage({ areaW, areaH, onAddMedia, editingWatermark }: { areaW: number; areaH: number; onAddMedia: () => void; editingWatermark: boolean }) {
  const canvas = useEditor((s) => s.project!.canvas);
  const hasClips = useEditor((s) => videos(s.project!).length > 0);
  const text = useSelectedText();
  const clip = useSelectedVideo();
  const updateVideo = useEditor((s) => s.updateVideo);
  const aspect = canvas.width / canvas.height;
  let W = areaW;
  let H = W / aspect;
  if (H > areaH) { H = areaH; W = H * aspect; }

  return (
    <View style={[styles.area, { width: areaW, height: areaH }]}>
      <View style={[styles.frame, { width: W, height: H }]}>
        {hasClips ? (
          <>
            <EditorPreviewView style={StyleSheet.absoluteFill} />
            <Pressable style={StyleSheet.absoluteFill} onPress={preview.toggle} />
            {text && <TextHandle key={text.id} t={text} W={W} H={H} />}
            {editingWatermark && clip?.watermark && (
              <WatermarkBox rect={clip.watermark.rect} W={W} H={H} onChange={(rect) => updateVideo(clip.id, { watermark: { ...clip.watermark!, rect } })} />
            )}
          </>
        ) : (
          <View style={styles.empty}>
            <MaterialCommunityIcons name="movie-open-plus-outline" size={44} color={colors.muted} />
            <AppText variant="subtitle" style={{ marginTop: 10 }}>Start with your clips</AppText>
            <AppText variant="caption" style={{ marginTop: 4, marginBottom: 16 }}>Videos and photos from your gallery</AppText>
            <GradientButton small label="Add media" icon="plus" onPress={onAddMedia} />
          </View>
        )}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  area: { alignItems: 'center', justifyContent: 'center' },
  frame: { backgroundColor: '#000', borderRadius: radius.sm, overflow: 'hidden' },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, padding: 20 },
  handle: { position: 'absolute', borderWidth: 1.5, borderColor: '#fff', borderStyle: 'dashed', borderRadius: 6 },
  handleDot: { position: 'absolute', right: -10, bottom: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center' },
  wm: { position: 'absolute', borderWidth: 2, borderColor: colors.cyan, backgroundColor: 'rgba(34,211,238,0.18)', borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  wmLabel: { fontSize: 9, color: '#fff', fontWeight: '700' },
  wmResize: { position: 'absolute', right: -8, bottom: -8, width: 16, height: 16, borderRadius: 8, backgroundColor: colors.cyan },
});
