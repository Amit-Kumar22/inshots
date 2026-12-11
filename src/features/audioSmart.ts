// Silence cut + beat sync, both built on the loudness array from EditorEngine.analyzeAudio.
import { EditorEngine } from '../../modules/editor-engine';
import { clipDuration, makeEffect, uid, videos } from '../state/project';
import type { AudioItem, EffectItem, Project, VideoItem } from '../state/types';

const WINDOW = 20; // ms per loudness value

// ---------------- Silence cut ----------------

export type SilenceRegion = { clipId: string; from: number; to: number }; // source ms inside the clip

/** Finds parts where the voice is quiet for longer than [minMs] (default 400 ms). */
export async function findSilences(p: Project, minMs = 400, sensitivity = 0.5): Promise<SilenceRegion[]> {
  const regions: SilenceRegion[] = [];
  for (const clip of videos(p)) {
    if (clip.type !== 'video') continue;
    const a = await EditorEngine.analyzeAudio(clip.src, WINDOW);
    if (!a.rms.length) continue;
    const slice = a.rms.slice(Math.floor(clip.trimIn / WINDOW), Math.ceil(clip.trimOut / WINDOW));
    if (!slice.length) continue;
    const sorted = [...slice].sort((x, y) => x - y);
    const loud = sorted[Math.floor(sorted.length * 0.9)] || 0.0001;
    // Threshold relative to how loud the speech is, so it works for quiet and loud recordings.
    const threshold = Math.max(0.004, loud * (0.06 + 0.18 * sensitivity));
    let start = -1;
    for (let i = 0; i <= slice.length; i++) {
      const quiet = i < slice.length && slice[i] < threshold;
      if (quiet && start < 0) start = i;
      if (!quiet && start >= 0) {
        const from = clip.trimIn + start * WINDOW;
        const to = clip.trimIn + i * WINDOW;
        if (to - from >= minMs) regions.push({ clipId: clip.id, from: from + 120, to: to - 120 }); // keep a little air
        start = -1;
      }
    }
  }
  return regions.filter((r) => r.to - r.from > 100);
}

/** Removes the silent regions by splitting clips around them. */
export function removeSilences(clips: VideoItem[], regions: SilenceRegion[]): VideoItem[] {
  return clips.flatMap((c) => {
    const rs = regions.filter((r) => r.clipId === c.id).sort((a, b) => a.from - b.from);
    if (!rs.length) return [c];
    const parts: VideoItem[] = [];
    let cursor = c.trimIn;
    rs.forEach((r) => {
      if (r.from - cursor > 150) parts.push({ ...c, id: uid('c'), trimIn: cursor, trimOut: r.from, transitionOut: null, keyframes: [] });
      cursor = r.to;
    });
    if (c.trimOut - cursor > 150) parts.push({ ...c, id: uid('c'), trimIn: cursor, trimOut: c.trimOut, keyframes: [] });
    return parts.length ? parts : [c];
  });
}

// ---------------- Beat sync ----------------

/** Beat times (timeline ms) of a music item, using a simple onset (energy jump) detector. */
export async function detectBeats(music: AudioItem): Promise<number[]> {
  const a = await EditorEngine.analyzeAudio(music.src, WINDOW);
  const r = a.rms;
  if (r.length < 20) return [];
  const flux: number[] = r.map((v, i) => {
    let avg = 0;
    const from = Math.max(0, i - 10);
    for (let k = from; k < i; k++) avg += r[k];
    avg /= Math.max(1, i - from);
    return Math.max(0, v - avg * 1.1);
  });
  const mean = flux.reduce((s, v) => s + v, 0) / flux.length;
  const sd = Math.sqrt(flux.reduce((s, v) => s + (v - mean) ** 2, 0) / flux.length);
  const thr = mean + sd * 1.2;
  const beats: number[] = [];
  let last = -1e9;
  for (let i = 1; i < flux.length - 1; i++) {
    const t = i * WINDOW;
    if (flux[i] > thr && flux[i] >= flux[i - 1] && flux[i] >= flux[i + 1] && t - last > 280) {
      beats.push(t);
      last = t;
    }
  }
  return beats
    .filter((t) => t >= music.trimIn && t <= music.trimOut)
    .map((t) => music.timelineStart + (t - music.trimIn));
}

/** Small white flashes on the beats. */
export function beatFlashes(beats: number[], total: number, every = 1): EffectItem[] {
  return beats
    .filter((_, i) => i % every === 0)
    .filter((t) => t < total)
    .map((t) => makeEffect('flash', t, 160, { intensity: 0.35, auto: true }));
}

/** Moves each cut between clips to the nearest beat (within ±450 ms) by trimming the clip. */
export function snapCutsToBeats(clips: VideoItem[], beats: number[]): VideoItem[] {
  if (!beats.length) return clips;
  let t = 0;
  return clips.map((c, i) => {
    const start = t;
    const end = start + clipDuration(c);
    if (i === clips.length - 1) return c;
    const nearest = beats.reduce((best, b) => (Math.abs(b - end) < Math.abs(best - end) ? b : best), beats[0]);
    const delta = nearest - end; // timeline ms
    let next = c;
    if (Math.abs(delta) <= 450 && nearest > start + 300) {
      const newOut = Math.round(c.trimOut + delta * c.speed);
      if (newOut > c.trimIn + 200 && newOut <= c.srcDuration) next = { ...c, trimOut: newOut };
    }
    t = start + clipDuration(next);
    return next;
  });
}
