import * as THREE from 'three';
import type { GameState } from '../types';
import type { PetParts } from './petMeshes.ts';

const CAT_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [-1.3, 1.35],
  [0.9, 2.25],
  [2.1, 1.05],
  [-0.5, 2.85],
];

const DOG_SPOTS: ReadonlyArray<readonly [number, number]> = [
  [1.6, 2.4],
  [-0.2, 1.5],
  [2.6, 1.6],
  [0.6, 3.1],
];

export interface FountainAnimHost {
  readonly tamanMewahGroup: THREE.Group;
  readonly fountainDrops: ReadonlyArray<THREE.Mesh>;
  readonly fountainRipples: ReadonlyArray<THREE.Mesh>;
}

export interface PetsAnimHost {
  readonly petCatGroup: THREE.Group | null;
  readonly petDogGroup: THREE.Group | null;
}

export function stepFountainAnimation(
  host: FountainAnimHost,
  elapsed: number,
  playerPos: THREE.Vector3
): void {
  if (
    !host.tamanMewahGroup.visible ||
    host.fountainDrops.length === 0 ||
    Math.hypot(playerPos.x - -4.3, playerPos.z - 1.35) >= 19
  ) {
    return;
  }

  const half = Math.floor(host.fountainDrops.length / 2);
  for (let i = 0; i < host.fountainDrops.length; i++) {
    const drop = host.fountainDrops[i];
    if (i < half) {
      const phase = (elapsed * 1.45 + i / half) % 1;
      const angle = (i / half) * Math.PI * 2 + elapsed * 0.45;
      const radius = 0.06 + phase * 0.56;
      const y = 1.76 - 0.96 * phase * phase + 0.28 * phase;
      drop.position.set(-4.3 + Math.cos(angle) * radius, y, 1.35 + Math.sin(angle) * radius);
      drop.scale.setScalar(0.75 + (1 - phase) * 0.45);
    } else {
      const j = i - half;
      const phase = (elapsed * 1.85 + j / half) % 1;
      const angle = (j / half) * Math.PI * 2 - elapsed * 0.35;
      const radius = 0.64 + phase * 0.42;
      const y = 0.85 - 0.62 * phase * phase + 0.08 * phase;
      drop.position.set(-4.3 + Math.cos(angle) * radius, y, 1.35 + Math.sin(angle) * radius);
      drop.scale.setScalar(0.65 + (1 - phase) * 0.55);
    }
  }

  for (let ri = 0; ri < host.fountainRipples.length; ri++) {
    const rMesh = host.fountainRipples[ri];
    const phase = (elapsed * 0.72 + ri / host.fountainRipples.length) % 1;
    const sc = 0.72 + phase * 0.66;
    rMesh.scale.set(sc, sc, 1);
    (rMesh.material as THREE.MeshBasicMaterial).opacity = (1 - phase) * 0.62;
  }
}

export function stepPetsAnimation(
  host: PetsAnimHost,
  dt: number,
  elapsed: number,
  state: GameState
): void {
  const cat = host.petCatGroup;
  if (cat) {
    if (state.weather === 'rain') {
      stepPetToSpot(cat, -1.75, -2.15, dt, elapsed, 1.9, 0.025, 8.5, 0.22);
    } else {
      stepPetRoam(cat, CAT_SPOTS, dt, elapsed, 1.45, 0.035, 0.32);
    }
  }

  const dog = host.petDogGroup;
  if (dog) {
    if (state.weather === 'rain') {
      stepPetToSpot(dog, -0.85, -2.15, dt, elapsed, 1.95, 0.04, 9.0, -0.18);
    } else {
      stepPetRoam(dog, DOG_SPOTS, dt, elapsed, 1.5, 0.045, 0.36);
    }
  }
}

interface PetRoamState {
  tx: number;
  tz: number;
  wait: number;
}

const LEG_TROT_OFFSETS = [0, Math.PI, Math.PI, 0] as const;

/** Swing articulated pet legs in diagonal trot pairs; settle them when idle. */
function applyPetGait(pet: THREE.Group, phase: number, moving: boolean, dt: number, elapsed: number): void {
  const parts = pet.userData.petParts as PetParts | undefined;
  if (!parts) return;
  if (moving) {
    parts.legs.forEach((leg, i) => {
      leg.rotation.x = Math.sin(phase + LEG_TROT_OFFSETS[i]) * 0.55;
    });
  } else {
    const decay = Math.max(0, 1 - dt * 8);
    for (const leg of parts.legs) leg.rotation.x *= decay;
  }
  if (parts.tail) {
    parts.tail.rotation.y = Math.sin(elapsed * (moving ? 9 : 2.6)) * (moving ? 0.28 : 0.4);
  }
  if (parts.head) {
    parts.head.position.y = parts.headBaseY + (moving ? Math.abs(Math.sin(phase * 2)) * 0.006 : Math.sin(elapsed * 1.7) * 0.003);
  }
}

