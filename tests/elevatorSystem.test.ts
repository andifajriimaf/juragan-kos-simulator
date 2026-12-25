import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { updateElevatorSystem, type ElevatorSystemHost } from '../src/world/elevatorSystem.ts';
import type { ElevatorDoorVisual } from '../src/world/elevatorBuilder.ts';

type MutableElevatorHost = Omit<ElevatorSystemHost, 'elevatorTargetY'> & { elevatorTargetY: number };

function makeHost(cabinY = 0, targetY = 0): {
  host: MutableElevatorHost;
  floor1: ElevatorDoorVisual;
  floor2: ElevatorDoorVisual;
  cabin: THREE.Group;
} {
  const floor1: ElevatorDoorVisual = {
    floor: 1,
    baseY: 0,
    doorL: new THREE.Mesh(),
    doorR: new THREE.Mesh(),
    open: 0,
  };
  const floor2: ElevatorDoorVisual = {
    floor: 2,
    baseY: 3.18,
    doorL: new THREE.Mesh(),
    doorR: new THREE.Mesh(),
    open: 0,
  };
  const cabin = new THREE.Group();
  cabin.position.y = cabinY;
  const elevatorGroup = new THREE.Group();
  elevatorGroup.visible = true;
  elevatorGroup.add(cabin);
  const host: MutableElevatorHost = {
    scene: new THREE.Scene(),
    rooms: [],
    elevatorGroup,
    elevatorCabinGroup: cabin,
    elevatorTargetY: targetY,
    elevatorDoors: [floor1, floor2],
    elevatorDoorHoldTimer: 0,
  };
  return { host, floor1, floor2, cabin };
}

function step(host: ElevatorSystemHost, x: number, y: number, z: number, frames = 40): void {
  const playerPos = new THREE.Vector3(x, y, z);
  for (let i = 0; i < frames; i++) updateElevatorSystem(host, 0.05, playerPos);
}

test('lift lantai 1 terbuka saat Juragan berdiri di depan lift, termasuk di titik keluar lift', () => {
  for (const z of [-2.2, -1.4, -2.8]) {
    const { host, floor1, floor2 } = makeHost();
    step(host, 7.25, 0.1, z);
    assert.ok(floor1.open > 0.8, `pintu lantai 1 harus terbuka di z=${z} (open=${floor1.open})`);
    assert.ok(floor1.doorL.position.x < -0.7, 'daun pintu kiri bergeser terbuka');
    assert.ok(floor1.doorR.position.x > 0.7, 'daun pintu kanan bergeser terbuka');
    assert.ok(floor2.open < 0.05, 'pintu lantai 2 tetap tertutup');
  }
});

test('lift lantai 1 tetap terbuka setelah penghuni menurunkan kabin dengan target sedikit di atas lantai', () => {
  const { host, floor1, cabin } = makeHost(0.32, 0.32);
  step(host, 7.25, 0.1, -2.2);
  assert.ok(Math.abs(cabin.position.y) < 0.01, `kabin snap ke lantai 1 (y=${cabin.position.y})`);
  assert.ok(floor1.open > 0.8, `pintu lantai 1 harus terbuka (open=${floor1.open})`);
});

test('pintu lift lantai 1 tidak terbuka saat Juragan masih jauh dari lobi lift', () => {
  const { host, floor1 } = makeHost();
  step(host, 7.25, 0.1, 1.2);
  assert.ok(floor1.open < 0.05, 'pintu tetap tertutup saat pemain di halaman');
});

test('lift lantai 2 terbuka saat Juragan berdiri di titik keluar lift lantai 2', () => {
  const { host, floor1, floor2, cabin } = makeHost(3.18, 3.18);
  step(host, 7.25, 3.32, -2.15);
  assert.ok(Math.abs(cabin.position.y - 3.18) < 0.01);
  assert.ok(floor2.open > 0.8, `pintu lantai 2 harus terbuka (open=${floor2.open})`);
  assert.ok(floor1.open < 0.05, 'pintu lantai 1 tetap tertutup');
});
