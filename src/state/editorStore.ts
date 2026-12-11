// Editor state (zustand): the current Project, undo/redo history, selection and playhead.
// Every edit goes through commit(), which stores a snapshot so it can be undone.
import { create } from 'zustand';

import {
  audios, clipDuration, effects, layoutMain, makeAudioItem, makeEffect, makeSticker, makeTextItem,
  makeVideoItem, projectDuration, stickers, texts, uid, videos,
} from './project';
import type {
  AudioItem, Canvas, EffectItem, EffectName, Project, Selection, TextItem, VideoItem,
} from './types';

const MAX_HISTORY = 50;

type MediaInfo = { uri: string; type: 'video' | 'image' | 'audio'; durationMs: number; width: number; height: number; name: string };

type EditorState = {
  project: Project | null;
  past: Project[];
  future: Project[];
  selection: Selection;
  playhead: number;
  playing: boolean;
  pxPerSec: number;
  lastCommitKey: string | null;
  lastCommitAt: number;

  load: (p: Project) => void;
  close: () => void;
  /** Apply a change. Same coalesceKey within 1s = one undo step (for sliders / drags). */
  commit: (fn: (p: Project) => Project, coalesceKey?: string) => void;
  undo: () => void;
  redo: () => void;
  select: (s: Selection) => void;
  setPlayhead: (ms: number) => void;
  setPlaying: (b: boolean) => void;
  setZoom: (pxPerSec: number) => void;

  setCanvas: (patch: Partial<Canvas>, key?: string) => void;
  rename: (name: string) => void;
  addMedia: (infos: MediaInfo[], afterSelected?: boolean) => void;
  updateVideo: (id: string, patch: Partial<VideoItem> | ((v: VideoItem) => Partial<VideoItem>), key?: string) => void;
  updateText: (id: string, patch: Partial<TextItem> | ((t: TextItem) => Partial<TextItem>), key?: string) => void;
  updateAudio: (id: string, patch: Partial<AudioItem>, key?: string) => void;
  updateEffect: (id: string, patch: Partial<EffectItem>, key?: string) => void;
  addText: (text?: string, patch?: Partial<TextItem>) => string;
  addSticker: (emoji: string, image?: string | null) => string;
  addAudio: (info: { uri: string; durationMs: number; name: string }, kind: AudioItem['kind'], start?: number) => string;
  addEffect: (effect: EffectName, duration?: number, patch?: Partial<EffectItem>) => string;
  moveClip: (id: string, dir: -1 | 1) => void;
  reorderClip: (from: number, to: number) => void;
  splitAtPlayhead: () => void;
  duplicateSelected: () => void;
  deleteSelected: () => void;
};

/** Replace one item inside a given track (by index) immutably. */
function mapTrack<T extends { id: string }>(items: T[], id: string, fn: (x: T) => T): T[] {
  return items.map((x) => (x.id === id ? fn(x) : x));
}

function withTracks(p: Project, patch: Partial<{ v: VideoItem[]; t: TextItem[]; s: TextItem[]; a: AudioItem[]; e: EffectItem[] }>): Project {
  const [tv, tt, ts, ta, te] = p.tracks;
  return {
    ...p,
    tracks: [
      patch.v ? { ...tv, items: layoutMain(patch.v) } : tv,
      patch.t ? { ...tt, items: patch.t } : tt,
      patch.s ? { ...ts, items: patch.s } : ts,
      patch.a ? { ...ta, items: patch.a } : ta,
      patch.e ? { ...te, items: patch.e } : te,
    ],
  };
}

