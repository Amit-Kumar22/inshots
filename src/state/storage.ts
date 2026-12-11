// Local storage (MMKV): drafts, settings and watermark presets. Fast, synchronous, offline.
import { createMMKV } from 'react-native-mmkv';

import { migrate } from './project';
import type { Project, Rect01, WatermarkMode } from './types';

const db = createMMKV({ id: 'myeditor' });

export type DraftMeta = { id: string; name: string; updatedAt: number; durationMs: number; thumb: string | null; ratio: string };

const INDEX = 'drafts:index';

export function listDrafts(): DraftMeta[] {
  try {
    const list = JSON.parse(db.getString(INDEX) ?? '[]') as DraftMeta[];
    return list.sort((a, b) => b.updatedAt - a.updatedAt);
  } catch {
    return [];
  }
}

export function loadDraft(id: string): Project | null {
  const raw = db.getString(`draft:${id}`);
  if (!raw) return null;
  try {
    return migrate(JSON.parse(raw) as Project);
  } catch {
    return null;
  }
}

export function saveDraft(p: Project, meta: Omit<DraftMeta, 'id' | 'name' | 'updatedAt' | 'ratio'>) {
  db.set(`draft:${p.id}`, JSON.stringify(p));
  const list = listDrafts().filter((d) => d.id !== p.id);
  list.unshift({ id: p.id, name: p.name, updatedAt: p.updatedAt, ratio: p.canvas.ratio, ...meta });
  db.set(INDEX, JSON.stringify(list));
}

export function deleteDraft(id: string) {
  db.remove(`draft:${id}`);
  db.set(INDEX, JSON.stringify(listDrafts().filter((d) => d.id !== id)));
}

export function duplicateDraft(id: string, newId: string): boolean {
  const p = loadDraft(id);
  if (!p) return false;
  const copy: Project = { ...p, id: newId, name: `${p.name} copy`, updatedAt: Date.now() };
  const meta = listDrafts().find((d) => d.id === id);
  saveDraft(copy, { durationMs: meta?.durationMs ?? 0, thumb: meta?.thumb ?? null });
  return true;
}

// ---------- Settings ----------

export type Settings = {
  captionServerUrl: string; // Whisper API on the VPS, e.g. https://my-vps.com/api/transcribe
  captionLanguage: 'auto' | 'hi' | 'en';
  defaultQuality: '720p' | '1080p' | '4k';
  defaultFps: 30 | 60;
  ctaText: string;
};

const DEFAULT_SETTINGS: Settings = {
  captionServerUrl: '',
  captionLanguage: 'auto',
  defaultQuality: '1080p',
  defaultFps: 30,
  ctaText: 'LIKE • SHARE • FOLLOW',
};

export function getSettings(): Settings {
  try {
    return { ...DEFAULT_SETTINGS, ...(JSON.parse(db.getString('settings') ?? '{}') as Partial<Settings>) };
  } catch {
    return DEFAULT_SETTINGS;
  }
}

export function setSettings(patch: Partial<Settings>) {
  db.set('settings', JSON.stringify({ ...getSettings(), ...patch }));
}

// ---------- Watermark presets (draw once, reuse) ----------

export type WatermarkPreset = { name: string; rect: Rect01; mode: WatermarkMode };

const BUILT_IN_PRESETS: WatermarkPreset[] = [
  { name: 'Veo (bottom-right)', rect: { x: 0.8, y: 0.9, w: 0.18, h: 0.07 }, mode: 'blur' },
  { name: 'KlingAI (bottom-right)', rect: { x: 0.72, y: 0.91, w: 0.26, h: 0.06 }, mode: 'blur' },
  { name: 'Top-right logo', rect: { x: 0.75, y: 0.02, w: 0.23, h: 0.07 }, mode: 'blur' },
];

export function getWatermarkPresets(): WatermarkPreset[] {
  try {
    const mine = JSON.parse(db.getString('wm:presets') ?? '[]') as WatermarkPreset[];
    return [...mine, ...BUILT_IN_PRESETS];
  } catch {
    return BUILT_IN_PRESETS;
  }
}

export function saveWatermarkPreset(p: WatermarkPreset) {
  const mine = (JSON.parse(db.getString('wm:presets') ?? '[]') as WatermarkPreset[]).filter((x) => x.name !== p.name);
  mine.unshift(p);
  db.set('wm:presets', JSON.stringify(mine));
}
