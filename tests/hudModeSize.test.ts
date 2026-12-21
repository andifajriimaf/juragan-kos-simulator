import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  HUD_MODE_ORDER,
  HUD_MODES,
  applyHudModeToBody,
  getHudModeId,
  isHudModeId,
  setHudMode,
} from '../src/ui/settings/hudMode.ts';
import {
  HUD_SIZE_ORDER,
  HUD_SIZES,
  applyHudSizeToBody,
  getHudSizeId,
  isHudSizeId,
  setHudSize,
} from '../src/ui/settings/hudSize.ts';

function makeStorage(): { getItem(key: string): string | null; setItem(key: string, value: string): void } {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function makeClassList(): {
  classes: Set<string>;
  remove(...names: string[]): void;
  add(...names: string[]): void;
} {
  const classes = new Set<string>();
  return {
    classes,
    remove: (...names: string[]) => {
      for (const n of names) classes.delete(n);
    },
    add: (...names: string[]) => {
      for (const n of names) classes.add(n);
    },
  };
}

test('mode HUD Lengkap/Ringkas/Sembunyi tersimpan & diterapkan ke class body', () => {
  assert.deepEqual(HUD_MODE_ORDER, ['lengkap', 'ringkas', 'sembunyi']);
  assert.equal(HUD_MODES.ringkas.label, 'Ringkas');
  assert.equal(isHudModeId('ringkas'), true);
  assert.equal(isHudModeId('penuh'), false);

  const storage = makeStorage();
  assert.equal(getHudModeId(storage), 'lengkap');
  setHudMode('ringkas', storage);
  assert.equal(getHudModeId(storage), 'ringkas');

  const cl = makeClassList();
  applyHudModeToBody('ringkas', cl);
  assert.equal(cl.classes.has('hud-mode-ringkas'), true);
  assert.equal(cl.classes.has('hud-mode-sembunyi'), false);

  applyHudModeToBody('sembunyi', cl);
  assert.equal(cl.classes.has('hud-mode-ringkas'), false);
  assert.equal(cl.classes.has('hud-mode-sembunyi'), true);

  applyHudModeToBody('lengkap', cl);
  assert.equal(cl.classes.size, 0);
});

test('ukuran HUD Kecil/Normal/Besar terpisah dari ukuran teks & diterapkan ke body', () => {
  assert.deepEqual(HUD_SIZE_ORDER, ['kecil', 'normal', 'besar']);
  assert.ok(HUD_SIZES.kecil.scale < HUD_SIZES.normal.scale);
  assert.ok(HUD_SIZES.besar.scale > HUD_SIZES.normal.scale);
  assert.equal(isHudSizeId('besar'), true);
  assert.equal(isHudSizeId('raksasa'), false);

  const storage = makeStorage();
  assert.equal(getHudSizeId(storage), 'normal');
  setHudSize('kecil', storage);
  assert.equal(getHudSizeId(storage), 'kecil');

  const cl = makeClassList();
  applyHudSizeToBody('kecil', cl);
  assert.equal(cl.classes.has('hud-size-kecil'), true);
  assert.equal(cl.classes.has('hud-size-besar'), false);

  applyHudSizeToBody('besar', cl);
  assert.equal(cl.classes.has('hud-size-kecil'), false);
  assert.equal(cl.classes.has('hud-size-besar'), true);

  applyHudSizeToBody('normal', cl);
  assert.equal(cl.classes.size, 0);
});
