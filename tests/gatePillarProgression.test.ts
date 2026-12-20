import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeGatePillarAppearance,
  syncGatePillarMaterial,
} from '../src/world/gatePillarProgression.ts';
import { makeAbandonedBrickTexture, makeBrickTexture } from '../src/world/stylized.ts';

function withMockCanvas<T>(fn: () => T): T {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const mockCtx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    fillRect: () => {},
    beginPath: () => {},
    moveTo: () => {},
    lineTo: () => {},
    stroke: () => {},
    createLinearGradient: () => ({ addColorStop: () => {} }),
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return {
          width: 0,
          height: 0,
          getContext: () => mockCtx,
        };
      }
      return {};
    },
  };
  try {
    return fn();
  } finally {
    (globalThis as unknown as { document?: unknown }).document = prevDoc;
  }
}

test('tiang gerbang bata mulai kusam sebelum upgrade cat dan jadi bersih setelah upgrade cat dibeli', () => {
  const abandonedTex = new THREE.Texture();
  const cleanTex = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ color: 0xb8aea0, roughness: 0.94, map: abandonedTex });
  let swapCalls = 0;
  const swap = (m: THREE.MeshStandardMaterial, nextMap: THREE.Texture) => {
    if (m.map === nextMap) return;
    m.map = nextMap;
    m.needsUpdate = true;
    swapCalls++;
  };

  // Kondisi awal game (belum beli upgrade cat / tema / fasad mewah)
  const initial = syncGatePillarMaterial(mat, cleanTex, abandonedTex, false, null, swap);
  assert.equal(initial.useCleanTexture, false);
  assert.equal(mat.map, abandonedTex);
  assert.equal(mat.color.getHex(), 0xb8aea0);
  assert.equal(mat.roughness, 0.94);
  assert.equal(mat.metalness, 0.0);
  assert.equal(swapCalls, 0);

  // Pemain membeli upgrade cat tembok kosan (isCleanedUp menjadi true)
  const painted = syncGatePillarMaterial(mat, cleanTex, abandonedTex, true, null, swap);
  assert.equal(painted.useCleanTexture, true);
  assert.equal(mat.map, cleanTex);
  assert.equal(mat.color.getHex(), 0xffffff);
  assert.equal(mat.roughness, 0.82);
  assert.equal(mat.metalness, 0.0);
  assert.equal(swapCalls, 1);

  // Sinkronisasi ulang dengan status sama tidak memicu swap tekstur berulang
  syncGatePillarMaterial(mat, cleanTex, abandonedTex, true, null, swap);
  assert.equal(swapCalls, 1);

  mat.dispose();
  abandonedTex.dispose();
  cleanTex.dispose();
});

test('reload dari save yang sudah punya upgrade cat langsung memasang tiang gerbang bata bersih & tema kos', () => {
  const abandonedTex = new THREE.Texture();
  const cleanTex = new THREE.Texture();
  const mat = new THREE.MeshStandardMaterial({ color: 0xb8aea0, roughness: 0.94, map: abandonedTex });
  const swap = (m: THREE.MeshStandardMaterial, nextMap: THREE.Texture) => {
    if (m.map === nextMap) return;
    m.map = nextMap;
    m.needsUpdate = true;
  };

  // Simulasi load save yang sudah punya upgrade cat + tema Sultan
  const sultan = syncGatePillarMaterial(mat, cleanTex, abandonedTex, true, 'sultan', swap);
  assert.equal(sultan.useCleanTexture, true);
  assert.equal(mat.map, cleanTex);
  assert.equal(mat.color.getHex(), 0xfef3c7);
  assert.equal(mat.roughness, 0.52);
  assert.equal(mat.metalness, 0.08);

  // Tema industrial & japandi juga punya konfigurasi rapi
  const industrial = computeGatePillarAppearance(true, 'industrial');
  assert.equal(industrial.useCleanTexture, true);
  assert.equal(industrial.colorHex, 0xd6d3d1);

  const japandi = computeGatePillarAppearance(true, 'japandi');
  assert.equal(japandi.useCleanTexture, true);
  assert.equal(japandi.roughness, 0.74);

  mat.dispose();
  abandonedTex.dispose();
  cleanTex.dispose();
});

test('makeAbandonedBrickTexture dan makeBrickTexture menghasilkan tekstur relief terpisah', () => {
  withMockCanvas(() => {
    const abandoned = makeAbandonedBrickTexture();
    const clean = makeBrickTexture();
    assert.notEqual(abandoned, clean);
    assert.equal(abandoned.userData.reliefInvert, true);
    assert.equal(clean.userData.reliefInvert, true);
    abandoned.dispose();
    clean.dispose();
  });
});
