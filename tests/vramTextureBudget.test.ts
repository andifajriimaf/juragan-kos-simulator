import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeProceduralCanvasDimensions,
  disposeStylizedTextures,
  getMaxProceduralTextureSize,
  makeAbandonedBrickTexture,
  makeAsphaltBumpTexture,
  makeAsphaltRoughnessTexture,
  makeAsphaltTexture,
  makeCozyAsphalt,
  makeCozyPaving,
  makeCozyRoadGeometry,
  makeBrickTexture,
  makeGrassTexture,
  makeGroundGlowTexture,
  makePuddleTexture,
  makeRoofTexture,
  makeWallTexture,
  makeWarmFloorTexture,
  makeWoodTexture,
  setMaxProceduralTextureSize,
  setTextureQualityScale,
} from '../src/world/stylized.ts';
import { disposeBadgeTextures, disposeSprite, makeBadgeSprite, makeCanvasTexture } from '../src/world/kosUtils.ts';
import { disposeObject3D } from '../src/world/disposeObject.ts';
import { ProceduralEnvMap } from '../src/world/proceduralEnvMap.ts';
import { disposeDetailTextures, getDetailTexture } from '../src/world/detailTextures.ts';
import { disposePropTextures, getPropTexture } from '../src/world/propTextures.ts';
import { disposeBedSheetTextures, getSheetPatternTexture } from '../src/world/bedSheetTextures.ts';
import { disposeWaterTextures, getWaterRippleTexture } from '../src/world/waterTextures.ts';
import { addPropContactShadow, disposeContactShadowResources } from '../src/world/buildingContactShadows.ts';

interface MockCanvas {
  width: number;
  height: number;
  getContext: () => Record<string, unknown>;
}

function makeMockCtx(): Record<string, unknown> {
  const noop = () => undefined;
  const grad = { addColorStop: noop };
  return {
    fillStyle: '',
    strokeStyle: '',
    lineWidth: 1,
    globalAlpha: 1,
    font: '',
    textAlign: 'left',
    textBaseline: 'alphabetic',
    filter: 'none',
    scale: noop,
    save: noop,
    restore: noop,
    translate: noop,
    rotate: noop,
    clearRect: noop,
    fillRect: noop,
    strokeRect: noop,
    beginPath: noop,
    closePath: noop,
    moveTo: noop,
    lineTo: noop,
    bezierCurveTo: noop,
    quadraticCurveTo: noop,
    arc: noop,
    ellipse: noop,
    roundRect: noop,
    fill: noop,
    stroke: noop,
    clip: noop,
    fillText: noop,
    setLineDash: noop,
    drawImage: noop,
    createLinearGradient: () => grad,
    createRadialGradient: () => grad,
    getImageData: (_x: number, _y: number, w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
    }),
    createImageData: (w: number, h: number) => ({
      data: new Uint8ClampedArray(Math.max(1, w * h * 4)),
    }),
    putImageData: noop,
  };
}

function withMockDocument<T>(fn: () => T): T {
  const prevDoc = (globalThis as { document?: unknown }).document;
  (globalThis as { document?: unknown }).document = {
    createElement: (): MockCanvas => ({
      width: 0,
      height: 0,
      getContext: () => makeMockCtx(),
    }),
  };
  try {
    return fn();
  } finally {
    if (prevDoc === undefined) {
      delete (globalThis as { document?: unknown }).document;
    } else {
      (globalThis as { document?: unknown }).document = prevDoc;
    }
  }
}

test('computeProceduralCanvasDimensions caps mobile textures proportionally without changing aspect ratio', () => {
  const mobileAsphalt = computeProceduralCanvasDimensions(1024, 512, 1, 256);
  assert.equal(mobileAsphalt.cw, 256);
  assert.equal(mobileAsphalt.ch, 128);
  assert.equal(mobileAsphalt.scaleX, 0.25);
  assert.equal(mobileAsphalt.scaleY, 0.25);

  const mobileSquare = computeProceduralCanvasDimensions(512, 512, 1, 256);
  assert.equal(mobileSquare.cw, 256);
  assert.equal(mobileSquare.ch, 256);

  const desktopWall = computeProceduralCanvasDimensions(512, 512, 1.5, 768);
  assert.equal(desktopWall.cw, 768);
  assert.equal(desktopWall.ch, 768);
});

