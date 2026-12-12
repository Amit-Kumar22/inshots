// One item on the timeline. Tap = select. When selected: drag the body to move it in time
// (overlay tracks), drag the side handles to trim. Live feedback while dragging; the change is
// committed to the Project JSON (one undo step) when the finger lifts.
import { MaterialCommunityIcons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useState, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';

import { colors } from '../../../theme';

type Props = {
  left: number;
  width: number;
  height: number;
  top: number;
  color: string;
  selected: boolean;
  movable?: boolean;
  onPress: () => void;
  onLongPress?: () => void;
  onMoveEnd?: (dxPx: number) => void;
  onTrimEnd?: (side: 'l' | 'r', dxPx: number) => void;
  /** Clamp live trim deltas (px) so the user sees the real limit. */
  clampTrim?: (side: 'l' | 'r', dxPx: number) => number;
  children?: (width: number) => ReactNode;
};

export function TrackBlock({ left, width, height, top, color, selected, movable, onPress, onLongPress, onMoveEnd, onTrimEnd, clampTrim, children }: Props) {
  const [drag, setDrag] = useState<{ mode: 'move' | 'l' | 'r'; dx: number } | null>(null);

  const move = usePanGesture({
    runOnJS: true,
    enabled: selected && !!movable,
    minDistance: 6,
    onUpdate: (e) => setDrag({ mode: 'move', dx: e.translationX }),
    onDeactivate: (e) => { setDrag(null); if (Math.abs(e.translationX) > 1) onMoveEnd?.(e.translationX); },
  });
  const trimL = usePanGesture({
    runOnJS: true,
    enabled: selected,
    minDistance: 1,
    onBegin: () => Haptics.selectionAsync().catch(() => {}),
    onUpdate: (e) => setDrag({ mode: 'l', dx: clampTrim ? clampTrim('l', e.translationX) : e.translationX }),
    onDeactivate: (e) => { setDrag(null); onTrimEnd?.('l', clampTrim ? clampTrim('l', e.translationX) : e.translationX); },
  });
  const trimR = usePanGesture({
    runOnJS: true,
    enabled: selected,
    minDistance: 1,
    onBegin: () => Haptics.selectionAsync().catch(() => {}),
    onUpdate: (e) => setDrag({ mode: 'r', dx: clampTrim ? clampTrim('r', e.translationX) : e.translationX }),
    onDeactivate: (e) => { setDrag(null); onTrimEnd?.('r', clampTrim ? clampTrim('r', e.translationX) : e.translationX); },
  });

  let l = left;
  let w = width;
  if (drag?.mode === 'move') l += drag.dx;
  if (drag?.mode === 'l') { l += drag.dx; w -= drag.dx; }
  if (drag?.mode === 'r') w += drag.dx;
  w = Math.max(8, w);

  return (
    <GestureDetector gesture={move}>
      <View style={[styles.block, { left: l, width: w, height, top, backgroundColor: color }, selected && styles.selected]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onPress} onLongPress={onLongPress} delayLongPress={350}>
          <View style={styles.inner}>{children?.(w)}</View>
        </Pressable>
        {selected && (
          <>
            <GestureDetector gesture={trimL}>
              <View style={[styles.handle, styles.handleL]} hitSlop={{ left: 14, right: 6, top: 8, bottom: 8 }}>
                <MaterialCommunityIcons name="chevron-left" size={16} color="#fff" />
              </View>
            </GestureDetector>
            <GestureDetector gesture={trimR}>
              <View style={[styles.handle, styles.handleR]} hitSlop={{ left: 6, right: 14, top: 8, bottom: 8 }}>
                <MaterialCommunityIcons name="chevron-right" size={16} color="#fff" />
              </View>
            </GestureDetector>
          </>
        )}
      </View>
    </GestureDetector>
  );
}

const styles = StyleSheet.create({
  block: { position: 'absolute', borderRadius: 8, overflow: 'visible' },
  inner: { flex: 1, borderRadius: 8, overflow: 'hidden' },
  selected: { borderWidth: 2, borderColor: colors.playhead, zIndex: 5 },
  handle: { position: 'absolute', top: -2, bottom: -2, width: 16, backgroundColor: colors.handle, alignItems: 'center', justifyContent: 'center' },
  handleL: { left: -14, borderTopLeftRadius: 8, borderBottomLeftRadius: 8 },
  handleR: { right: -14, borderTopRightRadius: 8, borderBottomRightRadius: 8 },
});
