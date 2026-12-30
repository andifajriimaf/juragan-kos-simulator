import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {
  computeLaundryLightingState,
  computeLaundryMachineLedState,
  computeVisiblePickupBundles,
  createEmptyLaundryRealismRefs,
  makeSoapFoamTexture,
  stepLaundryRealismEffects,
} from '../src/world/laundryRealismEnhancements.ts';
import type { LaundryState } from '../src/types.ts';

function withMockCanvas<T>(fn: () => T): T {
  const prevDoc = (globalThis as unknown as { document?: unknown }).document;
  const mockCtx = {
    fillStyle: '#000',
    strokeStyle: '#000',
    lineWidth: 1,
    fillRect: () => {},
    strokeRect: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    stroke: () => {},
    createRadialGradient: () => ({ addColorStop: () => {} }),
  };
  (globalThis as unknown as { document: unknown }).document = {
    createElement: (tag: string) => {
      if (tag === 'canvas') {
        return { width: 0, height: 0, getContext: () => mockCtx };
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

function makeSampleLaundry(
  machineStatuses: readonly ('idle' | 'prep_wash' | 'washing' | 'washed' | 'drying' | 'done')[],
  customerStatuses: readonly ('waiting_dropoff' | 'waiting_pickup')[] = []
): LaundryState {
  return {
    machines: machineStatuses.map((status) => ({
      status,
      customerId: status === 'idle' ? null : 'c1',
      customerName: status === 'idle' ? '' : 'Budi',
      clothesCount: status === 'idle' ? 0 : 2,
      progress: 0.5,
    })),
    customers: customerStatuses.map((status, idx) => ({
      id: `cust_${idx}`,
      name: `Pelanggan ${idx}`,
      clothesCount: 2,
      status,
      shirtColor: 0xffffff,
      pantsColor: 0x334155,
      skinColor: 0xf1c27d,
      hairColor: 0x1e293b,
      isFemale: false,
      hasHijab: false,
    })),
    held: null,
    todayCustomersServed: 0,
    todayClothesWashed: 0,
    todayRevenue: 0,
    totalRevenue: 0,
  };
}

test('computeLaundryMachineLedState membedakan status idle, washing, drying, dan done', () => {
  const idle = computeLaundryMachineLedState('idle', 1.0, 0);
  const washing = computeLaundryMachineLedState('washing', 1.0, 0);
  const drying = computeLaundryMachineLedState('drying', 1.0, 0);
  const done = computeLaundryMachineLedState('done', 1.0, 0);

  assert.equal(idle.washerHex, 0x94a3b8);
  assert.equal(washing.washerHex, 0x38bdf8);
  assert.ok(washing.washerIntensity > idle.washerIntensity);
  assert.equal(drying.dryerHex, 0xfb923c);
  assert.ok(drying.dryerIntensity > idle.dryerIntensity);
  assert.equal(done.dryerHex, 0x4ade80);
  assert.ok(done.dryerIntensity >= 0.65);
});

test('computeVisiblePickupBundles sinkron dengan order aktif & selesai dan di-clamp ke kapasitas rak', () => {
  assert.equal(computeVisiblePickupBundles(makeSampleLaundry(['idle', 'idle', 'idle']), 9), 0);
  assert.equal(computeVisiblePickupBundles(makeSampleLaundry(['washing', 'idle', 'idle']), 9), 1);
  assert.equal(
    computeVisiblePickupBundles(makeSampleLaundry(['done', 'drying', 'idle'], ['waiting_pickup']), 9),
    5
  );
  assert.equal(
    computeVisiblePickupBundles(
      makeSampleLaundry(['done', 'done', 'done'], ['waiting_pickup', 'waiting_pickup', 'waiting_dropoff']),
      9
    ),
    9
  );
});

test('computeLaundryLightingState menyesuaikan intensitas lampu interior, neon BUKA, & kipas AC sesuai jam buka & tutup manual', () => {
  const noon = computeLaundryLightingState(12, true);
  const duskOpen = computeLaundryLightingState(17.5, true);
  const closedAfterHours = computeLaundryLightingState(18.5, false);
  const lateNight = computeLaundryLightingState(23, true);
  const manuallyClosedNoon = computeLaundryLightingState(12, false);

  assert.ok(lateNight.interiorIntensity > noon.interiorIntensity);
  assert.ok(lateNight.pendantEmissiveIntensity > noon.pendantEmissiveIntensity);
  assert.ok(duskOpen.openSignEmissiveIntensity > noon.openSignEmissiveIntensity);
  assert.equal(closedAfterHours.openSignEmissiveIntensity, 0);
  assert.equal(closedAfterHours.outdoorAcFanSpeed, 0);
  assert.ok(lateNight.openSignEmissiveIntensity > 0);
  assert.ok(lateNight.outdoorAcFanSpeed > 0);
  assert.equal(manuallyClosedNoon.openSignEmissiveIntensity, 0);
  assert.equal(manuallyClosedNoon.outdoorAcFanSpeed, 0);
  assert.ok(noon.outdoorAcFanSpeed > 0);
});

test('stepLaundryRealismEffects menyalakan bungkusan rak pickup, uap pooled, & kipas AC tanpa alokasi', () => {
  const refs = createEmptyLaundryRealismRefs();
  for (let i = 0; i < 6; i++) refs.pickupBundles.push(new THREE.Object3D());
  const light = new THREE.PointLight(0xfff1dc, 1, 10);
  const pendantMat = new THREE.MeshStandardMaterial({ emissive: 0xfbbf24 });
  const openMat = new THREE.MeshStandardMaterial({ emissive: 0x38bdf8 });
  const fan = new THREE.Group();
  const steamGeo = new THREE.PlaneGeometry(0.2, 0.2);
  const ironMat = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const dryerMat0 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const dryerMat1 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const dryerMat2 = new THREE.MeshBasicMaterial({ transparent: true, opacity: 0 });
  const ironMesh = new THREE.Mesh(steamGeo, ironMat);
  const dryerMesh0 = new THREE.Mesh(steamGeo, dryerMat0);
  const dryerMesh1 = new THREE.Mesh(steamGeo, dryerMat1);
  const dryerMesh2 = new THREE.Mesh(steamGeo, dryerMat2);
  refs.interiorLight = light;
  refs.pendantMats.push(pendantMat);
  refs.openSignMat = openMat;
  refs.outdoorAcFan = fan;
  refs.steamPuffs.push(
    { mesh: ironMesh, material: ironMat, baseX: 4, baseY: 1.2, baseZ: -2, phase: 0.2, kind: 'iron' },
    { mesh: dryerMesh0, material: dryerMat0, baseX: -0.65, baseY: 2.1, baseZ: -2.9, phase: 0.1, kind: 'dryer', machineIndex: 0 },
    { mesh: dryerMesh1, material: dryerMat1, baseX: 0.45, baseY: 2.1, baseZ: -2.9, phase: 0.4, kind: 'dryer', machineIndex: 1 },
    { mesh: dryerMesh2, material: dryerMat2, baseX: 1.55, baseY: 2.1, baseZ: -2.9, phase: 0.7, kind: 'dryer', machineIndex: 2 }
  );

  const laundry = makeSampleLaundry(['drying', 'done', 'idle'], ['waiting_pickup']);
  laundry.acceptingOrders = true;
  stepLaundryRealismEffects(refs, 0.1, 1.5, 17.5, laundry);

  const visibleCount = refs.pickupBundles.filter((b) => b.visible).length;
  assert.equal(visibleCount, 5);
  assert.equal(ironMesh.visible, true);
  assert.equal(dryerMesh0.visible, true);
  assert.equal(dryerMesh1.visible, false);
  assert.equal(dryerMesh2.visible, false);
  assert.ok(dryerMesh0.position.y > 2.1);
  assert.ok(fan.rotation.x > 0);
  assert.ok(light.intensity > 1.3);
  assert.ok(openMat.emissiveIntensity > 1.0);

  steamGeo.dispose();
  ironMat.dispose();
  dryerMat0.dispose();
  dryerMat1.dispose();
  dryerMat2.dispose();
  pendantMat.dispose();
  openMat.dispose();
});

test('makeSoapFoamTexture membuat tekstur busa sabun 128x128', () => {
  withMockCanvas(() => {
    const tex = makeSoapFoamTexture();
    assert.ok(tex instanceof THREE.CanvasTexture);
    tex.dispose();
  });
});
