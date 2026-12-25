import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import * as THREE from 'three';
import {
  ENV_FRAGMENT_SHADER,
  ProceduralEnvMap,
  supportsPmremHalfFloat,
  syncSceneMetalnessFallback,
} from '../src/world/proceduralEnvMap.ts';
import { RainWetness } from '../src/world/rainWetness.ts';

const ROOT = path.resolve('.');

test('GLSL shader di proceduralEnvMap.ts & skyDomeMat KosWorld.ts menjaga pow() & normalize() dari NaN HalfFloat', () => {
  const kosWorldSrc = fs.readFileSync(path.join(ROOT, 'src/world/KosWorld.ts'), 'utf8');
  const skyStart = kosWorldSrc.indexOf('this.skyDomeMat = new THREE.ShaderMaterial(');
  const skyEnd = kosWorldSrc.indexOf('const skyDome = new THREE.Mesh(', skyStart);
  assert.ok(skyStart > 0 && skyEnd > skyStart, 'skyDomeMat block harus ditemukan');
  const skyDomeShader = kosWorldSrc.slice(skyStart, skyEnd);

  for (const [label, src] of [
    ['ENV_FRAGMENT_SHADER', ENV_FRAGMENT_SHADER],
    ['skyDomeMat', skyDomeShader],
  ] as const) {
    // Pastikan tidak ada pow(0.0, ...) mentah (h, sd, ld, sunDot, clamp(...))
    assert.equal(
      /\bpow\s*\(\s*(?:(?:h|sd|ld|sunDot)\s*,|clamp\s*\()/.test(src),
      false,
      `${label} masih punya pow() tanpa guard > 0`
    );
    assert.ok(src.includes('1e-4'), `${label} harus men-guard basis pow() dengan epsilon 1e-4`);
    assert.ok(src.includes('clamp(col, vec3(0.0), vec3(4.0))'), `${label} harus men-clamp output col ke [0, 4]`);
    assert.equal(/\bnormalize\s*\(\s*v(?:World)?Pos\s*\)/.test(src), false, `${label} tidak boleh normalize(vPos) mentah tanpa length guard`);
  }
});

test('webglcontextrestored di main.ts me-reset & membangun ulang proceduralEnv', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
  const idx = mainSrc.indexOf("addEventListener('webglcontextrestored'");
  assert.ok(idx > 0, 'handler webglcontextrestored harus ada');
  const lost = mainSrc.indexOf("addEventListener('webglcontextlost'");
  assert.ok(lost > 0 && lost < idx);
  const before = mainSrc.slice(lost, idx);
  const after = mainSrc.slice(idx, mainSrc.indexOf('}, { signal:', idx));
  assert.ok(before.includes('this.proceduralEnv.dispose()'), 'lepas resource di konteks lama');
  assert.ok(!after.includes('this.proceduralEnv.dispose()'), 'jangan hapus resource lama di konteks baru');
  assert.ok(after.includes('this.rebuildEnvironmentMap()'));
});

test('syncSceneMetalnessFallback mengamankan material logam saat scene.environment null lalu memulihkannya tanpa menimpa tema baru', () => {
  const scene = new THREE.Scene();
  const chromeMat = new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.85, roughness: 0.2 });
  const sultanRoofMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, metalness: 0.55, roughness: 0.3 });
  const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, metalness: 0.05, roughness: 0.8 });
  const lambertMat = new THREE.MeshLambertMaterial({ color: 0x94a3b8 });
  const geo = new THREE.BoxGeometry(1, 1, 1);
  scene.add(
    new THREE.Mesh(geo, chromeMat),
    new THREE.Mesh(geo, sultanRoofMat),
    new THREE.Mesh(geo, woodMat),
    new THREE.Mesh(geo, lambertMat)
  );

  scene.environment = null;
  syncSceneMetalnessFallback(scene, 0.25);
  assert.equal(chromeMat.metalness, 0.25);
  assert.equal(sultanRoofMat.metalness, 0.25);
  assert.equal(woodMat.metalness, 0.05);

  // Simulasikan tema Sultan mengubah metalness atap sebelum envMap selesai dibangun
  sultanRoofMat.metalness = 0.72;

  // Begitu scene.environment tersedia, chromeMat pulih ke 0.85, sementara nilai tema Sultan (0.72) tidak ditimpa
  const dummyEnv = new THREE.Texture();
  scene.environment = dummyEnv;
  syncSceneMetalnessFallback(scene, 0.25);
  assert.equal(chromeMat.metalness, 0.85);
  assert.equal(sultanRoofMat.metalness, 0.72);
  assert.equal(woodMat.metalness, 0.05);

  dummyEnv.dispose();
  geo.dispose();
  chromeMat.dispose();
  sultanRoofMat.dispose();
  woodMat.dispose();
  lambertMat.dispose();
});

