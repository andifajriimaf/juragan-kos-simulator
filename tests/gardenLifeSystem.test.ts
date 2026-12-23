import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { stepGardenLifeAnimation, type GardenLifeHost } from '../src/world/gardenLifeSystem.ts';

function fakeMesh(rotation?: { x?: number; y?: number; z?: number }) {
  return {
    visible: true,
    position: new THREE.Vector3(),
    rotation: { x: rotation?.x ?? 0, y: rotation?.y ?? 0, z: rotation?.z ?? 0 },
  };
}

test('daun taman hanya bergoyang saat taman terlihat & pemain dekat', () => {
  // Pose istirahat sama seperti yang dipasang gardenPondsBuilder (leaf.x 0.72, sayap ±0.55).
  const leaf = fakeMesh({ x: 0.72 });
  const wingL = fakeMesh({ z: 0.55 });
  const wingR = fakeMesh({ z: -0.55 });
  const butterfly = {
    group: fakeMesh(),
    wingL,
    wingR,
    centerX: -5.5,
    centerZ: 3.2,
    radius: 0.62,
    speed: 0.85,
    phase: 0.4,
  };
  const host = {
    tamanMewahGroup: { visible: true },
    kolamMewahGroup: { visible: false },
    tamanFerns: [{ mesh: leaf, baseRotX: 0.72, baseRotZ: 0, phase: 0.3, amp: 0.09 }],
    kolamFerns: [],
    tamanButterflies: [butterfly],
  } as unknown as GardenLifeHost;
  const farPos = new THREE.Vector3(60, 0, 60);
  const nearPos = new THREE.Vector3(-4.3, 0, 2.5);

  // Jauh dari taman: tidak dihitung, pose tidak berubah
  stepGardenLifeAnimation(host, 1.25, farPos);
  assert.equal(leaf.rotation.x, 0.72);
  assert.equal(leaf.rotation.z, 0);
  assert.equal(wingL.rotation.z, 0.55);

  // Dekat & terlihat: daun bergoyang dan kupu-kupu mengepak
  stepGardenLifeAnimation(host, 1.25, nearPos);
  assert.notEqual(leaf.rotation.x, 0.72);
  assert.ok(Math.abs(leaf.rotation.x - 0.72) <= 0.09 + 1e-9);
  assert.notEqual(wingL.rotation.z, 0.55);
  assert.equal(wingL.rotation.z, -wingR.rotation.z);
});

test('F6-10: kupu-kupu yang sedang tidak tampil tidak dihitung animasinya', () => {
  const hiddenWingL = fakeMesh({ z: 0.55 });
  const hiddenWingR = fakeMesh({ z: -0.55 });
  const hidden = {
    group: { ...fakeMesh(), visible: false },
    wingL: hiddenWingL,
    wingR: hiddenWingR,
    centerX: -5.5,
    centerZ: 3.2,
    radius: 0.62,
    speed: 0.85,
    phase: 0.4,
  };
  const visibleWingL = fakeMesh({ z: 0.55 });
  const visibleWingR = fakeMesh({ z: -0.55 });
  const visible = {
    group: fakeMesh(),
    wingL: visibleWingL,
    wingR: visibleWingR,
    centerX: -5.5,
    centerZ: 3.2,
    radius: 0.62,
    speed: 0.85,
    phase: 0.4,
  };
  const host = {
    tamanMewahGroup: { visible: true },
    kolamMewahGroup: { visible: false },
    tamanFerns: [],
    kolamFerns: [],
    tamanButterflies: [hidden, visible],
  } as unknown as GardenLifeHost;
  const nearPos = new THREE.Vector3(-4.3, 0, 2.5);

  stepGardenLifeAnimation(host, 1.25, nearPos);

  // Kupu-kupu tersembunyi (di luar skala liveliness) dibiarkan pada pose istirahat.
  assert.equal(hiddenWingL.rotation.z, 0.55);
  assert.equal(hiddenWingR.rotation.z, -0.55);
  assert.equal(hidden.group.position.x, 0);
  assert.equal(hidden.group.position.y, 0);
  assert.equal(hidden.group.position.z, 0);
  // Sedangkan yang tampil tetap mengepak seperti biasa.
  assert.notEqual(visibleWingL.rotation.z, 0.55);
  assert.equal(visibleWingL.rotation.z, -visibleWingR.rotation.z);
});
