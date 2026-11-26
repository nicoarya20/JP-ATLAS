import { Button, type MantineThemeComponents, rem } from '@mantine/core';
import { dateInputDefaults } from './theme-date-input';
import { RADIUS } from './theme-tokens';

/** Teamify density: compact 36 px controls (the redesign trades the old 50 px touch size). */
const CONTROL = { defaultProps: { size: 'sm' } } as const;

/** Overlay behind modals and drawers: the identity navy at the handoff's veil strength. */
const OVERLAY = { color: 'var(--jp-canvas)', backgroundOpacity: 0.73 } as const;

/** Primary action = the purple accent with white text; a coloured `color` prop opts out. */
const PrimaryButton = Button.extend({
  defaultProps: { size: 'sm' },
  vars: (_theme, props) =>
    (props.variant ?? 'filled') === 'filled' && !props.color
      ? {
          root: {
            '--button-bg': 'var(--jp-primary)',
            '--button-hover': 'var(--jp-primary-hover)',
            '--button-color': 'var(--jp-on-primary)',
            '--button-bd': `${rem(1)} solid var(--jp-primary-border)`,
          },
        }
      : { root: {} },
});

/** Badge as a small Teamify pill in px: text 12, height 24, horizontal padding 10, sentence case. */
const BADGE_FONT_SIZE = 12;
const BADGE_HEIGHT = 24;
const BADGE_PADDING_X = 10;

/**
 * Component defaults (Teamify redesign): Button/inputs/toggles `sm` (36 px), ActionIcon `lg`
 * (34 px). `rem()` returns `calc(N/16 rem * var(--mantine-scale))`, so Badge dimensions follow the
 * text scale too.
 */
export const themeComponents: MantineThemeComponents = {
  Button: PrimaryButton,
  TextInput: CONTROL,
  PasswordInput: CONTROL,
  Textarea: CONTROL,
  NumberInput: CONTROL,
  Select: CONTROL,
  // Project forms use DateInput (CLAUDE.md); its defaults live in ./theme-date-input.
  DateInput: dateInputDefaults,
  // Event form (S7): TimeInput and MultiSelect also sit beside 50 px inputs and defaulted to `md`.
  TimeInput: CONTROL,
  MultiSelect: CONTROL,
  Checkbox: CONTROL,
  Radio: CONTROL,
  Switch: CONTROL,
  ActionIcon: { defaultProps: { size: 'lg' } },
  // Card 14 px and modal 16 px (RADIUS); anything else follows the 10 px control default.
  // A card is bordered unless it opts out: 116 of 121 call sites asked for it by hand. `Card`
  // renders a `Paper` and inherits this; Modal, Drawer, Menu and Popover dropdowns do not.
  Paper: { defaultProps: { radius: RADIUS.card, withBorder: true } },
  Card: { defaultProps: { radius: RADIUS.card } },
  Modal: { defaultProps: { radius: RADIUS.modal, overlayProps: OVERLAY } },
  Drawer: { defaultProps: { radius: RADIUS.modal, overlayProps: OVERLAY } },
  Badge: {
    defaultProps: { size: 'md', radius: 'xl' },
    styles: { label: { textTransform: 'none', fontWeight: 500 } },
    vars: () => ({
      root: {
        '--badge-fz': rem(BADGE_FONT_SIZE),
        '--badge-height': rem(BADGE_HEIGHT),
        '--badge-padding-x': rem(BADGE_PADDING_X),
      },
    }),
  },
};
