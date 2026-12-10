import test from 'node:test';
import assert from 'node:assert/strict';
import {
  applyTextScaleToBody,
  getTextScaleId,
  setTextScale,
  TEXT_SCALE_KEY,
  TEXT_SCALE_ORDER,
} from '../src/ui/settings/textScale.ts';
import { renderSettingsModalHtml } from '../src/ui/settings/settingsContent.ts';

function makeMemoryStorage() {
  const map = new Map<string, string>();
  return {
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => {
      map.set(k, v);
    },
  };
}

test('textScale defaults to normal and persists valid values', () => {
  const store = makeMemoryStorage();
  assert.equal(getTextScaleId(store), 'normal');

  setTextScale('besar', store);
  assert.equal(store.getItem(TEXT_SCALE_KEY), 'besar');
  assert.equal(getTextScaleId(store), 'besar');

  store.setItem(TEXT_SCALE_KEY, 'invalid');
  assert.equal(getTextScaleId(store), 'normal');
});

test('applyTextScaleToBody toggles only the matching body class', () => {
  const classes = new Set<string>();
  const target = {
    remove: (...tokens: string[]) => tokens.forEach((t) => classes.delete(t)),
    add: (...tokens: string[]) => tokens.forEach((t) => classes.add(t)),
  };

  applyTextScaleToBody('besar', target);
  assert.deepEqual([...classes], ['text-scale-besar']);

  applyTextScaleToBody('kecil', target);
  assert.deepEqual([...classes], ['text-scale-kecil']);

  applyTextScaleToBody('normal', target);
  assert.deepEqual([...classes], []);
});

test('settings modal renders all textScale buttons in Kos tab', () => {
  const html = renderSettingsModalHtml({
    activeTab: 'kos',
    audio: { master: 1, sfx: 1, bgm: 0.5, muted: false },
    kosName: 'Kos Berkah',
    cameraMode: 'isometric',
    graphicsLite: false,
    branchCount: 1,
    rating: 4.5,
    hasLandUpgrade: false,
    textScale: 'besar',
  });
  for (const id of TEXT_SCALE_ORDER) {
    assert.ok(html.includes(`id="btn-text-scale-${id}"`), `missing btn-text-scale-${id}`);
  }
  assert.ok(html.includes('id="btn-text-scale-besar" class="btn-primary"'));
});
