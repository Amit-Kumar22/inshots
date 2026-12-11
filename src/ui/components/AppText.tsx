// Text with the app's typography presets (Poppins).
import { Text, type TextProps } from 'react-native';

import { type as T } from '../../theme';

type Variant = keyof typeof T;

export function AppText({ variant = 'body', style, ...rest }: TextProps & { variant?: Variant }) {
  return <Text {...rest} style={[T[variant], style]} />;
}
