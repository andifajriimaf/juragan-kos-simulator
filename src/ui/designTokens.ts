// Token desain UI KosKita — salinan nilai dari variabel CSS di src/style.css.
// Modul UI baru (state loading/empty/error, notifikasi, feedback transaksi)
// memakai token ini supaya warna, jarak, radius, dan ukuran teks konsisten.
// Sinkron dengan blok `:root` di src/style.css (dijaga tests/designTokens.test.ts).

export const UI_COLOR_TOKENS = {
  teak950: '#1b1613',
  teak900: '#241812',
  teak800: '#3a271e',
  cream50: '#fffbeb',
  cream100: '#fef3c7',
  amber200: '#fde68a',
  amber300: '#fcd34d',
  amber400: '#fbbf24',
  amber500: '#f59e0b',
  orange600: '#ea580c',
  orange700: '#c2410c',
  warmGray100: '#efe3d3',
  warmGray300: '#d6c5b3',
  warmGray500: '#a8a29e',
  warmGray600: '#78716c',
  success400: '#4ade80',
  danger400: '#f87171',
  surfaceHud: 'rgba(24, 18, 15, 0.78)',
  surfaceHudStrong: 'rgba(24, 18, 15, 0.92)',
  borderHud: 'rgba(251, 191, 36, 0.35)',
} as const;

export const UI_SPACING_TOKENS = {
  sp1: '4px',
  sp2: '8px',
  sp3: '12px',
  sp4: '16px',
} as const;

export const UI_RADIUS_TOKENS = {
  sm: '8px',
  md: '12px',
  pill: '999px',
} as const;

export const UI_TEXT_TOKENS = {
  min: '11px',
  xs: '12px',
  sm: '13px',
  md: '15px',
  lg: '19px',
} as const;

export const UI_TOUCH_MIN = '44px';