test('stylized procedural textures are deduplicated in cache, respect mobile cap, and dispose cleanly', () => {
  withMockDocument(() => {
    disposeStylizedTextures();
    setTextureQualityScale(1);
    setMaxProceduralTextureSize(256);
    assert.equal(getMaxProceduralTextureSize(), 256);

    const w1 = makeWallTexture();
    const w2 = makeWallTexture();
    assert.strictEqual(w1, w2);
    assert.equal(w1.userData.shared, true);
    assert.equal(w1.image.width, 256);
    assert.equal(w1.image.height, 256);

    const wood1 = makeWoodTexture('#9a6337', '#6f4723');
    const wood2 = makeWoodTexture('#9a6337', '#6f4723');
    const woodOther = makeWoodTexture('#5e3418', '#42220d');
    assert.strictEqual(wood1, wood2);
    assert.notStrictEqual(wood1, woodOther);

    const floor1 = makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 7, 3);
    const floor2 = makeWarmFloorTexture('#cbb8a2', '#bfa991', '#9a8672', 7, 3);
    assert.strictEqual(floor1, floor2);

    for (const makeTexture of [makeCozyAsphalt, makeCozyPaving]) {
      const tex = makeTexture();
      assert.strictEqual(tex, makeTexture());
      assert.equal(tex.image.width, 256);
      assert.equal(tex.image.height, 256);
      assert.equal(tex.userData.relief, false);
    }
    for (const length of [160, 56]) {
      const geo = makeCozyRoadGeometry(length, 8.6);
      const uv = geo.getAttribute('uv');
      assert.equal(uv.getX(1) - uv.getX(0), length / 4);
      assert.ok(Math.abs(uv.getY(0) - uv.getY(2) - 8.6 / 4) < 1e-5);
      geo.dispose();
    }

    const asphalt = makeAsphaltTexture(20, 2, true);
    assert.strictEqual(asphalt, makeAsphaltTexture(20, 2, true));
    assert.equal(asphalt.image.width, 256);
    assert.equal(asphalt.image.height, 128);

    const asphaltBump = makeAsphaltBumpTexture(20, 2);
    assert.strictEqual(asphaltBump, makeAsphaltBumpTexture(20, 2));
    assert.equal(asphaltBump.image.width, 256);

    const asphaltRough = makeAsphaltRoughnessTexture(20, 2);
    assert.strictEqual(asphaltRough, makeAsphaltRoughnessTexture(20, 2));

    const puddle = makePuddleTexture();
    assert.strictEqual(puddle, makePuddleTexture());
    assert.equal(puddle.generateMipmaps, false);
    assert.equal(puddle.minFilter, THREE.LinearFilter);
    assert.equal(puddle.image.width, 256);

    const groundGlow = makeGroundGlowTexture();
    assert.strictEqual(groundGlow, makeGroundGlowTexture());
    assert.equal(groundGlow.generateMipmaps, false);
    assert.equal(groundGlow.minFilter, THREE.LinearFilter);
    assert.equal(groundGlow.image.width, 128);
    assert.equal(groundGlow.userData.shared, true);

    assert.strictEqual(makeBrickTexture(), makeBrickTexture());
    assert.strictEqual(makeAbandonedBrickTexture(), makeAbandonedBrickTexture());
    assert.strictEqual(makeGrassTexture(18, 18), makeGrassTexture(18, 18));
    assert.notStrictEqual(makeGrassTexture(18, 18), makeGrassTexture(14, 12));
    assert.strictEqual(makeRoofTexture(8, 3), makeRoofTexture(8, 3));
    assert.notStrictEqual(makeRoofTexture(8, 3), makeRoofTexture(2, 1));

    let disposedCount = 0;
    const origDispose = w1.dispose.bind(w1);
    w1.dispose = () => {
      disposedCount += 1;
      origDispose();
    };
    disposeStylizedTextures();
    assert.equal(disposedCount, 1);

    // Setelah dispose, pemanggilan ulang membangun tekstur baru.
    const w3 = makeWallTexture();
    assert.notStrictEqual(w3, w1);
    disposeStylizedTextures();
    setMaxProceduralTextureSize(768);
  });
});

test('makeCanvasTexture and makeBadgeSprite respect mobile VRAM cap, share badge textures, and avoid double-dispose', () => {
  withMockDocument(() => {
    disposeBadgeTextures();
    setMaxProceduralTextureSize(256);

    const sign = makeCanvasTexture(512, 128, () => undefined, { generateMipmaps: false });
    assert.equal(sign.image.width, 256);
    assert.equal(sign.image.height, 64);
    assert.equal(sign.generateMipmaps, false);
    sign.dispose();

    const s1 = makeBadgeSprite('!', '#ef4444');
    const s2 = makeBadgeSprite('!', '#ef4444');
    const map1 = (s1.material as THREE.SpriteMaterial).map!;
    const map2 = (s2.material as THREE.SpriteMaterial).map!;
    assert.strictEqual(map1, map2);
    assert.equal(map1.userData.shared, true);
    assert.equal(map1.generateMipmaps, false);

    let mapDisposeCalls = 0;
    const origMapDispose = map1.dispose.bind(map1);
    map1.dispose = () => {
      mapDisposeCalls += 1;
      origMapDispose();
    };

    // disposeSprite tidak boleh membuang shared badge texture
    disposeSprite(s1);
    assert.equal(mapDisposeCalls, 0);
    disposeSprite(s2);
    assert.equal(mapDisposeCalls, 0);

    // disposeBadgeTextures membuang tekstur shared saat teardown
    disposeBadgeTextures();
    assert.equal(mapDisposeCalls, 1);

    // Badge ephemeral (seperti persentase cuci/kering) tidak disimpan di cache dan langsung dibuang oleh disposeSprite
    const pct1 = makeBadgeSprite('C 42%', '#0284c7', '#ffffff', false);
    const pct2 = makeBadgeSprite('C 42%', '#0284c7', '#ffffff', false);
    const pctMap1 = (pct1.material as THREE.SpriteMaterial).map!;
    const pctMap2 = (pct2.material as THREE.SpriteMaterial).map!;
    assert.notStrictEqual(pctMap1, pctMap2);
    assert.notEqual(pctMap1.userData.shared, true);
    let pctDisposed = 0;
    const origPctDispose = pctMap1.dispose.bind(pctMap1);
    pctMap1.dispose = () => {
      pctDisposed += 1;
      origPctDispose();
    };
    disposeSprite(pct1);
    assert.equal(pctDisposed, 1);
    disposeSprite(pct2);
    setMaxProceduralTextureSize(768);
  });
});

