// Design tokens: one dark, high-contrast "studio" theme used by every screen.
export const colors = {
  bg: '#07070C',
  bgElevated: '#0E0E17',
  surface: '#141420',
  surface2: '#1B1B2A',
  surface3: '#242437',
  border: '#2A2A3D',
  borderStrong: '#3A3A55',
  text: '#F5F5FA',
  textDim: '#B4B4C8',
  muted: '#7C7C96',
  primary: '#8B5CF6',
  primaryDeep: '#6D28D9',
  accent: '#FF3D7F',
  cyan: '#22D3EE',
  success: '#22C55E',
  warning: '#F59E0B',
  danger: '#EF4444',
  // Timeline track colours
  trackVideo: '#2B2B44',
  trackText: '#8B5CF6',
  trackSticker: '#F59E0B',
  trackAudio: '#10B981',
  trackVoice: '#22D3EE',
  trackSfx: '#F472B6',
  trackFx: '#FF3D7F',
  playhead: '#FFFFFF',
  overlay: 'rgba(5,5,10,0.72)',
};

export const gradients = {
  brand: ['#8B5CF6', '#FF3D7F'] as const,
  brandSoft: ['rgba(139,92,246,0.25)', 'rgba(255,61,127,0.18)'] as const,
  sunset: ['#FF3D7F', '#FF9F1C'] as const,
  ocean: ['#22D3EE', '#8B5CF6'] as const,
  card: ['#1B1B2A', '#121220'] as const,
};

export const radius = { xs: 6, sm: 10, md: 14, lg: 20, xl: 28, pill: 999 };
export const space = { xs: 4, sm: 8, md: 12, lg: 16, xl: 24, xxl: 32 };

export const font = {
  regular: 'Poppins-Regular',
  medium: 'Poppins-Medium',
  semibold: 'Poppins-SemiBold',
  bold: 'Poppins-Bold',
  extrabold: 'Poppins-ExtraBold',
  black: 'Poppins-Black',
};

export const type = {
  display: { fontFamily: font.extrabold, fontSize: 30, color: colors.text, letterSpacing: -0.5 },
  title: { fontFamily: font.bold, fontSize: 20, color: colors.text },
  subtitle: { fontFamily: font.semibold, fontSize: 15, color: colors.text },
  body: { fontFamily: font.regular, fontSize: 14, color: colors.textDim },
  label: { fontFamily: font.medium, fontSize: 12, color: colors.textDim },
  caption: { fontFamily: font.medium, fontSize: 10.5, color: colors.muted, letterSpacing: 0.3 },
  mono: { fontFamily: font.semibold, fontSize: 12, color: colors.text, fontVariant: ['tabular-nums' as const] },
};

/** Palette shown in colour pickers (text, box, background, glow). */
export const swatches = [
  '#FFFFFF', '#000000', '#E53935', '#FF3D7F', '#FF6FB5', '#FFD400', '#FFEB3B', '#FF9F1C',
  '#00C853', '#69F0AE', '#22D3EE', '#3D5AFE', '#8B5CF6', '#6D4C41', '#9E9E9E', '#111111',
];

/** Fonts bundled in assets/fonts (also used by the Kotlin text renderer). */
export const FONTS = [
  { id: 'Poppins-ExtraBold', label: 'Poppins XB' },
  { id: 'Poppins-Black', label: 'Poppins Black' },
  { id: 'Poppins-Bold', label: 'Poppins Bold' },
  { id: 'Poppins-SemiBold', label: 'Poppins' },
  { id: 'Anton-Regular', label: 'Anton' },
  { id: 'BebasNeue-Regular', label: 'Bebas' },
  { id: 'Bangers-Regular', label: 'Bangers' },
  { id: 'PermanentMarker-Regular', label: 'Marker' },
  { id: 'Pacifico-Regular', label: 'Pacifico' },
  { id: 'Lobster-Regular', label: 'Lobster' },
  { id: 'Hind-Bold', label: 'हिंदी Hind' },
];

export const formatTime = (ms: number, withTenths = true) => {
  const s = Math.max(0, ms) / 1000;
  const m = Math.floor(s / 60);
  const sec = Math.floor(s % 60);
  const t = Math.floor((s * 10) % 10);
  return `${m}:${sec.toString().padStart(2, '0')}${withTenths ? `.${t}` : ''}`;
};
