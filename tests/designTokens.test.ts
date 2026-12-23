import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import {
  UI_COLOR_TOKENS,
  UI_RADIUS_TOKENS,
  UI_SPACING_TOKENS,
  UI_TEXT_TOKENS,
  UI_TOUCH_MIN,
} from '../src/ui/designTokens.ts';
import {
  NOTIFICATION_VISUALS,
  notificationToneClass,
  resolveNotificationVisual,
} from '../src/ui/notifications/notificationVisuals.ts';

const css = readFileSync(resolve('src/style.css'), 'utf8');

test('6.1.4: token TS sinkron dengan variabel CSS :root KosKita', () => {
  const rootMatch = css.match(/:root\s*\{[\s\S]*?\n\}/);
  assert.ok(rootMatch, 'blok :root harus ada di style.css');
  const root = rootMatch[0];
  const expectVar = (name: string, value: string) => {
    assert.ok(root.includes(`--${name}: ${value};`), `--${name} harus bernilai ${value}`);
  };

  const colorMap: Array<[string, string]> = [
    ['c-teak-950', UI_COLOR_TOKENS.teak950],
    ['c-teak-900', UI_COLOR_TOKENS.teak900],
    ['c-teak-800', UI_COLOR_TOKENS.teak800],
    ['c-cream-50', UI_COLOR_TOKENS.cream50],
    ['c-cream-100', UI_COLOR_TOKENS.cream100],
    ['c-amber-200', UI_COLOR_TOKENS.amber200],
    ['c-amber-300', UI_COLOR_TOKENS.amber300],
    ['c-amber-400', UI_COLOR_TOKENS.amber400],
    ['c-amber-500', UI_COLOR_TOKENS.amber500],
    ['c-orange-600', UI_COLOR_TOKENS.orange600],
    ['c-orange-700', UI_COLOR_TOKENS.orange700],
    ['c-warm-gray-100', UI_COLOR_TOKENS.warmGray100],
    ['c-warm-gray-300', UI_COLOR_TOKENS.warmGray300],
    ['c-warm-gray-500', UI_COLOR_TOKENS.warmGray500],
    ['c-warm-gray-600', UI_COLOR_TOKENS.warmGray600],
    ['c-success-400', UI_COLOR_TOKENS.success400],
    ['c-danger-400', UI_COLOR_TOKENS.danger400],
    ['surface-hud', UI_COLOR_TOKENS.surfaceHud],
    ['surface-hud-strong', UI_COLOR_TOKENS.surfaceHudStrong],
    ['border-hud', UI_COLOR_TOKENS.borderHud],
  ];
  for (const [name, value] of colorMap) expectVar(name, value);

  expectVar('sp-1', UI_SPACING_TOKENS.sp1);
  expectVar('sp-2', UI_SPACING_TOKENS.sp2);
  expectVar('sp-3', UI_SPACING_TOKENS.sp3);
  expectVar('sp-4', UI_SPACING_TOKENS.sp4);

  expectVar('radius-sm', UI_RADIUS_TOKENS.sm);
  expectVar('radius-md', UI_RADIUS_TOKENS.md);
  expectVar('radius-pill', UI_RADIUS_TOKENS.pill);

  expectVar('text-min', UI_TEXT_TOKENS.min);
  expectVar('text-xs', UI_TEXT_TOKENS.xs);
  expectVar('text-sm', UI_TEXT_TOKENS.sm);
  expectVar('text-md', UI_TEXT_TOKENS.md);
  expectVar('text-lg', UI_TEXT_TOKENS.lg);
  expectVar('touch-min', UI_TOUCH_MIN);
});

test('6.1.4: tiap tingkat notifikasi punya ikon, label, warna, & kelas CSS konsisten', () => {
  const tones = ['sukses', 'info', 'peringatan', 'mendesak', 'kritis', 'pencapaian'] as const;
  const icons = new Set<string>();
  const labels = new Set<string>();
  const accents = new Set<string>();
  for (const tone of tones) {
    const visual = NOTIFICATION_VISUALS[tone];
    assert.equal(visual.level, tone);
    assert.ok(visual.icon.length > 0);
    assert.ok(visual.label.length > 0);
    assert.ok(visual.accentHex.startsWith('#'));
    icons.add(visual.icon);
    labels.add(visual.label);
    accents.add(visual.accentHex);
    assert.equal(resolveNotificationVisual(tone), visual);
    assert.equal(notificationToneClass(tone), `notif-${tone}`);
    assert.ok(css.includes(`.phone-notice-card.notif-${tone}`), `kelas notif-${tone} harus punya warna`);
  }
  assert.equal(icons.size, tones.length, 'ikon tiap tingkat harus berbeda');
  assert.equal(labels.size, tones.length, 'label tiap tingkat harus berbeda');
  assert.equal(accents.size, tones.length, 'warna aksen tiap tingkat harus berbeda');

  // Prioritas: kritis paling tinggi, info paling rendah.
  assert.equal(NOTIFICATION_VISUALS.kritis.priority > NOTIFICATION_VISUALS.peringatan.priority, true);
  assert.equal(NOTIFICATION_VISUALS.info.priority, 0);
  // Tingkat tak dikenal jatuh ke info (tidak pernah undefined).
  assert.equal(resolveNotificationVisual('entah').level, 'info');
  assert.equal(notificationToneClass('entah'), 'notif-info');
});

test('6.1.4: kelas .ui-state memakai token jarak/radius/teks, bukan angka liar', () => {
  assert.ok(css.includes('.ui-state {'));
  assert.ok(css.includes('gap: var(--sp-1);'));
  assert.ok(css.includes('padding: var(--sp-3) var(--sp-2);'));
  assert.ok(css.includes('border-radius: var(--radius-md);'));
  assert.ok(css.includes('font-size: calc(11.5px * var(--ui-text-scale));'));
  assert.ok(css.includes('.ui-state-error'));
  assert.ok(css.includes('.ui-state-loading .ui-state-icon'));
  assert.ok(css.includes('@keyframes uiStatePulse'));
  assert.ok(css.includes('body.reduce-motion .ui-state-loading .ui-state-icon { animation: none; }'));
});