test('disposeObject3D disposes all non-shared PBR map slots (CanvasTexture & DataTexture) and preserves shared maps', () => {
  withMockDocument(() => {
    const createCanvas = () => document.createElement('canvas') as unknown as HTMLCanvasElement;
    const mapTex = new THREE.CanvasTexture(createCanvas());
    const normalTex = new THREE.CanvasTexture(createCanvas());
    const roughTex = new THREE.DataTexture(new Uint8Array(4), 1, 1);
    const bumpTex = new THREE.CanvasTexture(createCanvas());
    const sharedEmissive = new THREE.CanvasTexture(createCanvas());
    sharedEmissive.userData.shared = true;

    const counts: Record<string, number> = {
      map: 0,
      normal: 0,
      rough: 0,
      bump: 0,
      shared: 0,
    };
    const track = (tex: THREE.Texture, key: string) => {
      const orig = tex.dispose.bind(tex);
      tex.dispose = () => {
        counts[key] += 1;
        orig();
      };
    };
    track(mapTex, 'map');
    track(normalTex, 'normal');
    track(roughTex, 'rough');
    track(bumpTex, 'bump');
    track(sharedEmissive, 'shared');

    const mat = new THREE.MeshStandardMaterial({
      map: mapTex,
      normalMap: normalTex,
      roughnessMap: roughTex,
      bumpMap: bumpTex,
      emissiveMap: sharedEmissive,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(1, 1, 1), mat);
    disposeObject3D(mesh);

    assert.equal(counts.map, 1);
    assert.equal(counts.normal, 1);
    assert.equal(counts.rough, 1);
    assert.equal(counts.bump, 1);
    assert.equal(counts.shared, 0);
    sharedEmissive.dispose();
  });
});

test('ProceduralEnvMap enforces adaptive maxCachedPhases and disposes evicted render targets', () => {
  const env = new ProceduralEnvMap(3);
  assert.equal(env.getMaxCachedPhases(), 3);

  const evicted: string[] = [];
  const fakeCache = (env as unknown as {
    envCache: Map<string, { dispose: () => void }>;
    envRT: { dispose: () => void } | null;
  }).envCache;
  const rtA = { dispose: () => evicted.push('A') };
  const rtB = { dispose: () => evicted.push('B') };
  const rtC = { dispose: () => evicted.push('C') };
  const rtD = { dispose: () => evicted.push('D') };
  fakeCache.set('A', rtA);
  fakeCache.set('B', rtB);
  fakeCache.set('C', rtC);
  fakeCache.set('D', rtD);
  (env as unknown as { envRT: { dispose: () => void } | null }).envRT = rtD;

  // Turunkan batas ke 2 (mode mobile/graphicsLite) -> A & B langsung di-dispose, D tetap aman
  env.setMaxCachedPhases(2);
  assert.equal(env.getCachedPhaseCount(), 2);
  assert.deepEqual(evicted, ['A', 'B']);

  env.dispose();
  assert.equal(env.getCachedPhaseCount(), 0);
  assert.deepEqual(evicted, ['A', 'B', 'C', 'D']);
});

test('shared texture module caches (detail, prop, bedSheet, water, contactShadow) dispose cleanly', () => {
  withMockDocument(() => {
    const d1 = getDetailTexture('weave');
    const p1 = getPropTexture('linen');
    const s1 = getSheetPatternTexture('stripes');
    const w1 = getWaterRippleTexture();
    const g = new THREE.Group();
    const decal = addPropContactShadow(g, 0, 0, 1);
    assert.ok(decal);
    const decalTex = (decal.material as THREE.MeshBasicMaterial).map!;
    assert.equal(decalTex.generateMipmaps, false);

    disposeDetailTextures();
    disposePropTextures();
    disposeBedSheetTextures();
    disposeWaterTextures();
    disposeContactShadowResources();

    // Memastikan cache benar-benar kosong sehingga pemanggilan ulang membuat instance baru
    assert.notStrictEqual(getDetailTexture('weave'), d1);
    assert.notStrictEqual(getPropTexture('linen'), p1);
    assert.notStrictEqual(getSheetPatternTexture('stripes'), s1);
    assert.notStrictEqual(getWaterRippleTexture(), w1);

    disposeDetailTextures();
    disposePropTextures();
    disposeBedSheetTextures();
    disposeWaterTextures();
    disposeContactShadowResources();
  });
});
