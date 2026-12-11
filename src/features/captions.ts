// Auto-captions (Hindi + English). Flow:
//   1. Kotlin mixes the project's audio into an .m4a (EditorEngine.extractAudio)
//   2. we upload it to the Whisper API on the user's VPS (URL set in Settings)
//   3. word timestamps -> short caption items (max 5-6 words), each with a detected mood.
// Server contract (see server/README.md):
//   POST multipart: file=<audio>, language=auto|hi|en
//   -> { "segments": [ { "start": 0.0, "end": 2.1, "text": "...", "words": [ { "word": "..", "start": 0.0, "end": 0.4 } ] } ] }
import { EditorEngine } from '../../modules/editor-engine';
import { makeTextItem } from '../state/project';
import type { Project, TextItem } from '../state/types';
import { detectMood } from './mood';
import { styleCaption } from './myStyle';

type Word = { word: string; start: number; end: number };
type Segment = { start: number; end: number; text: string; words?: Word[] };

export async function transcribe(project: Project, serverUrl: string, language: string, onStage?: (s: string) => void): Promise<Segment[]> {
  if (!serverUrl) throw new Error('Set your Whisper server URL in Settings first');
  onStage?.('Extracting audio…');
  const fileUri = await EditorEngine.extractAudio(JSON.stringify(project));
  onStage?.('Uploading to server…');
  const form = new FormData();
  // React Native FormData accepts { uri, name, type } for files.
  form.append('file', { uri: fileUri, name: 'audio.m4a', type: 'audio/mp4' } as unknown as Blob);
  form.append('language', language);
  form.append('word_timestamps', 'true');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5 * 60 * 1000);
  try {
    onStage?.('Transcribing…');
    const res = await fetch(serverUrl, { method: 'POST', body: form, signal: controller.signal });
    if (!res.ok) throw new Error(`Server error ${res.status}: ${(await res.text()).slice(0, 200)}`);
    const json = (await res.json()) as { segments?: Segment[] };
    return json.segments ?? [];
  } finally {
    clearTimeout(timer);
  }
}

/** Groups words into short captions: max [maxWords] words, break on pauses and punctuation. */
export function segmentsToCaptions(segments: Segment[], maxWords = 5): TextItem[] {
  const words: Word[] = [];
  for (const s of segments) {
    if (s.words?.length) words.push(...s.words.map((w) => ({ ...w, word: w.word.trim() })).filter((w) => w.word));
    else {
      // No word timings: spread the segment's words evenly.
      const parts = s.text.trim().split(/\s+/).filter(Boolean);
      const step = (s.end - s.start) / Math.max(1, parts.length);
      parts.forEach((w, i) => words.push({ word: w, start: s.start + i * step, end: s.start + (i + 1) * step }));
    }
  }
  const out: TextItem[] = [];
  let group: Word[] = [];
  const flush = () => {
    if (!group.length) return;
    const start = Math.round(group[0].start * 1000);
    const end = Math.round(group[group.length - 1].end * 1000);
    const text = group.map((w) => w.word).join(' ');
    out.push(makeTextItem(start, text, { role: 'caption', duration: Math.max(600, end - start + 150), mood: null }));
    group = [];
  };
  for (let i = 0; i < words.length; i++) {
    const w = words[i];
    const prev = group[group.length - 1];
    if (prev && (w.start - prev.end > 0.6 || group.length >= maxWords)) flush();
    group.push(w);
    if (/[.?!।,]$/.test(w.word) && group.length >= 2) flush();
  }
  flush();
  // Avoid overlaps: each caption ends where the next starts.
  for (let i = 0; i < out.length - 1; i++) {
    const gap = out[i + 1].timelineStart - out[i].timelineStart;
    if (out[i].duration > gap) out[i] = { ...out[i], duration: Math.max(300, gap) };
  }
  return out.map((t) => styleCaption(t, detectMood(t.text)));
}
