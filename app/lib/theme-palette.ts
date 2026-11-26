import type { MantineColorsTuple } from '@mantine/core';

/*
 * Teamify-style palettes on Mantine's 10-step tuples (the `atlas` name stays for the purple accent). `primaryShade` is 8 for both schemes, so shade 8
 * is the filled colour in light mode (white text) and shade 9 its hover and its text on shade 1.
 * Dark mode swaps filled/text/light colours in theme-vars.ts, because one tuple cannot serve both.
 */

/** Purple: the one accent (primary action, links, selection, focus). 8 = #5b4cf5 / 9 = selected text. */
export const atlas: MantineColorsTuple = [
  '#f0eeff',
  '#e4e0ff',
  '#cbc4ff',
  '#b0a6ff',
  '#968afc',
  '#7f71f9',
  '#6c5ef7',
  '#6353f6',
  '#5b4cf5',
  '#4535d6',
];

export const ok: MantineColorsTuple = [
  '#effaf4',
  '#e5f6ec',
  '#c9ecd9',
  '#9fe0bf',
  '#74deae',
  '#4fc994',
  '#2f9e6f',
  '#0f7350',
  '#0c6847',
  '#084c35',
];

export const warn: MantineColorsTuple = [
  '#fff9ea',
  '#fff3d6',
  '#ffe6ad',
  '#ffd17a',
  '#f5b94a',
  '#e0a02a',
  '#b87b0a',
  '#966300',
  '#805400',
  '#5e3d00',
];

export const danger: MantineColorsTuple = [
  '#fff5f6',
  '#ffedf0',
  '#ffd3da',
  '#ffa0ac',
  '#f77a8a',
  '#e04e63',
  '#c63150',
  '#b52346',
  '#a51b3c',
  '#7d1230',
];

/** Neutral ramp: 0 canvas, 1 raised, 3 line, 6 control, 7 muted, 9 text (light scheme). */
export const gray: MantineColorsTuple = [
  '#f5f6fa',
  '#eef0f6',
  '#e6e8f0',
  '#d6d9e4',
  '#b4b8c8',
  '#9397aa',
  '#7a7f94',
  '#5c6075',
  '#3b3e52',
  '#1c1d2e',
];

/** Dark ramp: 0 text, 1 muted, 3 control, 4 line, 5 raised, 6 surface, 7 canvas. */
export const dark: MantineColorsTuple = [
  '#f2f2f7',
  '#a9abbd',
  '#8b8ea4',
  '#8b8ea4',
  '#3a3a46',
  '#2e2e37',
  '#25252d',
  '#1b1b21',
  '#16161b',
  '#111115',
];

/** Colour names grouped by the JP Atlas role they now express; theme-vars.ts keys dark mode off this. */
export const ROLE_NAMES = {
  interaction: ['atlas', 'blue', 'indigo', 'violet'],
  success: ['ok', 'teal', 'green'],
  warning: ['warn', 'orange', 'yellow'],
  danger: ['danger', 'red'],
} as const;

/*
 * Existing call sites say color="red" / "teal" / "blue" ...; aliasing those names to the four
 * role palettes moves the whole app onto the design-system colours without touching each one.
 */
export const STATUS_COLORS = {
  atlas,
  blue: atlas,
  indigo: atlas,
  violet: atlas,
  ok,
  teal: ok,
  green: ok,
  warn,
  orange: warn,
  yellow: warn,
  danger,
  red: danger,
  gray,
  dark,
} as const;
