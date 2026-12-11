// Pure helpers to create and read the Project JSON. No React, no side effects.
import type {
  AudioItem, Canvas, EffectItem, EffectName, Project, Ratio, TextItem, TextStyle, VideoItem,
} from './types';
import { PROJECT_VERSION } from './types';

let counter = 0;
export const uid = (prefix: string) =>
  `${prefix}_${Date.now().toString(36)}${(counter++).toString(36)}${Math.random().toString(36).slice(2, 6)}`;

export const RATIOS: Record<Ratio, { w: number; h: number; label: string }> = {
  '9:16': { w: 1080, h: 1920, label: 'Reel' },
  '1:1': { w: 1080, h: 1080, label: 'Post' },
  '16:9': { w: 1920, h: 1080, label: 'YouTube' },
  '4:5': { w: 1080, h: 1350, label: 'Portrait' },
};

export function canvasFor(ratio: Ratio, prev?: Canvas): Canvas {
  const r = RATIOS[ratio];
  return {
    ratio,
    width: r.w,
    height: r.h,
    fps: prev?.fps ?? 30,
    background: prev?.background ?? { type: 'blur', amount: 22, color: '#000000' },
  };
}

export function newProject(name = 'Untitled reel'): Project {
  const now = Date.now();
  return {
    id: uid('proj'),
    name,
    version: PROJECT_VERSION,
    createdAt: now,
    updatedAt: now,
    canvas: canvasFor('9:16'),
    tracks: [
      { id: 't_main', type: 'video', items: [] },
      { id: 't_text', type: 'text', items: [] },
      { id: 't_sticker', type: 'sticker', items: [] },
      { id: 't_audio', type: 'audio', items: [] },
      { id: 't_fx', type: 'effect', items: [] },
    ],
  };
}

export const videos = (p: Project) => p.tracks[0].items;
export const texts = (p: Project) => p.tracks[1].items;
export const stickers = (p: Project) => p.tracks[2].items;
export const audios = (p: Project) => p.tracks[3].items;
export const effects = (p: Project) => p.tracks[4].items;

export const clipDuration = (v: VideoItem) => Math.max(1, Math.round((v.trimOut - v.trimIn) / v.speed));

/** Main track is contiguous: recompute every clip's timelineStart. */
export function layoutMain(items: VideoItem[]): VideoItem[] {
  let t = 0;
  return items.map((v) => {
    const out = v.timelineStart === t ? v : { ...v, timelineStart: t };
    t += clipDuration(v);
    return out;
  });
}

export function projectDuration(p: Project): number {
  const v = videos(p);
  if (!v.length) return 0;
  const last = v[v.length - 1];
  return last.timelineStart + clipDuration(last);
}

export function makeVideoItem(info: { uri: string; type: 'video' | 'image'; durationMs: number; width: number; height: number; name: string }): VideoItem {
  const isImage = info.type === 'image';
  const dur = isImage ? 3000 : Math.max(100, Math.round(info.durationMs));
  return {
    id: uid('c'),
    type: isImage ? 'image' : 'video',
    src: info.uri,
    name: info.name,
    srcDuration: dur,
    srcWidth: info.width,
    srcHeight: info.height,
    timelineStart: 0,
    trimIn: 0,
    trimOut: dur,
    speed: 1,
    volume: 1,
    filter: 'none',
    filterStrength: 1,
    adjust: { brightness: 0, contrast: 0, saturation: 0, warmth: 0, vignette: 0 },
    crop: null,
    rotation: 0,
    flipH: false,
    flipV: false,
    transitionOut: null,
    keyframes: [],
    watermark: null,
  };
}

export const DEFAULT_TEXT_STYLE: TextStyle = {
  font: 'Poppins-ExtraBold',
  size: 72,
  color: '#FFFFFF',
  strokeColor: '#000000',
  strokeWidth: 0,
  shadow: true,
  box: null,
  boxRadius: 26,
  boxPadding: 28,
  align: 'center',
  uppercase: false,
};

export function makeTextItem(start: number, text = 'Your text', patch: Partial<TextItem> = {}): TextItem {
  return {
    id: uid('x'),
    type: 'text',
    role: 'text',
    text,
    image: null,
    timelineStart: start,
    duration: 2500,
    x: 0.5,
    y: 0.5,
    scale: 1,
    rotation: 0,
    style: { ...DEFAULT_TEXT_STYLE },
    animIn: 'pop',
    animOut: 'fade',
    mood: null,
    ...patch,
  };
}

export function makeSticker(start: number, emoji: string, image: string | null = null): TextItem {
  return makeTextItem(start, emoji, {
    id: uid('s'),
    type: 'sticker',
    role: 'sticker',
    image,
    duration: 2000,
    y: 0.35,
    style: { ...DEFAULT_TEXT_STYLE, font: 'Poppins-Regular', size: 150, shadow: false },
    animIn: 'pop',
    animOut: 'pop',
  });
}

export function makeAudioItem(
  info: { uri: string; durationMs: number; name: string },
  kind: AudioItem['kind'],
  start: number,
  maxLen?: number,
): AudioItem {
  const dur = Math.max(50, Math.round(info.durationMs));
  return {
    id: uid('a'),
    type: 'audio',
    kind,
    src: info.uri,
    name: info.name,
    srcDuration: dur,
    timelineStart: start,
    trimIn: 0,
    trimOut: maxLen ? Math.min(dur, maxLen) : dur,
    volume: kind === 'music' ? 0.5 : 1,
    fadeIn: kind === 'music' ? 500 : 0,
    fadeOut: kind === 'music' ? 1200 : 0,
  };
}

export function makeEffect(effect: EffectName, start: number, duration: number, patch: Partial<EffectItem> = {}): EffectItem {
  return {
    id: uid('e'),
    type: 'effect',
    effect,
    timelineStart: start,
    duration,
    intensity: 0.6,
    color: '#FFFFFF',
    ...patch,
  };
}

/** Find which main clip is under the playhead. */
export function clipAt(p: Project, t: number): VideoItem | undefined {
  return videos(p).find((v) => t >= v.timelineStart && t < v.timelineStart + clipDuration(v)) ?? videos(p)[videos(p).length - 1];
}

/** Migrates old drafts to the current version (add new fields with defaults here). */
export function migrate(p: Project): Project {
  if (!p.tracks[2] || p.tracks[2].type !== 'sticker') {
    const old = p.tracks as unknown as Project['tracks'][number][];
    const find = <T extends Project['tracks'][number]['type']>(t: T) => old.find((x) => x.type === t);
    p = {
      ...p,
      tracks: [
        (find('video') ?? { id: 't_main', type: 'video', items: [] }) as Project['tracks'][0],
        (find('text') ?? { id: 't_text', type: 'text', items: [] }) as Project['tracks'][1],
        (find('sticker') ?? { id: 't_sticker', type: 'sticker', items: [] }) as Project['tracks'][2],
        (find('audio') ?? { id: 't_audio', type: 'audio', items: [] }) as Project['tracks'][3],
        (find('effect') ?? { id: 't_fx', type: 'effect', items: [] }) as Project['tracks'][4],
      ],
    };
  }
  return { ...p, version: PROJECT_VERSION };
}