/**
 * Walk a pet between yard spots with only short pauses. The pet GLBs are static meshes
 * (no leg bones), so the gait is a body trot whose phase advances with distance traveled
 * (one half-cycle per stride), keeping the bob/pitch locked to ground speed instead of
 * skating against it. Target/wait state lives on the group.
 */
function stepPetRoam(
  pet: THREE.Group,
  spots: ReadonlyArray<readonly [number, number]>,
  dt: number,
  elapsed: number,
  speed: number,
  hopAmp: number,
  strideLen: number
): void {
  let roam = pet.userData.petRoam as PetRoamState | undefined;
  if (!roam) {
    roam = { tx: spots[0][0], tz: spots[0][1], wait: 0 };
    pet.userData.petRoam = roam;
  }
  if (roam.wait > 0) {
    roam.wait -= dt;
    applyPetGait(pet, (pet.userData.petPhase as number | undefined) ?? 0, false, dt, elapsed);
    pet.position.y = 0.02;
    pet.scale.set(1, 1 + Math.sin(elapsed * 2.4) * 0.018, 1);
    pet.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
    pet.rotation.x = 0;
    if (roam.wait <= 0) {
      // Pick a different spot than the one we are standing on.
      let next = spots[Math.floor(Math.random() * spots.length)];
      for (let tries = 0; tries < 4 && Math.hypot(next[0] - pet.position.x, next[1] - pet.position.z) < 0.6; tries++) {
        next = spots[Math.floor(Math.random() * spots.length)];
      }
      roam.tx = next[0];
      roam.tz = next[1];
      pet.scale.set(1, 1, 1);
    }
    return;
  }
  const dx = roam.tx - pet.position.x;
  const dz = roam.tz - pet.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.1) {
    const step = Math.min(dist, dt * speed);
    pet.position.x += (dx / dist) * step;
    pet.position.z += (dz / dist) * step;
    pet.userData.petPhase = ((pet.userData.petPhase as number | undefined) ?? 0) + (step / strideLen) * Math.PI;
    const phase = pet.userData.petPhase as number;
    applyPetGait(pet, phase, true, dt, elapsed);
    const hop = Math.abs(Math.sin(phase));
    pet.position.y = 0.02 + hop * hopAmp;
    pet.rotation.z = Math.sin(phase) * 0.02;
    pet.rotation.x = -hop * 0.035;
    const targetYaw = Math.atan2(dx, dz);
    let diff = targetYaw - pet.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pet.rotation.y += diff * Math.min(1, dt * 8);
  } else {
    pet.position.y = 0.02;
    pet.rotation.z = 0;
    pet.rotation.x = 0;
    roam.wait = 0.8 + Math.random() * 1.4;
  }
}

/** Walk a pet straight to a fixed spot (rain shelter) and settle facing `faceYaw`. */
function stepPetToSpot(
  pet: THREE.Group,
  shelterX: number,
  shelterZ: number,
  dt: number,
  elapsed: number,
  speed: number,
  hopAmp: number,
  strideHz: number,
  faceYaw: number
): void {
  const dx = shelterX - pet.position.x;
  const dz = shelterZ - pet.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.08) {
    const step = Math.min(dist, dt * speed);
    pet.position.x += (dx / dist) * step;
    pet.position.z += (dz / dist) * step;
    pet.userData.petPhase = ((pet.userData.petPhase as number | undefined) ?? 0) + (step / 0.34) * Math.PI;
    const phase = pet.userData.petPhase as number;
    applyPetGait(pet, phase, true, dt, elapsed);
    pet.position.y = 0.02 + Math.abs(Math.sin(phase)) * hopAmp;
    pet.rotation.y = Math.atan2(dx, dz);
    pet.rotation.z = Math.sin(phase) * 0.02;
    pet.rotation.x = 0;
  } else {
    applyPetGait(pet, (pet.userData.petPhase as number | undefined) ?? 0, false, dt, elapsed);
    pet.position.set(shelterX, 0.02, shelterZ);
    let diff = faceYaw - pet.rotation.y;
    while (diff > Math.PI) diff -= Math.PI * 2;
    while (diff < -Math.PI) diff += Math.PI * 2;
    pet.rotation.y += diff * Math.min(1, dt * 5);
    pet.rotation.z = 0;
    pet.rotation.x = 0;
  }
}
