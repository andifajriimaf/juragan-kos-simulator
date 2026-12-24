import test from 'node:test';
import assert from 'node:assert/strict';
import {
  blockBSignText,
  gateSignText,
  makeBlockBSignTexture,
  makeGateSignTexture,
  makeKosBannerTexture,
  resolveBannerPalette,
  resolveGateSignPalette,
} from '../src/world/signTextures.ts';
import { WEED_INTERACT_MAX_DIST, interactMaxDistance } from '../src/ui/interactions/raycastTargetSystem.ts';

/** Canvas tiruan: semua metode gambar jadi no-op, properti bisa ditulis. */
function withMockCanvas<T>(fn: () => T): T {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const gradient = { addColorStop: () => {} };
  const ctx = new Proxy({} as Record<string, unknown>, {
    get(target, key) {
      if (typeof key === 'symbol') return undefined;
      if (key in target) return target[key];
      if (key === 'createLinearGradient' || key === 'createRadialGradient') return () => gradient;
      if (key === 'measureText') return () => ({ width: 10 });
      return () => {};
    },
    set(target, key, value) {
      if (typeof key === 'string') target[key] = value;
      return true;
    },
  });
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') return { width: 0, height: 0, getContext: () => ctx };
      return {};
    },
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
  }
}

test('plang kosan punya palet per tema dan jatuh ke palet klasik tanpa tema', () => {
  const klasik = resolveGateSignPalette(null);
  assert.deepEqual(resolveGateSignPalette('klasik'), klasik);
  assert.deepEqual(resolveGateSignPalette(undefined), klasik);
  assert.deepEqual(resolveGateSignPalette('tema-tidak-dikenal'), klasik);

  const themes = ['klasik', 'minimalis', 'industrial', 'japandi', 'sultan'];
  const papan = new Set<string>();
  for (const id of themes) {
    const pal = resolveGateSignPalette(id);
    for (const key of ['boardLight', 'boardDark', 'ink', 'trim'] as const) {
      assert.match(pal[key], /^#[0-9a-f]{6}$/i, `${id}.${key} harus warna hex`);
    }
    papan.add(pal.boardDark);
  }
  // Tiap tema punya papan yang benar-benar berbeda (bukan palet sama semua).
  assert.equal(papan.size, themes.length);

  // Tema Sultan tetap emas & gelap seperti tema mewahnya.
  const sultan = resolveGateSignPalette('sultan');
  assert.equal(sultan.ink, '#fde68a');
  assert.ok(sultan.boardDark < '#222222', 'papan sultan gelap (obsidian)');
});

test('spanduk TERIMA KOS punya palet per tema yang senada dengan warna kos', () => {
  const klasik = resolveBannerPalette(null);
  assert.deepEqual(resolveBannerPalette('klasik'), klasik);
  assert.deepEqual(resolveBannerPalette(undefined), klasik);
  assert.deepEqual(resolveBannerPalette('tema-tidak-dikenal'), klasik);

  const themes = ['klasik', 'minimalis', 'industrial', 'japandi', 'sultan'];
  const kain = new Set<string>();
  for (const id of themes) {
    const pal = resolveBannerPalette(id);
    for (const key of ['clothLight', 'clothDark', 'title', 'ribbon', 'ribbonInk', 'trim'] as const) {
      assert.match(pal[key], /^#[0-9a-f]{6}$/i, `${id}.${key} harus warna hex`);
    }
    kain.add(pal.clothDark);
  }
  // Tiap tema punya kain yang benar-benar berbeda (bukan palet sama semua).
  assert.equal(kain.size, themes.length);

  // Tema klasik: kain krem hangat seperti dinding kos & pita terakota seperti gentengnya.
  assert.ok(klasik.clothLight > '#dddddd', 'kain klasik terang/krem');
  assert.equal(klasik.ribbon, '#9a3412');

  // Tema Sultan: kain gelap dengan judul emas, senada fasad mewahnya.
  const sultan = resolveBannerPalette('sultan');
  assert.equal(sultan.title, '#fde68a');
  assert.ok(sultan.clothDark < '#222222', 'kain sultan gelap');
});

test('spanduk TERIMA KOS menggambar tekstur baru mengikuti tema kos', () => {
  withMockCanvas(() => {
    const klasik = makeKosBannerTexture();
    const sultan = makeKosBannerTexture('sultan');
    assert.notEqual(klasik, sultan);
    assert.equal(klasik.image instanceof Object, true);
    klasik.dispose();
    sultan.dispose();
  });
});

test('plang lapuk sebelum dicat dan plang rapi setelah dicat memakai tekstur terpisah', () => {
  withMockCanvas(() => {
    const lapuk = makeGateSignTexture('Kos Zena');
    const rapi = makeGateSignTexture('Kos Zena', true);
    const sultan = makeGateSignTexture('Kos Zena', true, 'sultan');
    assert.notEqual(lapuk, rapi);
    assert.notEqual(rapi, sultan);
    assert.equal(lapuk.image instanceof Object, true);
    lapuk.dispose();
    rapi.dispose();
    sultan.dispose();
  });
});

test('plang Blok B memakai nama kos yang sama seperti plang Blok A, hanya subjudulnya beda', () => {
  const gate = gateSignText('Kos Zena');
  const blokB = blockBSignText('Kos Zena');
  assert.equal(gate.title, 'KOS ZENA');
  assert.equal(blokB.title, gate.title, 'judul plang Blok B harus sama dengan Blok A');
  assert.notEqual(blokB.subtitle, gate.subtitle);
  assert.match(blokB.subtitle, /BLOK B/);
  // Nama panjang tetap dipotong supaya tidak meluber keluar papan.
  assert.equal(gateSignText('Kos Sangat Panjang Sekali Namanya').title.length, 18);

  withMockCanvas(() => {
    const a = makeGateSignTexture('Kos Zena', true, 'japandi');
    const b = makeBlockBSignTexture('Kos Zena', true, 'japandi');
    assert.notEqual(a, b, 'dua papan berbeda tetap tekstur berbeda');
    a.dispose();
    b.dispose();
  });
});

test('jarak cabut rumput liar lebih dekat dari objek biasa, objek lain tidak berubah', () => {
  assert.ok(WEED_INTERACT_MAX_DIST < 1.5, 'rumput liar harus dicabut dari dekat');
  assert.equal(interactMaxDistance('weed', false), WEED_INTERACT_MAX_DIST);
  assert.equal(interactMaxDistance('weed', true), WEED_INTERACT_MAX_DIST, 'mode isometrik juga dekat');
  // Pintu, hewan, dan objek biasa tetap seperti sebelumnya.
  assert.equal(interactMaxDistance('door', false), 1.55);
  assert.equal(interactMaxDistance('pet_cat', false), 1.45);
  assert.equal(interactMaxDistance('trash', false), 2.35);
  assert.equal(interactMaxDistance('trash', true), 2.65);
});
