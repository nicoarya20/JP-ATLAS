/**
 * Beranda's Teamify-style welcome banner: a purple panel with the server's date and greeting, the page
 * title and one line on what follows. The floating squares on the right are decoration only.
 */
import { Box, Text, Title } from '@mantine/core';
import { FiSun } from 'react-icons/fi';

export const WELCOME_COPY = {
  title: 'Ringkasan kerja hari ini',
  body: 'Fokus, agenda, dan kabar proyek Anda dirangkum di bawah. Mulai dari yang paling mendesak.',
} as const;

/** Decorative squares: [size px, top %, right %, rotation deg, opacity]. */
const SQUARES: readonly [number, number, number, number, number][] = [
  [120, -18, 4, 18, 0.14],
  [72, 48, 18, -12, 0.18],
  [44, 12, 26, 30, 0.22],
  [96, 58, -4, 8, 0.1],
];

/** Fixed white, not a theme token: the banner is always purple, in light and dark mode alike. */
const ON_BANNER = '#ffffff';
const BANNER_MIN_HEIGHT = 168;

type Props = { dateLabel: string; greeting: string; name: string };

export function WelcomeBanner({ dateLabel, greeting, name }: Props) {
  return (
    <Box
      component="section"
      pos="relative"
      p={{ base: 'lg', sm: 'xl' }}
      bdrs="lg"
      mih={BANNER_MIN_HEIGHT}
      c={ON_BANNER}
      style={{
        overflow: 'hidden',
        // atlas-8 → atlas-7: both keep white text above 4.5:1 across the whole gradient.
        background:
          'linear-gradient(120deg, var(--mantine-color-atlas-filled) 0%, var(--mantine-color-atlas-7) 100%)',
      }}
    >
      <Box aria-hidden visibleFrom="sm">
        {SQUARES.map(([size, top, right, rot, alpha]) => (
          <Box
            key={`${size}-${top}`}
            pos="absolute"
            w={size}
            h={size}
            bdrs="md"
            style={{
              top: `${top}%`,
              right: `${right}%`,
              transform: `rotate(${rot}deg)`,
              background: `rgb(255 255 255 / ${alpha})`,
            }}
          />
        ))}
        <Box pos="absolute" style={{ top: '50%', right: '12%', transform: 'translateY(-50%)' }}>
          <FiSun size={56} />
        </Box>
      </Box>
      <Box pos="relative" maw={560}>
        <Text size="sm" fw={500} c={ON_BANNER}>
          {`${dateLabel} · Selamat ${greeting}, ${name}`}
        </Text>
        <Title order={1} c={ON_BANNER} mt={6}>
          {WELCOME_COPY.title}
        </Title>
        <Text size="sm" c={ON_BANNER} mt="xs">
          {WELCOME_COPY.body}
        </Text>
      </Box>
    </Box>
  );
}
