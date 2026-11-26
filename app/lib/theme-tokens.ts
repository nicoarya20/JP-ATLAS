/*
 * Design tokens, Teamify-style (Nov 2026 redesign; replaces the JP Atlas lime/violet handoff): one
 * purple accent on white surfaces over a cool grey canvas, neutral charcoal in dark mode. This is the
 * only place raw colour values live; palettes, CSS variables and the anti-FOUC paint derive from it.
 */

export const FONT_FAMILY = 'Manrope, Arial, sans-serif';

/** Radius scale in px: controls 8, cards 12, modals 14, identity surfaces 16. */
export const RADIUS = { control: 8, card: 12, modal: 14, identity: 16 } as const;

/** Spacing scale in px (4/8/12/16/24/32/48/64); Mantine's xs..xl take the middle five. */
export const SPACING = { xs: 8, sm: 12, md: 16, lg: 24, xl: 32 } as const;

/** Page title: 24 px on desktop, 22 px on mobile. Section title: 17 px. Body line height 1.5. */
export const TYPE = { pageMobile: 22, page: 24, section: 17, bodyLeading: '1.5' } as const;

export type SchemeTokens = {
  canvas: string;
  surface: string;
  raised: string;
  text: string;
  muted: string;
  /** Decorative separators only; interactive borders use `control`. */
  line: string;
  control: string;
  primary: string;
  /** Hover is derived (the handoff defines none): one step off `primary`. */
  primaryHover: string;
  onPrimary: string;
  primaryBorder: string;
  violet: string;
  selected: string;
  selectedText: string;
  focus: string;
  success: string;
  successBg: string;
  warning: string;
  warningBg: string;
  danger: string;
  dangerBg: string;
  info: string;
  infoBg: string;
  veil: string;
  shadow: string;
};

export const LIGHT: SchemeTokens = {
  canvas: '#f5f6fa',
  surface: '#ffffff',
  raised: '#f3f4f9',
  text: '#1c1d2e',
  muted: '#5c6075',
  line: '#e6e8f0',
  control: '#7a7f94',
  primary: '#5b4cf5',
  primaryHover: '#4a3be0',
  onPrimary: '#ffffff',
  primaryBorder: '#5b4cf5',
  violet: '#5b4cf5',
  selected: '#eeecff',
  selectedText: '#3c2fc4',
  focus: '#5b4cf5',
  success: '#0c6847',
  successBg: '#e5f6ec',
  warning: '#805400',
  warningBg: '#fff3d6',
  danger: '#a51b3c',
  dangerBg: '#ffedf0',
  info: '#5b4cf5',
  infoBg: '#eeecff',
  veil: '#1c1d2e80',
  shadow: '0 8px 24px #1c1d2e14',
};

export const DARK: SchemeTokens = {
  canvas: '#1b1b21',
  surface: '#25252d',
  raised: '#2e2e37',
  text: '#f2f2f7',
  muted: '#a9abbd',
  line: '#3a3a46',
  control: '#8b8ea4',
  primary: '#6658f6',
  primaryHover: '#5546e8',
  onPrimary: '#ffffff',
  primaryBorder: '#6658f6',
  violet: '#b3abff',
  selected: '#2f2a5c',
  selectedText: '#e4e0ff',
  focus: '#9d93ff',
  success: '#74deae',
  successBg: '#14382e',
  warning: '#ffd17a',
  warningBg: '#382d15',
  danger: '#ffa0ac',
  dangerBg: '#381e29',
  info: '#b3abff',
  infoBg: '#2f2a5c',
  veil: '#111115bb',
  shadow: '0 8px 24px #0006',
};
