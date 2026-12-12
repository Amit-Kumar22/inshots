// The Project JSON: the single source of truth for the whole app.
// React Native edits it; the Kotlin engine (model/Project.kt) reads it for preview AND export.
// All times are milliseconds. x / y are 0..1 of the canvas, (0,0) = top-left.

export const PROJECT_VERSION = 1;

export type Ratio = '9:16' | '1:1' | '16:9' | '4:5';

export type Background =
  | { type: 'blur'; amount: number; color: string }
  | { type: 'color'; amount: number; color: string };

export type Canvas = {
  ratio: Ratio;
  width: number;
  height: number;
  fps: number;
  background: Background;
};

export type Rect01 = { x: number; y: number; w: number; h: number };

export type SfxName = 'whoosh' | 'swish' | 'pop' | 'ding' | 'boom' | 'click';

export type TransitionType = 'none' | 'fade' | 'flash' | 'zoom' | 'flash_zoom' | 'soft' | 'slide' | 'spin' | 'glitch';

export type Transition = { type: TransitionType; duration: number; sfx: SfxName | null };

export type Keyframe = { t: number; scale: number; x: number; y: number; rotation: number };

export type Adjust = {
  brightness: number;
  contrast: number;
  saturation: number;
  warmth: number;
  vignette: number;
  /** Enhance (0..1, 0 = off). Optional so older drafts still load. */
  sharpen?: number;
  denoise?: number;
  hdr?: number;
};

export type WatermarkMode = 'blur' | 'fill' | 'crop';
export type Watermark = { rect: Rect01; mode: WatermarkMode };

export type VideoItem = {
  id: string;
  type: 'video' | 'image';
  src: string;
  name: string;
  srcDuration: number;
  srcWidth: number;
  srcHeight: number;
  timelineStart: number; // recomputed: main track is always contiguous
  trimIn: number;
  trimOut: number;
  speed: number;
  volume: number;
  filter: string;
  filterStrength: number;
  adjust: Adjust;
  crop: Rect01 | null;
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  transitionOut: Transition | null;
  /** Intro at the very start of the video. Only used on the first clip. */
  transitionIn?: Transition | null;
  keyframes: Keyframe[];
  watermark: Watermark | null;
};

export type TextAnimIn = 'none' | 'pop' | 'fade' | 'zoom' | 'slide_up' | 'bounce' | 'typewriter';
export type TextAnimOut = 'none' | 'fade' | 'pop' | 'slide_down';
export type Mood = 'angry' | 'sweet' | 'shock' | 'happy' | 'sad' | 'neutral';

export type TextStyle = {
  font: string;
  size: number; // px on a 1080-wide canvas
  color: string;
  strokeColor: string | null;
  strokeWidth: number;
  shadow: boolean;
  box: string | null;
  boxRadius: number;
  boxPadding: number;
  align: 'left' | 'center' | 'right';
  uppercase: boolean;
};

export type TextItem = {
  id: string;
  type: 'text' | 'sticker';
  role: 'text' | 'caption' | 'cta' | 'sticker';
  text: string;
  image: string | null; // PNG sticker
  timelineStart: number;
  duration: number;
  x: number;
  y: number;
  scale: number;
  rotation: number;
  style: TextStyle;
  animIn: TextAnimIn;
  animOut: TextAnimOut;
  mood: Mood | null;
};

export type AudioItem = {
  id: string;
  type: 'audio';
  kind: 'music' | 'voice' | 'sfx';
  src: string;
  name: string;
  srcDuration: number;
  timelineStart: number;
  trimIn: number;
  trimOut: number;
  volume: number;
  fadeIn: number;
  fadeOut: number;
};

export type EffectName = 'shake' | 'edge_glow' | 'flash' | 'zoom_punch' | 'zoom_in' | 'glitch' | 'rgb_split';

export type EffectItem = {
  id: string;
  type: 'effect';
  effect: EffectName;
  timelineStart: number;
  duration: number;
  intensity: number;
  color: string;
  auto?: boolean; // added by My Style (so it can be re-generated)
};

export type VideoTrack = { id: 't_main'; type: 'video'; items: VideoItem[] };
export type TextTrack = { id: 't_text'; type: 'text'; items: TextItem[] };
export type StickerTrack = { id: 't_sticker'; type: 'sticker'; items: TextItem[] };
export type AudioTrack = { id: 't_audio'; type: 'audio'; items: AudioItem[] };
export type EffectTrack = { id: 't_fx'; type: 'effect'; items: EffectItem[] };

export type Track = VideoTrack | TextTrack | StickerTrack | AudioTrack | EffectTrack;

export type Project = {
  id: string;
  name: string;
  version: number;
  createdAt: number;
  updatedAt: number;
  canvas: Canvas;
  tracks: [VideoTrack, TextTrack, StickerTrack, AudioTrack, EffectTrack];
};

export type AnyItem = VideoItem | TextItem | AudioItem | EffectItem;

export type Selection =
  | { kind: 'video'; id: string }
  | { kind: 'text'; id: string }
  | { kind: 'sticker'; id: string }
  | { kind: 'audio'; id: string }
  | { kind: 'effect'; id: string }
  | null;
