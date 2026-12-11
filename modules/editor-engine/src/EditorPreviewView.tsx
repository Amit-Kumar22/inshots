// Native preview surface. The Kotlin CompositionPlayer draws the live preview into it.
import { requireNativeView } from 'expo';
import * as React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';

type Props = { style?: StyleProp<ViewStyle> };

const NativeView: React.ComponentType<Props> = requireNativeView('EditorEngine');

export default function EditorPreviewView(props: Props) {
  return <NativeView {...props} />;
}
