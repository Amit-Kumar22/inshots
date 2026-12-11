// Types shared by the JS side of the native EditorEngine module.
export type MediaKind = 'visual' | 'image' | 'audio';

export type MediaInfo = {
  uri: string;
  type: 'video' | 'image' | 'audio';
  durationMs: number;
  width: number;
  height: number;
  name: string;
};

export type AudioAnalysis = { windowMs: number; durationMs: number; rms: number[] };

export type ExportOptions = { width: number; height: number; fps: number; bitrate: number; name: string };

export type EditorEngineEvents = {
  onPreviewPosition: (e: { positionMs: number; playing: boolean }) => void;
  onPreviewState: (e: { playing: boolean; ended?: boolean }) => void;
  onEngineError: (e: { where: string; message: string }) => void;
  onExportProgress: (e: { progress: number }) => void;
  onExportDone: (e: { uri: string; sizeBytes: number }) => void;
  onExportError: (e: { message: string }) => void;
  onExportCancelled: (e: Record<string, never>) => void;
};
