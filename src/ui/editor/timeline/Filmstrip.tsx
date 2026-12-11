// Row of video frame thumbnails inside a clip block on the timeline.
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View } from 'react-native';

import { getThumbs } from './mediaCache';

const THUMB_W = 46;

export function Filmstrip({ src, trimIn, trimOut, width, height }: { src: string; trimIn: number; trimOut: number; width: number; height: number }) {
  const count = Math.max(1, Math.min(40, Math.ceil(width / THUMB_W)));
  const [uris, setUris] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    getThumbs(src, trimIn, trimOut, count).then((u) => alive && setUris(u));
    return () => { alive = false; };
  }, [src, trimIn, trimOut, count]);
  return (
    <View style={[styles.row, { width, height }]}>
      {Array.from({ length: count }).map((_, i) => (
        uris[i] ? <Image key={i} source={{ uri: uris[i] }} style={{ width: width / count, height }} resizeMode="cover" fadeDuration={0} />
          : <View key={i} style={{ width: width / count, height, backgroundColor: i % 2 ? '#22223a' : '#1d1d33' }} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({ row: { flexDirection: 'row', overflow: 'hidden' } });
