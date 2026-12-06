import { useContext } from 'react';
import { useWindowDimensions } from 'react-native';
import { type EdgeInsets, SafeAreaInsetsContext } from 'react-native-safe-area-context';

const NO_INSETS: EdgeInsets = { top: 0, right: 0, bottom: 0, left: 0 };

/**
 * System bar / cutout insets. Android 15+ draws apps edge-to-edge, so content must pad itself clear of the
 * gesture or 3-button navigation bar (and side cutouts in landscape). Zero when no SafeAreaProvider is mounted.
 */
export function useInsets(): EdgeInsets {
  return useContext(SafeAreaInsetsContext) ?? NO_INSETS;
}

/**
 * Width from which the two-column tablet layout is used. 800 pt puts iPad portrait (iPad A16 / Air 11" at 820 pt,
 * iPad Pro 11" at 834 pt) and every iPad landscape in the wide layout, while iPad mini portrait (744 pt) and
 * all phones in portrait stay single-column. See DECISIONS.md (2026-11-16).
 */
export const WIDE_BREAKPOINT = 800;

/** From this width the right-hand column is wide enough for all 24 hours of the timeline in one row. */
export const FULL_DAY_ROW_WIDTH = 1100;

export interface LayoutInfo {
  width: number;
  isWide: boolean;
  isLandscape: boolean;
  /** Maximum width of the content column. */
  contentMaxWidth: number;
  /** Hours shown per row of the timeline (24 in a single row on wide landscape screens). */
  hoursPerRow: number;
  countdownFontSize: number;
  /** iPad-sized portrait (two columns, but taller than wide): Home stacks full-width rows around the columns. */
  isTabletPortrait: boolean;
  /** Size multiplier for buttons, chips, headings and timeline blocks on tablets (1 on phones). */
  uiScale: number;
}

export function layoutFor(width: number, height: number): LayoutInfo {
  const isWide = width >= WIDE_BREAKPOINT;
  const isLandscape = width > height;
  const isTabletPortrait = isWide && !isLandscape;
  // Full-width 24-hour row: wide landscape (right column >= 550 pt) or tablet portrait (timeline spans the page).
  const fullDay = width >= FULL_DAY_ROW_WIDTH || isTabletPortrait;
  return {
    width,
    isWide,
    isLandscape,
    isTabletPortrait,
    uiScale: isWide ? 1.2 : 1,
    contentMaxWidth: isWide ? 1180 : 640,
    hoursPerRow: fullDay ? 24 : 12,
    // Tablet portrait: the countdown spans the page. Two narrow columns (800-1100 pt landscape): sized to fit
    // "0:00:00" in half the width.
    countdownFontSize: isTabletPortrait ? 128 : width >= FULL_DAY_ROW_WIDTH ? 112 : isWide ? 84 : width < 360 ? 52 : 64,
  };
}

/** Responsive layout info. Re-evaluated on rotation and iPad split-view resizing. */
export function useLayout(): LayoutInfo {
  const { width, height } = useWindowDimensions();
  return layoutFor(width, height);
}
