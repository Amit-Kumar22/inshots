// In-memory caches for timeline thumbnails and audio loudness (the native side also caches on disk).
import { EditorEngine } from '../../../../modules/editor-engine';

const thumbs = new Map<string, Promise<string[]>>();
const waves = new Map<string, Promise<number[]>>();

export function getThumbs(src: string, startMs: number, endMs: number, count: number): Promise<string[]> {
  const key = `${src}|${Math.round(startMs / 100)}|${Math.round(endMs / 100)}|${count}`;
  let p = thumbs.get(key);
  if (!p) {
    p = EditorEngine.getThumbnails(src, startMs, endMs, count, 96).catch(() => []);
    thumbs.set(key, p);
  }
  return p;
}

/** Loudness every 50 ms, normalised 0..1 for drawing. */
export function getWave(src: string): Promise<number[]> {
  let p = waves.get(src);
  if (!p) {
    p = EditorEngine.analyzeAudio(src, 50)
      .then((a) => {
        const max = Math.max(0.0001, ...a.rms);
        return a.rms.map((v) => Math.min(1, v / max));
      })
      .catch(() => []);
    waves.set(src, p);
  }
  return p;
}
