// Audio waveform drawn with SVG from the loudness array.
import { useEffect, useState } from 'react';
import Svg, { Path } from 'react-native-svg';

import { getWave } from './mediaCache';

export function Waveform({ src, trimIn, trimOut, width, height, color }: {
  src: string; trimIn: number; trimOut: number; width: number; height: number; color: string;
}) {
  const [wave, setWave] = useState<number[]>([]);
  useEffect(() => {
    let alive = true;
    getWave(src).then((w) => alive && setWave(w));
    return () => { alive = false; };
  }, [src]);
  if (!wave.length || width < 4) return null;
  const from = Math.floor(trimIn / 50);
  const to = Math.min(wave.length, Math.ceil(trimOut / 50));
  const bars = Math.max(1, Math.min(Math.floor(width / 3), to - from));
  let d = '';
  for (let i = 0; i < bars; i++) {
    const a = from + Math.floor(((to - from) * i) / bars);
    const b = from + Math.floor(((to - from) * (i + 1)) / bars);
    let v = 0;
    for (let k = a; k < Math.max(a + 1, b); k++) v = Math.max(v, wave[k] ?? 0);
    const h = Math.max(1.5, v * (height - 4));
    const x = (i * width) / bars + 1;
    d += `M${x.toFixed(1)} ${((height - h) / 2).toFixed(1)}v${h.toFixed(1)}`;
  }
  return (
    <Svg width={width} height={height} style={{ position: 'absolute', left: 0, top: 0 }}>
      <Path d={d} stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.9} />
    </Svg>
  );
}
