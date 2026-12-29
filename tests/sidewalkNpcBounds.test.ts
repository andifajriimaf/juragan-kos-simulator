import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import type { GameState } from '../src/types.ts';
import type { AnimatedFbxCharacter } from '../src/world/QuaterniusCharacterLoader.ts';
import { updateOutdoorSeparationState, type OutdoorSeparationHost } from '../src/world/outdoorSeparation.ts';
import { updateProspectiveFlowSystem, type ProspectiveFlowHost } from '../src/world/prospectiveFlowSystem.ts';
import { FRONT_SIDEWALK_LANE } from '../src/world/walkArea.ts';

function fakeRig(x: number, y: number, z: number): AnimatedFbxCharacter {
  const group = new THREE.Group();
  group.position.set(x, y, z);
  const rig = {
    group,
    isSitting: false,
    setWalking: () => {},
    setSitting: () => {},
    update: () => {},
  } as unknown as AnimatedFbxCharacter;
  return rig;
}

test('pemisahan anti-tumpuk tidak mendorong penghuni/pejalan menembus pagar lahan', () => {
  const tenantGroup = new THREE.Group();
  tenantGroup.position.set(-10, 0.13, 6.55);
  const walkerGroup = new THREE.Group();
  walkerGroup.position.set(-10.5, 0.12, 6.55);
  const rooms = [
    {
      tenantRig: { group: tenantGroup, isSitting: false } as unknown as AnimatedFbxCharacter,
      tenantRoam: undefined,
    },
  ] as unknown as OutdoorSeparationHost['rooms'];
  const streetWalkers = [
    { rig: { group: walkerGroup }, pecelPhase: 'walk' },
  ] as unknown as OutdoorSeparationHost['streetWalkers'];
  const host: OutdoorSeparationHost = {
    outdoorRigCount: 0,
    outdoorRigPool: [],
    rooms,
    prospectiveRig: null,
    staffRig: null,
    laundryStaffRig: null,
    pakRtRig: null,
    nightGuestRig: null,
    movingInTenant: null,
    departingProspective: null,
    departingNightGuest: null,
    ojolRig: null,
    departingOjol: null,
    rivalSomadRig: null,
    buDewiRig: null,
    buDewiWalkState: 'away',
    streetWalkers,
  };

  updateOutdoorSeparationState(host);

  for (const group of [tenantGroup, walkerGroup]) {
    assert.ok(
      group.position.z >= FRONT_SIDEWALK_LANE.minZ - 1e-6,
      `terdorong menembus pagar lahan, z=${group.position.z}`
    );
    assert.ok(group.position.z <= FRONT_SIDEWALK_LANE.maxZ + 1e-6, `terdorong ke jalan, z=${group.position.z}`);
  }
});

test('calon penghuni yang menghampiri gerbang dari trotoar tidak memotong pagar lahan', () => {
  const rig = fakeRig(-10, 0.13, 6.92);
  const scene = new THREE.Scene();
  scene.add(rig.group);
  const host: ProspectiveFlowHost = {
    scene,
    rooms: [],
    prospectiveRig: rig,
    nightGuestRig: null,
    prospectivePhase: 'arriving_sidewalk',
    movingInTenant: null,
    departingProspective: null,
    // Arah menghindari pejalan lain ke utara (menuju pagar lahan).
    steerAroundActors: () => ({ dirX: 0.6, dirZ: -0.8 }),
    resolveNpcColliderPushout: () => {},
  };
  const st = { rooms: [] } as unknown as GameState;
  let minZ = rig.group.position.z;
  for (let i = 0; i < 30; i++) {
    updateProspectiveFlowSystem(host, 0.1, st);
    if (rig.group.position.z < minZ) minZ = rig.group.position.z;
  }
  assert.ok(minZ >= FRONT_SIDEWALK_LANE.minZ - 1e-6, `masuk pagar lahan, minZ=${minZ}`);
  assert.ok(rig.group.position.x > -10, 'tetap berjalan menuju gerbang');
});

test('NPC halaman yang berimpit atau berpapasan bergeser ke sisi berbeda', () => {
  for (const gap of [0, 0.4]) {
    const a = fakeRig(0, 0, 3);
    const b = fakeRig(gap, 0, 3);
    const host = {
      outdoorRigCount: 0, outdoorRigPool: [], rooms: [], streetWalkers: [{ rig: b, pecelPhase: "walk" }],
      staffRig: a,
    } as unknown as OutdoorSeparationHost;
    updateOutdoorSeparationState(host);
    assert.ok(a.group.position.distanceTo(b.group.position) >= 0.78);
    assert.ok(a.group.position.z < 3 && b.group.position.z > 3);
  }
});
