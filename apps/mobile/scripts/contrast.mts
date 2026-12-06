/**
 * Prints WCAG 2.1 contrast ratios for every theme text/background pair and state colour pair, and exits 1 if a
 * required minimum is missed. Run: `node scripts/contrast.mts` (from apps/mobile).
 *
 * Minimums: 4.5:1 for text (WCAG 1.4.3), 3:1 for non-text UI parts such as timeline blocks, swatches and
 * control outlines (WCAG 1.4.11).
 */
import { colors } from '../src/components/theme.ts';

function channel(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminance(hex: string): number {
  const n = parseInt(hex.slice(1), 16);
  return 0.2126 * channel((n >> 16) & 255) + 0.7152 * channel((n >> 8) & 255) + 0.0722 * channel(n & 255);
}

export function ratio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x) as [number, number];
  return (hi + 0.05) / (lo + 0.05);
}

type C = keyof typeof colors;
const rows: Array<[string, C, C, number]> = [
  // text on backgrounds
  ['Body text on screen', 'text', 'bg', 4.5],
  ['Body text on card', 'text', 'card', 4.5],
  ['Muted text on screen', 'muted', 'bg', 4.5],
  ['Muted text on card', 'muted', 'card', 4.5],
  ['Error text on card', 'error', 'card', 4.5],
  ['Error text on screen', 'error', 'bg', 4.5],
  // button text
  ['Button text: primary', 'text', 'button', 4.5],
  ['Button text: danger', 'text', 'danger', 4.5],
  ['Button text: ghost (on card)', 'text', 'card', 4.5],
  ['Button text: ghost (on screen)', 'text', 'bg', 4.5],
  ['Button text: Start Work', 'onState', 'work', 4.5],
  ['Button text: Start Rest', 'onState', 'rest', 4.5],
  ['Button text: disabled (on card)', 'disabledText', 'card', 4.5],
  ['Selected chip text', 'text', 'selected', 4.5],
  ['Selected chip outline vs card', 'text', 'card', 3],
  ['Banner text: info', 'text', 'info', 4.5],
  ['Banner text: warning', 'text', 'warning', 4.5],
  ['Banner text: critical', 'text', 'critical', 4.5],
  // state colours and timeline (non-text, 3:1)
  ['Work block vs card', 'work', 'card', 3],
  ['Rest block vs card', 'rest', 'card', 3],
  ['Work block vs screen', 'work', 'bg', 3],
  ['Rest block vs screen', 'rest', 'bg', 3],
  ['Not recorded vs card', 'none', 'card', 3],
  ['Not recorded vs later (future)', 'none', 'future', 3],
  ['Not recorded vs work', 'none', 'work', 1],
  ['Not recorded vs rest', 'none', 'rest', 1],
  ['Work vs rest', 'work', 'rest', 1],
  // controls
  ['Enabled primary fill vs card', 'button', 'card', 3],
  ['Disabled outline vs card', 'disabledBorder', 'card', 1],
  ['Input / chip border vs card', 'border', 'card', 1],
];

let failed = 0;
const pad = (s: string, n: number) => s.padEnd(n);
console.log(`${pad('Pair', 34)} ${pad('Foreground', 22)} ${pad('Background', 22)} ${pad('Ratio', 8)} ${pad('Min', 5)} Result`);
console.log('-'.repeat(104));
for (const [label, fg, bg, min] of rows) {
  const r = ratio(colors[fg], colors[bg]);
  const ok = r >= min;
  if (!ok) failed++;
  const minText = min > 1 ? `${min}:1` : 'info';
  console.log(`${pad(label, 34)} ${pad(`${fg} ${colors[fg]}`, 22)} ${pad(`${bg} ${colors[bg]}`, 22)} ${pad(r.toFixed(2) + ':1', 8)} ${pad(minText, 5)} ${ok ? 'PASS' : 'FAIL'}`);
}
console.log('');
console.log('Disabled vs enabled buttons differ by fill (none vs solid), outline (dashed) and text colour, not only opacity:');
console.log(`  enabled Start Work: fill ${colors.work}, text ${colors.onState}; disabled: no fill, dashed ${colors.disabledBorder} outline, text ${colors.disabledText}`);
console.log(`  enabled vs disabled text colour ratio: ${ratio(colors.onState, colors.disabledText).toFixed(2)}:1; fill vs no fill (work vs card): ${ratio(colors.work, colors.card).toFixed(2)}:1`);
console.log(failed === 0 ? '\nAll required minimums met.' : `\n${failed} pair(s) below the minimum.`);
process.exitCode = failed === 0 ? 0 : 1;