export const useEditor = create<EditorState>((set, get) => ({
  project: null,
  past: [],
  future: [],
  selection: null,
  playhead: 0,
  playing: false,
  pxPerSec: 60,
  lastCommitKey: null,
  lastCommitAt: 0,

  load: (p) => set({ project: { ...p, tracks: withTracks(p, { v: videos(p) }).tracks }, past: [], future: [], selection: null, playhead: 0, playing: false }),
  close: () => set({ project: null, past: [], future: [], selection: null }),

  commit: (fn, coalesceKey) => {
    const { project, past, lastCommitKey, lastCommitAt } = get();
    if (!project) return;
    const next = fn(project);
    if (next === project) return;
    const now = Date.now();
    const merge = coalesceKey != null && coalesceKey === lastCommitKey && now - lastCommitAt < 1000;
    set({
      project: { ...next, updatedAt: now },
      past: merge ? past : [...past, project].slice(-MAX_HISTORY),
      future: [],
      lastCommitKey: coalesceKey ?? null,
      lastCommitAt: now,
    });
  },

  undo: () => {
    const { past, project, future } = get();
    if (!past.length || !project) return;
    set({ project: past[past.length - 1], past: past.slice(0, -1), future: [project, ...future].slice(0, MAX_HISTORY), lastCommitKey: null });
  },
  redo: () => {
    const { past, project, future } = get();
    if (!future.length || !project) return;
    set({ project: future[0], future: future.slice(1), past: [...past, project].slice(-MAX_HISTORY), lastCommitKey: null });
  },

  select: (selection) => set({ selection }),
  setPlayhead: (playhead) => set({ playhead }),
  setPlaying: (playing) => set({ playing }),
  setZoom: (pxPerSec) => set({ pxPerSec: Math.max(8, Math.min(400, pxPerSec)) }),

  setCanvas: (patch, key) => get().commit((p) => ({ ...p, canvas: { ...p.canvas, ...patch } }), key),
  rename: (name) => get().commit((p) => ({ ...p, name }), 'rename'),

  addMedia: (infos, afterSelected = true) => {
    const visual = infos.filter((i) => i.type !== 'audio').map((i) => makeVideoItem(i as Parameters<typeof makeVideoItem>[0]));
    if (!visual.length) return;
    const sel = get().selection;
    get().commit((p) => {
      const list = [...videos(p)];
      let at = list.length;
      if (afterSelected && sel?.kind === 'video') {
        const idx = list.findIndex((v) => v.id === sel.id);
        if (idx >= 0) at = idx + 1;
      }
      list.splice(at, 0, ...visual);
      return withTracks(p, { v: list });
    });
  },

  updateVideo: (id, patch, key) =>
    get().commit((p) => withTracks(p, { v: mapTrack(videos(p), id, (v) => ({ ...v, ...(typeof patch === 'function' ? patch(v) : patch) })) }), key),

  updateText: (id, patch, key) =>
    get().commit((p) => {
      const apply = (t: TextItem) => ({ ...t, ...(typeof patch === 'function' ? patch(t) : patch) });
      return texts(p).some((t) => t.id === id)
        ? withTracks(p, { t: mapTrack(texts(p), id, apply) })
        : withTracks(p, { s: mapTrack(stickers(p), id, apply) });
    }, key),

  updateAudio: (id, patch, key) => get().commit((p) => withTracks(p, { a: mapTrack(audios(p), id, (a) => ({ ...a, ...patch })) }), key),
  updateEffect: (id, patch, key) => get().commit((p) => withTracks(p, { e: mapTrack(effects(p), id, (e) => ({ ...e, ...patch })) }), key),

  addText: (text = 'Your text', patch = {}) => {
    const item = makeTextItem(get().playhead, text, patch);
    get().commit((p) => withTracks(p, { t: [...texts(p), item] }));
    set({ selection: { kind: 'text', id: item.id } });
    return item.id;
  },

  addSticker: (emoji, image = null) => {
    const item = makeSticker(get().playhead, emoji, image);
    get().commit((p) => withTracks(p, { s: [...stickers(p), item] }));
    set({ selection: { kind: 'sticker', id: item.id } });
    return item.id;
  },

  addAudio: (info, kind, start) => {
    const p0 = get().project;
    const at = start ?? (kind === 'music' ? 0 : get().playhead);
    const max = p0 ? Math.max(100, projectDuration(p0) - at) : undefined;
    const item = makeAudioItem(info, kind, at, max);
    get().commit((p) => withTracks(p, { a: [...audios(p), item] }));
    set({ selection: { kind: 'audio', id: item.id } });
    return item.id;
  },

  addEffect: (effect, duration = 800, patch = {}) => {
    const item = makeEffect(effect, get().playhead, duration, patch);
    get().commit((p) => withTracks(p, { e: [...effects(p), item] }));
    set({ selection: { kind: 'effect', id: item.id } });
    return item.id;
  },

  moveClip: (id, dir) =>
    get().commit((p) => {
      const list = [...videos(p)];
      const i = list.findIndex((v) => v.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return p;
      [list[i], list[j]] = [list[j], list[i]];
      return withTracks(p, { v: list });
    }),

  reorderClip: (from, to) =>
    get().commit((p) => {
      const list = [...videos(p)];
      if (from === to || from < 0 || from >= list.length) return p;
      const [m] = list.splice(from, 1);
      list.splice(Math.max(0, Math.min(list.length, to)), 0, m);
      return withTracks(p, { v: list });
    }),

  splitAtPlayhead: () => {
    const { selection, playhead, project } = get();
    if (!project) return;
    const MIN = 100;
    if (!selection || selection.kind === 'video') {
      const list = videos(project);
      const c = selection ? list.find((v) => v.id === selection.id) : list.find((v) => playhead > v.timelineStart && playhead < v.timelineStart + clipDuration(v));
      if (!c) return;
      const local = playhead - c.timelineStart;
      if (local < MIN || clipDuration(c) - local < MIN) return;
      const cut = c.trimIn + Math.round(local * c.speed);
      const a: VideoItem = { ...c, trimOut: cut, transitionOut: null };
      const b: VideoItem = { ...c, id: uid('c'), trimIn: cut, keyframes: [] };
      get().commit((p) => withTracks(p, { v: videos(p).flatMap((v) => (v.id === c.id ? [a, b] : [v])) }));
      set({ selection: { kind: 'video', id: b.id } });
      return;
    }
    if (selection.kind === 'audio') {
      const a = audios(project).find((x) => x.id === selection.id);
      if (!a) return;
      const local = playhead - a.timelineStart;
      if (local < MIN || a.trimOut - a.trimIn - local < MIN) return;
      const first: AudioItem = { ...a, trimOut: a.trimIn + local, fadeOut: 0 };
      const second: AudioItem = { ...a, id: uid('a'), timelineStart: playhead, trimIn: a.trimIn + local, fadeIn: 0 };
      get().commit((p) => withTracks(p, { a: audios(p).flatMap((x) => (x.id === a.id ? [first, second] : [x])) }));
      return;
    }
    if (selection.kind === 'text' || selection.kind === 'sticker') {
      const list = selection.kind === 'text' ? texts(project) : stickers(project);
      const t = list.find((x) => x.id === selection.id);
      if (!t) return;
      const local = playhead - t.timelineStart;
      if (local < MIN || t.duration - local < MIN) return;
      const first = { ...t, duration: local };
      const second = { ...t, id: uid('x'), timelineStart: playhead, duration: t.duration - local };
      const next = list.flatMap((x) => (x.id === t.id ? [first, second] : [x]));
      get().commit((p) => withTracks(p, selection.kind === 'text' ? { t: next } : { s: next }));
    }
  },

  duplicateSelected: () => {
    const { selection, project } = get();
    if (!selection || !project) return;
    get().commit((p) => {
      switch (selection.kind) {
        case 'video': return withTracks(p, { v: videos(p).flatMap((v) => (v.id === selection.id ? [v, { ...v, id: uid('c') }] : [v])) });
        case 'text': return withTracks(p, { t: texts(p).flatMap((t) => (t.id === selection.id ? [t, { ...t, id: uid('x'), timelineStart: t.timelineStart + t.duration }] : [t])) });
        case 'sticker': return withTracks(p, { s: stickers(p).flatMap((t) => (t.id === selection.id ? [t, { ...t, id: uid('s'), x: Math.min(0.9, t.x + 0.08) }] : [t])) });
        case 'audio': return withTracks(p, { a: audios(p).flatMap((a) => (a.id === selection.id ? [a, { ...a, id: uid('a'), timelineStart: a.timelineStart + (a.trimOut - a.trimIn) }] : [a])) });
        case 'effect': return withTracks(p, { e: effects(p).flatMap((e) => (e.id === selection.id ? [e, { ...e, id: uid('e'), timelineStart: e.timelineStart + e.duration }] : [e])) });
      }
    });
  },

  deleteSelected: () => {
    const { selection } = get();
    if (!selection) return;
    get().commit((p) => {
      switch (selection.kind) {
        case 'video': return withTracks(p, { v: videos(p).filter((v) => v.id !== selection.id) });
        case 'text': return withTracks(p, { t: texts(p).filter((t) => t.id !== selection.id) });
        case 'sticker': return withTracks(p, { s: stickers(p).filter((t) => t.id !== selection.id) });
        case 'audio': return withTracks(p, { a: audios(p).filter((a) => a.id !== selection.id) });
        case 'effect': return withTracks(p, { e: effects(p).filter((e) => e.id !== selection.id) });
      }
    });
    set({ selection: null });
  },
}));

export { withTracks };