test('RainWetness aman terhadap MeshLambertMaterial (Android graphicsLite) tanpa menghasilkan NaN', () => {
  const rain = new RainWetness();
  const lambertExterior = new THREE.MeshLambertMaterial({ color: 0xd97706 }) as unknown as THREE.MeshStandardMaterial;
  const lambertRoad = new THREE.MeshLambertMaterial({ color: 0x475569 }) as unknown as THREE.MeshStandardMaterial;
  const stdExterior = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8, metalness: 0.04 });

  const surfaces = {
    road: lambertRoad,
    roadTile: null,
    yard: null,
    yardB: null,
    exterior: [lambertExterior, stdExterior],
  };

  rain.update(2.0, true, surfaces);
  assert.equal((lambertExterior as unknown as Record<string, unknown>).roughness, undefined);
  assert.equal((lambertExterior as unknown as Record<string, unknown>).metalness, undefined);
  assert.ok(Number.isFinite(stdExterior.roughness) && stdExterior.roughness < 0.8);
  assert.ok(Number.isFinite(stdExterior.metalness) && stdExterior.metalness > 0.04);

  // Kembali kering & dispose tetap tanpa NaN
  rain.update(20.0, false, surfaces);
  assert.equal((lambertExterior as unknown as Record<string, unknown>).roughness, undefined);
  assert.equal(stdExterior.roughness, 0.8);
  rain.dispose();

  lambertExterior.dispose();
  lambertRoad.dispose();
  stdExterior.dispose();
});

test('basinFloorMat di gardenPondsBuilder.ts ditandai mutable = true agar tidak memutasi matCache', () => {
  const src = fs.readFileSync(path.join(ROOT, 'src/world/gardenPondsBuilder.ts'), 'utf8');
  assert.ok(
    src.includes('const basinFloorMat = host.mat(0xffffff, 0.85, pebbleTex, true);'),
    'basinFloorMat harus dibuat dengan mutable = true'
  );
});

test('supportsPmremHalfFloat & ProceduralEnvMap.rebuild mengembalikan null saat HalfFloat FBO tidak didukung', () => {
  const unsupportedRenderer = {
    capabilities: { isWebGL2: true },
    extensions: { has: () => false },
  } as unknown as THREE.WebGLRenderer;
  const supportedRenderer = {
    capabilities: { isWebGL2: true },
    extensions: { has: (name: string) => name === 'EXT_color_buffer_half_float' },
  } as unknown as THREE.WebGLRenderer;

  assert.equal(supportsPmremHalfFloat(unsupportedRenderer), false);
  assert.equal(supportsPmremHalfFloat(supportedRenderer), true);

  const env = new ProceduralEnvMap();
  assert.equal(env.rebuild(unsupportedRenderer, null), null);
  env.dispose();
});

test('enterGame & returnToMainMenu di main.ts me-refresh environment map agar refleksi sesuai langit aktif di mode Lite', () => {
  const mainSrc = fs.readFileSync(path.join(ROOT, 'src/main.ts'), 'utf8');
  const enterIdx = mainSrc.indexOf('private enterGame(): void');
  assert.ok(enterIdx > 0, 'enterGame harus ditemukan');
  assert.ok(mainSrc.slice(enterIdx, enterIdx + 700).includes('this.rebuildEnvironmentMap()'), 'enterGame harus memanggil rebuildEnvironmentMap()');

  const returnIdx = mainSrc.indexOf('private returnToMainMenu()');
  assert.ok(returnIdx > 0, 'returnToMainMenu harus ditemukan');
  assert.ok(
    mainSrc.slice(returnIdx, returnIdx + 900).includes('this.rebuildEnvironmentMap()'),
    'returnToMainMenu harus memanggil rebuildEnvironmentMap()'
  );
});
