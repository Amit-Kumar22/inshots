// Keeps the native preview in sync with the Project JSON and the JS playhead.
// - Project changes -> rebuild the native Composition (debounced, keeps position).
// - Native position/state events -> editor store (playhead, playing).
// - Native errors -> visible toast (never fail silently).
import { useEffect, useRef } from 'react';

import { EditorEngine } from '../../modules/editor-engine';
import { useEditor } from '../state/editorStore';
import { toast } from '../ui/components/Toast';

export function usePreviewSync() {
  const project = useEditor((s) => s.project);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastJson = useRef('');

  useEffect(() => {
    if (!project) return;
    // Name / timestamps don't change the picture: ignore them for the preview.
    const json = JSON.stringify({ ...project, name: '', updatedAt: 0 });
    if (json === lastJson.current) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      lastJson.current = json;
      EditorEngine.previewLoad(json, useEditor.getState().playhead).catch((e: Error) => toast.error(`Preview: ${e.message}`));
    }, 220);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, [project]);

  useEffect(() => {
    const subs = [
      EditorEngine.addListener('onPreviewPosition', (e) => {
        const s = useEditor.getState();
        if (e.playing || !s.playing) s.setPlayhead(e.positionMs);
      }),
      EditorEngine.addListener('onPreviewState', (e) => useEditor.getState().setPlaying(e.playing)),
      EditorEngine.addListener('onEngineError', (e) => toast.error(`${e.where}: ${e.message}`)),
    ];
    return () => {
      subs.forEach((s) => s.remove());
      EditorEngine.previewPause().catch(() => {});
      lastJson.current = '';
    };
  }, []);
}

export const preview = {
  play: () => EditorEngine.previewPlay().catch(() => {}),
  pause: () => EditorEngine.previewPause().catch(() => {}),
  toggle: () => (useEditor.getState().playing ? preview.pause() : preview.play()),
  seek: (ms: number, scrubbing = false) => EditorEngine.previewSeek(ms, scrubbing).catch(() => {}),
};
