// Hooks that return the currently selected item of each kind (or undefined).
import { useEditor } from '../../../state/editorStore';
import { audios, effects, stickers, texts, videos } from '../../../state/project';

export function useSelectedVideo() {
  return useEditor((s) => (s.selection?.kind === 'video' && s.project ? videos(s.project).find((v) => v.id === s.selection!.id) : undefined));
}
export function useSelectedText() {
  return useEditor((s) => {
    if (!s.project || (s.selection?.kind !== 'text' && s.selection?.kind !== 'sticker')) return undefined;
    const id = s.selection.id;
    return texts(s.project).find((t) => t.id === id) ?? stickers(s.project).find((t) => t.id === id);
  });
}
export function useSelectedAudio() {
  return useEditor((s) => (s.selection?.kind === 'audio' && s.project ? audios(s.project).find((a) => a.id === s.selection!.id) : undefined));
}
export function useSelectedEffect() {
  return useEditor((s) => (s.selection?.kind === 'effect' && s.project ? effects(s.project).find((e) => e.id === s.selection!.id) : undefined));
}
