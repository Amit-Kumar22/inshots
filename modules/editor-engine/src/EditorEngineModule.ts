// Typed handle to the Kotlin "EditorEngine" module (modules/editor-engine/android).
import { NativeModule, requireNativeModule } from 'expo';

import type { AudioAnalysis, EditorEngineEvents, ExportOptions, MediaInfo, MediaKind } from './EditorEngine.types';

declare class EditorEngineModule extends NativeModule<EditorEngineEvents> {
  sfxDurations: Record<string, number>;
  pickMedia(kind: MediaKind, multiple: boolean): Promise<MediaInfo[]>;
  probe(uri: string): Promise<MediaInfo>;
  getThumbnails(uri: string, startMs: number, endMs: number, count: number, height: number): Promise<string[]>;
  analyzeAudio(uri: string, windowMs: number): Promise<AudioAnalysis>;
  previewLoad(projectJson: string, positionMs: number | null): Promise<void>;
  previewPlay(): Promise<void>;
  previewPause(): Promise<void>;
  previewSeek(ms: number, scrubbing: boolean): Promise<void>;
  previewRelease(): Promise<void>;
  startExport(projectJson: string, options: ExportOptions): Promise<void>;
  cancelExport(): Promise<void>;
  extractAudio(projectJson: string): Promise<string>;
  startVoiceRecording(): Promise<string>;
  stopVoiceRecording(): Promise<{ uri: string; durationMs: number }>;
  openVideo(uri: string): Promise<void>;
  shareVideo(uri: string): Promise<void>;
  getDeviceInfo(): Promise<{ supports4k: boolean; sdk: number; model: string }>;
  clearCache(): Promise<boolean>;
}

export default requireNativeModule<EditorEngineModule>('EditorEngine');
