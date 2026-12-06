import type { TextStyle, ViewStyle } from 'react-native';

/**
 * The work and rest colours. Defined ONCE here and used everywhere a state is shown: Home buttons, the timeline,
 * History rows and the Apple Watch. The watch's Swift copy (`targets/watch/Theme.swift`) is GENERATED from these
 * values by `node scripts/watch-colors.mts`, and a test fails if the two drift apart. See DECISIONS.md (2026-11-16).
 *
 * Green = work, blue = rest (the phone's existing hues; green/blue stays distinguishable for the common red-green
 * colour-vision deficiencies). Light tints so that dark text on them and the fills against the dark card both
 * pass WCAG (see `node scripts/contrast.mts`).
 */
export const stateColors = {
  work: '#4ADE80',
  rest: '#60A5FA',
  /** Text drawn on a work or rest fill. */
  onState: '#0B0F14',
} as const;

/** High-contrast dark palette for use in a cab. Ratios: `node scripts/contrast.mts`. */
export const colors = {
  bg: '#0B0F14',
  card: '#151B23',
  border: '#3A4553',
  text: '#F2F5F8',
  muted: '#A3AFBD',
  work: stateColors.work,
  rest: stateColors.rest,
  onState: stateColors.onState,
  /** Timeline: a past 15-minute block with nothing recorded. */
  none: '#8A94A3',
  /** Timeline: a block later today. */
  future: '#232B36',
  info: '#1D4ED8',
  warning: '#B45309',
  critical: '#B91C1C',
  button: '#2563EB',
  danger: '#B91C1C',
  error: '#FCA5A5',
  /** A selected choice chip: neutral, so it is never mistaken for the rest (blue) or work (green) colour. */
  selected: '#2E3A4A',
  /** Disabled controls: no fill, dashed outline, muted text. */
  disabledBorder: '#4B5563',
  disabledText: '#8C97A5',
} as const;

/** Plain style objects (no react-native runtime import, so node scripts can read this file). */
export const common = {
  screen: { flex: 1, backgroundColor: colors.bg },
  content: { padding: 16, gap: 14 },
  card: { backgroundColor: colors.card, borderRadius: 14, padding: 14, borderWidth: 1, borderColor: colors.border, gap: 8 },
  h1: { color: colors.text, fontSize: 26, fontWeight: '700' },
  h2: { color: colors.text, fontSize: 18, fontWeight: '700' },
  text: { color: colors.text, fontSize: 16 },
  muted: { color: colors.muted, fontSize: 14 },
  error: { color: colors.error, fontSize: 14 },
  input: { backgroundColor: colors.bg, borderColor: colors.border, borderWidth: 1, borderRadius: 10, color: colors.text, padding: 12, fontSize: 16 },
  row: { flexDirection: 'row', gap: 10, flexWrap: 'wrap' },
} satisfies Record<string, ViewStyle | TextStyle>;
