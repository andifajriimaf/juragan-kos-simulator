import assert from 'node:assert/strict';
import fs from 'node:fs';
import test from 'node:test';
import * as THREE from 'three';
import { CloudSystem } from '../src/world/clouds.ts';
import { WorldAtmosphereFx } from '../src/world/atmosphereFx.ts';

test('CloudSystem.syncAtmosphere adapts cloud tint across golden hour, rain, snow, and night', () => {
  const scene = new THREE.Scene();
  const clouds = new CloudSystem();
  clouds.build(scene);
  const inst = scene.children[0] as THREE.InstancedMesh;
  const mat = inst.material as THREE.MeshStandardMaterial;

  clouds.syncAtmosphere('day', 0.5, false, false);
  const dayLuma = mat.color.r + mat.color.g + mat.color.b;

  clouds.syncAtmosphere('evening', 0.9, false, false);
  assert.ok(mat.color.r > mat.color.b, 'golden hour clouds should be warmer (more red than blue)');
  assert.ok(mat.emissiveIntensity > 0.1, 'golden hour clouds should carry warm rim emissive');

  clouds.syncAtmosphere('day', 0.5, true, false);
  const rainLuma = mat.color.r + mat.color.g + mat.color.b;
  assert.ok(rainLuma < dayLuma, 'rain clouds should be darker gray than sunny day clouds');
  assert.equal(mat.emissiveIntensity, 0, 'rain clouds should have zero emissive');

  clouds.syncAtmosphere('night', 0.5, false, false);
  assert.ok(mat.color.b > mat.color.r, 'night clouds should shift to subdued cool blue');

  clouds.dispose();
});

test('WorldAtmosphereFx toggles rain splashes, post-rain rainbow (30s), fireflies, and autumn leaves cleanly', () => {
  const scene = new THREE.Scene();
  const fx = new WorldAtmosphereFx(scene);

  // Hujan siang: percikan hujan aktif, kunang-kunang & daun gugur mati
  fx.update(0.1, 14, true, false, 0, 0);
  assert.equal(fx.isSplashVisible(), true);
  assert.equal(fx.isFirefliesVisible(), false);
  assert.equal(fx.isLeavesVisible(), false);
  assert.equal(fx.getRainbowOpacity(), 0);

  // Hujan reda di siang/sore cerah → pelangi muncul & memudar setelah 30 detik
  fx.update(0.1, 15.5, false, false, 0, 0);
  assert.equal(fx.isSplashVisible(), false);
  assert.equal(fx.isLeavesVisible(), true);
  fx.update(0.15, 15.5, false, false, 0, 0);
  assert.ok(fx.getRainbowOpacity() > 0, 'post-rain rainbow should appear after rain stops during daylight');

  // Lewati 31 detik → pelangi memudar penuh
  for (let i = 0; i < 310; i++) {
    fx.update(0.1, 15.5, false, false, 0, 0);
  }
  assert.equal(fx.getRainbowOpacity(), 0, 'rainbow should fade out completely after 30s');

  // Malam cerah → kunang-kunang aktif
  fx.update(0.1, 21.0, false, false, 0, 0);
  assert.equal(fx.isFirefliesVisible(), true);
  assert.equal(fx.isLeavesVisible(), false);

  fx.dispose();
  assert.equal(scene.children.length, 0, 'dispose() should remove all atmosphere FX objects from scene');
});

test('vehicle headlight beam & floor2 step lights add zero PointLights and skyDome moon uses guarded pow()', () => {
  const vfSrc = fs.readFileSync('src/world/vehicleFactory.ts', 'utf8');
  assert.ok(vfSrc.includes('attachVehicleHeadlightBeam'));
  assert.ok(!vfSrc.includes('new THREE.PointLight'));

  const f2Src = fs.readFileSync('src/world/floor2Builder.ts', 'utf8');
  assert.ok(f2Src.includes('stepLampEmissiveMat'));
  assert.ok(!f2Src.includes('new THREE.PointLight'));

  const kwSrc = fs.readFileSync('src/world/KosWorld.ts', 'utf8');
  assert.ok(kwSrc.includes('moonDisc') && kwSrc.includes('max(md, 1e-4)'));
});
