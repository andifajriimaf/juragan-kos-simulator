import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  FENCE_WALL_DIRTY_HEX,
  computeFenceWallAppearance,
  syncFenceWallMaterial,
} from '../src/world/fenceWallProgression.ts';

function makeSwap() {
  let calls = 0;
  const swap = (m: THREE.MeshStandardMaterial, nextMap: THREE.Texture) => {
    if (m.map === nextMap) return;
    m.map = nextMap;
    m.needsUpdate = true;
    calls++;
  };
  return { swap, getCalls: () => calls };
}

test('tembok pagar halaman mulai kucel sebelum upgrade cat dan bersih setelah dicat', () => {
  const abandonedTex = new THREE.Texture();
  const cleanTex = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ color: 0xf0dfd0, roughness: 0.86, map: cleanTex });
  const { swap, getCalls } = makeSwap();

  // Kondisi awal game: belum ada cat bangunan / tema / fasad mewah -> pagar kusam.
  const initial = syncFenceWallMaterial(mat, cleanTex, abandonedTex, false, null, null, false, swap);
  assert.equal(initial.useCleanTexture, false);
  assert.equal(initial.colorHex, FENCE_WALL_DIRTY_HEX);
  assert.equal(mat.map, abandonedTex);
  assert.equal(mat.color.getHex(), FENCE_WALL_DIRTY_HEX);
  assert.equal(getCalls(), 1);

  // Pemain membeli cat luar (Rapikan & Cat Bangunan Kos) -> pagar ikut bersih warnanya.
  const painted = syncFenceWallMaterial(mat, cleanTex, abandonedTex, true, null, 0xfff3dc, false, swap);
  assert.equal(painted.useCleanTexture, true);
  assert.equal(mat.map, cleanTex);
  assert.equal(mat.color.getHex(), 0xfff3dc);
  assert.equal(getCalls(), 2);

  // Sinkronisasi ulang dengan status sama tidak memicu swap tekstur berulang.
  syncFenceWallMaterial(mat, cleanTex, abandonedTex, true, null, 0xfff3dc, false, swap);
  assert.equal(getCalls(), 2);

  mat.dispose();
  abandonedTex.dispose();
  cleanTex.dispose();
});

test('tema kos & fasad mewah juga membuat tembok pagar bersih dengan warna yang sesuai', () => {
  const sultan = computeFenceWallAppearance(true, 0xfef3c7, null, true);
  assert.equal(sultan.useCleanTexture, true);
  assert.equal(sultan.colorHex, 0xfef3c7);

  const luxFacade = computeFenceWallAppearance(true, null, null, true);
  assert.equal(luxFacade.useCleanTexture, true);
  assert.equal(luxFacade.colorHex, 0xf8fafc);

  const fallback = computeFenceWallAppearance(true, null, null, false);
  assert.equal(fallback.useCleanTexture, true);
  assert.equal(fallback.colorHex, 0xf0dfd0);
});

test('layoutFacadeSync memakai progresi tembok pagar dengan tekstur dinding kusam', async () => {
  const fs = await import('node:fs');
  const src = fs.readFileSync('src/world/layoutFacadeSync.ts', 'utf8');
  assert.ok(src.includes('syncFenceWallMaterial('));
  assert.ok(src.includes('makeAbandonedWallTexture()'));
});
