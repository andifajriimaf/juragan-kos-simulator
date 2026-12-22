import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  ACROSS_LAMP_XS,
  ACROSS_LAMP_Z,
  buildStreetLamps,
  KOS_SIDE_LAMP_XS,
  KOS_SIDE_LAMP_Z,
  STREET_LAMP_BULB_COLOR,
  type StreetLampCollider,
} from '../src/world/streetLamps.ts';

interface LampHost {
  scene: THREE.Scene;
  colliders: StreetLampCollider[];
  poleMat: THREE.MeshStandardMaterial;
  bulbMat: THREE.MeshStandardMaterial;
  lights: THREE.PointLight[];
  halos: null;
  isMobileGpu: boolean;
}

function makeHost(isMobileGpu: boolean): LampHost {
  return {
    scene: new THREE.Scene(),
    colliders: [],
    poleMat: new THREE.MeshStandardMaterial(),
    bulbMat: new THREE.MeshStandardMaterial({ color: STREET_LAMP_BULB_COLOR, emissiveIntensity: 0 }),
    lights: [],
    halos: null,
    isMobileGpu,
  };
}

function globesOf(host: LampHost): THREE.Mesh[] {
  const globes: THREE.Mesh[] = [];
  host.scene.traverse((obj) => {
    if (obj instanceof THREE.Mesh && obj.material === host.bulbMat) globes.push(obj);
  });
  return globes;
}

test('setiap tiang jalan (sisi kos & seberang) punya lengan dan bola lampu', () => {
  const host = makeHost(false);
  buildStreetLamps(host);

  const totalPoles = KOS_SIDE_LAMP_XS.length + ACROSS_LAMP_XS.length;
  assert.equal(host.colliders.length, totalPoles, 'tiap tiang dapat collider di kakinya');

  const globes = globesOf(host);
  assert.equal(globes.length, totalPoles, 'tiap tiang punya satu bola lampu');

  // Semua bola lampu berbagi satu material yang ikut nyala/mati bersama lampu teras.
  assert.equal(globes[0].material, host.bulbMat);
  assert.equal(host.bulbMat.emissiveIntensity, 0, 'siang hari globe mati, dinyalakan weatherSky');

  // Sisi kos: lengan menghadap jalan (+Z). Seberang: lengan menghadap balik ke jalan (-Z).
  let kosSide = 0;
  let acrossSide = 0;
  for (const globe of globes) {
    if (globe.position.z > KOS_SIDE_LAMP_Z) kosSide++;
    if (globe.position.z < ACROSS_LAMP_Z) acrossSide++;
  }
  assert.equal(kosSide, KOS_SIDE_LAMP_XS.length);
  assert.equal(acrossSide, ACROSS_LAMP_XS.length);
});

test('seberang jalan dapat sumber cahaya tambahan, HP lebih hemat', () => {
  const desktop = makeHost(false);
  buildStreetLamps(desktop);
  assert.equal(desktop.lights.length, 2);
  for (const pl of desktop.lights) {
    assert.equal(pl.intensity, 0, 'siang mati, weatherSky yang menyalakan');
    assert.ok(pl.position.z > 14, 'cahaya berada di atas jalan seberang');
  }

  const mobile = makeHost(true);
  buildStreetLamps(mobile);
  assert.equal(mobile.lights.length, 1, 'HP hanya satu titik cahaya tambahan');
});
