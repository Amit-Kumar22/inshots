// Design tokens: one clean light "green & white" theme used by every screen.
// Text on green buttons stays white; everything else uses these tokens.
export const colors = {
  bg: '#F5FAF6',
  bgElevated: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#EEF6F0',
  surface3: '#DCEDE2',
  border: '#DDEBE1',
  borderStrong: '#B9D3C2',
  text: '#0E2A1B',
  textDim: '#3E5C4A',
  muted: '#7B9686',
  primary: '#16A34A',
  primaryDeep: '#15803D',
  primarySoft: 'rgba(22,163,74,0.12)',
  accent: '#22C55E',
  cyan: '#0D9488',
  success: '#16A34A',
  warning: '#D97706',
  danger: '#DC2626',
  // Timeline track colours
  trackVideo: '#CFE6D7',
  trackText: '#16A34A',
  trackSticker: '#F59E0B',
  trackAudio: '#0D9488',
  trackVoice: '#0EA5E9',
  trackSfx: '#EC4899',
  trackFx: '#65A30D',
  playhead: '#0E2A1B',
  handle: '#15803D',
  overlay: 'rgba(14,42,27,0.45)',
};

export const gradients = {
  brand: ['#22C55E', '#15803D'] as const,
  brandSoft: ['rgba(34,197,94,0.18)', 'rgba(21,128,61,0.10)'] as const,
  sunset: ['#F59E0B', '#EA580C'] as const,
  ocean: ['#14B8A6', '#16A34A'] as const,
  card: ['#FFFFFF', '#F1F8F3'] as const,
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
