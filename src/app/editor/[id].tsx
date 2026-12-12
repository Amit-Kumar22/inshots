// Editor screen: top bar, live preview, transport, timeline, context toolbar and tool panels.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useRef, useState } from 'react';
import { BackHandler, StyleSheet, TextInput, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { EditorEngine } from '../../../modules/editor-engine';
import { preview, usePreviewSync } from '../../engine/usePreviewSync';
import { useEditor, withTracks } from '../../state/editorStore';
import { projectDuration, videos } from '../../state/project';
import { loadDraft, saveDraft } from '../../state/storage';
import type { VideoItem } from '../../state/types';
import { colors, font, formatTime } from '../../theme';
import { AppText } from '../../ui/components/AppText';
import { GradientButton, IconButton } from '../../ui/components/Buttons';
import { toast } from '../../ui/components/Toast';
import { CanvasPanel } from '../../ui/editor/panels/CanvasPanel';
import { CropPanel, EnhancePanel, FilterPanel, KeyframePanel, MotionPanel, SpeedPanel, TransitionPanel, VolumePanel, WatermarkPanel } from '../../ui/editor/panels/ClipPanels';
import { AudioPanel, SfxPanel, StickerPanel, VoicePanel } from '../../ui/editor/panels/MediaPanels';
import { CaptionsPanel, EffectsPanel, MyStylePanel, SmartAudioPanel } from '../../ui/editor/panels/SmartPanels';
import { TextPanel } from '../../ui/editor/panels/TextPanel';
import { PreviewStage } from '../../ui/editor/PreviewStage';
import { getThumbs } from '../../ui/editor/timeline/mediaCache';
import { Timeline } from '../../ui/editor/timeline/Timeline';
import { Toolbar, type Tool } from '../../ui/editor/Toolbar';

const MAIN_TOOLS: Tool[] = [
  { id: 'mystyle', label: 'My Style', icon: 'auto-fix', highlight: true },
  { id: 'captions', label: 'Captions', icon: 'closed-caption' },
  { id: 'media', label: 'Add clip', icon: 'plus-box-multiple' },
  { id: 'text', label: 'Text', icon: 'format-text' },
  { id: 'stickers', label: 'Stickers', icon: 'sticker-emoji' },
  { id: 'music', label: 'Music', icon: 'music' },
  { id: 'voice', label: 'Voice', icon: 'microphone' },
  { id: 'sfx', label: 'SFX', icon: 'lightning-bolt' },
  { id: 'effects', label: 'Effects', icon: 'creation' },
  { id: 'canvas', label: 'Canvas', icon: 'aspect-ratio' },
  { id: 'smart', label: 'Silence/Beat', icon: 'waveform' },
];

const CLIP_TOOLS: Tool[] = [
  { id: 'motion', label: 'Animation', icon: 'motion-play-outline', highlight: true },
  { id: 'enhance', label: 'Enhance', icon: 'auto-fix' },
  { id: 'transition', label: 'Transition', icon: 'transition' },
  { id: 'mute', label: 'Mute', icon: 'volume-off' },
  { id: 'clipfx', label: 'Effects', icon: 'creation' },
  { id: 'split', label: 'Split', icon: 'content-cut' },
  { id: 'speed', label: 'Speed', icon: 'speedometer' },
  { id: 'volume', label: 'Volume', icon: 'volume-high' },
  { id: 'filter', label: 'Filters', icon: 'palette' },
  { id: 'crop', label: 'Crop', icon: 'crop-rotate' },
  { id: 'keyframe', label: 'Keyframe', icon: 'rhombus-outline' },
  { id: 'watermark', label: 'Watermark', icon: 'eraser' },
  { id: 'left', label: 'Move ◀', icon: 'arrow-left-bold-box-outline' },
  { id: 'right', label: 'Move ▶', icon: 'arrow-right-bold-box-outline' },
  { id: 'duplicate', label: 'Duplicate', icon: 'content-copy' },
  { id: 'delete', label: 'Delete', icon: 'delete-outline', danger: true },
];

const TEXT_TOOLS: Tool[] = [
  { id: 'edit', label: 'Edit', icon: 'pencil' },
  { id: 'split', label: 'Split', icon: 'content-cut' },
  { id: 'duplicate', label: 'Duplicate', icon: 'content-copy' },
  { id: 'delete', label: 'Delete', icon: 'delete-outline', danger: true },
];

const AUDIO_TOOLS: Tool[] = [
  { id: 'edit', label: 'Volume', icon: 'tune-vertical' },
  { id: 'split', label: 'Split', icon: 'content-cut' },
  { id: 'smart', label: 'Beat sync', icon: 'metronome' },
  { id: 'duplicate', label: 'Duplicate', icon: 'content-copy' },
  { id: 'delete', label: 'Delete', icon: 'delete-outline', danger: true },
];

const FX_TOOLS: Tool[] = [
  { id: 'edit', label: 'Adjust', icon: 'tune' },
  { id: 'duplicate', label: 'Duplicate', icon: 'content-copy' },
  { id: 'delete', label: 'Delete', icon: 'delete-outline', danger: true },
];

export default function EditorScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { width, height } = useWindowDimensions();
  const project = useEditor((s) => s.project);
  const selection = useEditor((s) => s.selection);
  const playhead = useEditor((s) => s.playhead);
  const playing = useEditor((s) => s.playing);
  const canUndo = useEditor((s) => s.past.length > 0);
  const canRedo = useEditor((s) => s.future.length > 0);
  const [panel, setPanel] = useState<string | null>(null);
  const [editingWm, setEditingWm] = useState(false);
  const [renaming, setRenaming] = useState(false);
  const saveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  usePreviewSync();

  // Load the draft.
  useEffect(() => {
    const p = loadDraft(id);
    if (!p) {
      toast.error('Draft not found');
      router.back();
      return;
    }
    useEditor.getState().load(p);
    return () => useEditor.getState().close();
  }, [id]);

  // Autosave (debounced) with a thumbnail for the home screen.
  const save = useCallback(async () => {
    const p = useEditor.getState().project;
    if (!p) return;
    const first = videos(p)[0];
    const thumb = first ? (await getThumbs(first.src, first.trimIn, first.trimIn + 500, 1))[0] ?? null : null;
    saveDraft(p, { durationMs: projectDuration(p), thumb });
  }, []);
  useEffect(() => {
    if (!project) return;
    if (saveTimer.current) clearTimeout(saveTimer.current);
    saveTimer.current = setTimeout(save, 700);
  }, [project, save]);

  // Android back: close panel first, then leave.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      if (panel) { setPanel(null); setEditingWm(false); return true; }
      if (useEditor.getState().selection) { useEditor.getState().select(null); return true; }
      save();
      return false;
    });
    return () => sub.remove();
  }, [panel, save]);

  const addMedia = useCallback(async () => {
    try {
      const items = await EditorEngine.pickMedia('visual', true);
      if (items.length) {
        useEditor.getState().addMedia(items);
        toast.success(`${items.length} added`);
      }
    } catch (e) {
      toast.error((e as Error).message);
    }
  }, []);

  if (!project) return <View style={{ flex: 1, backgroundColor: colors.bg }} />;

  const total = projectDuration(project);
  const st = useEditor.getState();
  // Mute / unmute the original sound of the selected clip (photos have no sound).
  const toggleClipMute = () => {
    const clip = selection?.kind === 'video' && project ? videos(project).find((c) => c.id === selection.id) : undefined;
    if (!clip) return;
    if (clip.type === 'image') return toast('Photo me original audio nahi hota');
    st.updateVideo(clip.id, { volume: clip.volume === 0 ? 1 : 0 });
    toast.success(clip.volume === 0 ? 'Clip audio on' : 'Clip audio muted');
  };
  // Timeline button: mute / unmute the original sound of ALL clips at once.
  const toggleMuteAll = () => {
    const all = project ? videos(project) : [];
    const anyOn = all.some((c) => c.volume > 0);
    applyAll({ volume: anyOn ? 0 : 1 });
    toast.success(anyOn ? 'Original audio muted' : 'Original audio on');
  };
  const applyAll = (patch: Partial<VideoItem>) => st.commit((p) => withTracks(p, { v: videos(p).map((v) => ({ ...v, ...patch })) }));

  const kind = selection?.kind;
  const tools = kind === 'video' ? CLIP_TOOLS : kind === 'text' || kind === 'sticker' ? TEXT_TOOLS : kind === 'audio' ? AUDIO_TOOLS : kind === 'effect' ? FX_TOOLS : MAIN_TOOLS;

  const onTool = (t: string) => {
    switch (t) {
      case 'media': return addMedia();
      case 'text': st.addText(); return setPanel('textedit');
      case 'split': return st.splitAtPlayhead();
      case 'mute': return toggleClipMute();
      case 'clipfx': return setPanel('effects');
      case 'duplicate': return st.duplicateSelected();
      case 'delete': setPanel(null); return st.deleteSelected();
      case 'left': return selection && st.moveClip(selection.id, -1);
      case 'right': return selection && st.moveClip(selection.id, 1);
      case 'edit':
        return setPanel(kind === 'audio' ? 'music' : kind === 'effect' ? 'effects' : 'textedit');
      case 'music':
        st.select(null);
        return setPanel('music');
      case 'effects':
        st.select(null);
        return setPanel('effects');
      case 'stickers':
        return setPanel('stickers');
      default:
        return setPanel(t);
    }
  };

  const close = () => { setPanel(null); setEditingWm(false); };
  const previewH = Math.round(height * 0.42);

  const renderPanel = () => {
    switch (panel) {
      case 'canvas': return <CanvasPanel onClose={close} />;
      case 'textedit': return <TextPanel onClose={close} />;
      case 'stickers': return <StickerPanel onClose={close} />;
      case 'music': return <AudioPanel onClose={close} />;
      case 'voice': return <VoicePanel onClose={close} />;
      case 'sfx': return <SfxPanel onClose={close} />;
      case 'effects': return <EffectsPanel onClose={close} />;
      case 'speed': return <SpeedPanel onClose={close} />;
      case 'volume': return <VolumePanel onClose={close} />;
      case 'filter': return <FilterPanel onClose={close} applyAll={applyAll} />;
      case 'crop': return <CropPanel onClose={close} />;
      case 'transition': return <TransitionPanel onClose={close} applyAll={applyAll} />;
      case 'keyframe': return <KeyframePanel onClose={close} />;
      case 'motion': return <MotionPanel onClose={close} />;
      case 'enhance': return <EnhancePanel onClose={close} />;
      case 'watermark': return <WatermarkPanel onClose={close} editing={editingWm} setEditing={setEditingWm} />;
      case 'mystyle': return <MyStylePanel onClose={close} />;
      case 'captions': return <CaptionsPanel onClose={close} />;
      case 'smart': return <SmartAudioPanel onClose={close} />;
      default: return null;
    }
  };

  return (
    <SafeAreaView style={styles.screen} edges={['top', 'bottom']}>
      {/* Top bar */}
      <View style={styles.top}>
        <IconButton icon="arrow-left" onPress={() => { save(); router.back(); }} />
        {renaming ? (
          <TextInput
            autoFocus
            defaultValue={project.name}
            onEndEditing={(e) => { st.rename(e.nativeEvent.text.trim() || project.name); setRenaming(false); }}
            style={styles.nameInput}
            selectTextOnFocus
          />
        ) : (
          <AppText variant="subtitle" numberOfLines={1} style={styles.name} onPress={() => setRenaming(true)}>{project.name}</AppText>
        )}
        <IconButton icon="undo-variant" onPress={st.undo} disabled={!canUndo} />
        <IconButton icon="redo-variant" onPress={st.redo} disabled={!canRedo} />
        <GradientButton small label="Export" icon="export-variant" disabled={!total} onPress={() => { preview.pause(); save(); router.push(`/export/${project.id}`); }} />
      </View>

      <PreviewStage areaW={width - 24} areaH={previewH} onAddMedia={addMedia} editingWatermark={editingWm} />

      {/* Transport */}
      <View style={styles.transport}>
        <AppText variant="mono" style={{ width: 110 }}>
          {formatTime(playhead)} <AppText variant="mono" style={{ color: colors.muted }}>/ {formatTime(total)}</AppText>
        </AppText>
        <IconButton icon={playing ? 'pause' : 'play'} size={26} active onPress={preview.toggle} style={styles.play} />
        <View style={styles.zoom}>
          <IconButton icon="magnify-minus-outline" size={18} onPress={() => st.setZoom(st.pxPerSec / 1.5)} style={styles.small} />
          <IconButton icon="magnify-plus-outline" size={18} onPress={() => st.setZoom(st.pxPerSec * 1.5)} style={styles.small} />
        </View>
      </View>

      <View style={{ flex: 1 }}>
        <Timeline onAddClip={addMedia} onToggleMuteAll={toggleMuteAll} onTransitionPress={(cid) => { st.select({ kind: 'video', id: cid }); setPanel('transition'); }} />
      </View>

      <Toolbar
        tools={tools}
        onTool={onTool}
        title={kind ? kind : undefined}
        onBack={kind ? () => { st.select(null); close(); } : undefined}
      />

      {panel && renderPanel()}
      {!total && !panel && (
        <View style={styles.hint} pointerEvents="none">
          <MaterialCommunityIcons name="gesture-tap" size={14} color={colors.muted} />
          <AppText variant="caption">Tip: pinch the timeline to zoom, long-press a clip to select it</AppText>
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bg },
  top: { flexDirection: 'row', alignItems: 'center', gap: 8, paddingHorizontal: 12, paddingVertical: 8 },
  name: { flex: 1 },
  nameInput: { flex: 1, color: colors.text, fontFamily: font.semibold, fontSize: 15, borderBottomWidth: 1, borderColor: colors.primary, paddingVertical: 2 },
  transport: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 },
  play: { width: 50, height: 50, borderRadius: 25 },
  zoom: { flexDirection: 'row', gap: 6, width: 110, justifyContent: 'flex-end' },
  small: { width: 34, height: 34, borderRadius: 17 },
  hint: { position: 'absolute', bottom: 96, alignSelf: 'center', flexDirection: 'row', gap: 6, alignItems: 'center' },
});
