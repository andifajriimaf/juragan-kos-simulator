import * as THREE from 'three';
import type { GameState } from '../types';
import type { AABB } from './KosWorld.ts';
import { resolveNpcColliderPushout, type ActorPosition } from './actorCollision.ts';
import type { PetPose } from './petAnimation.ts';
import type { PetParts } from './petMeshes.ts';
import { scrollWaterTextures } from './waterTextures.ts';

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

const LEG_TROT_OFFSETS = [0, Math.PI, Math.PI, 0] as const;
const PET_MIN_SEP = 0.72;
const PET_AVOID_RADIUS = 1.05;
const PET_ACTOR_MIN_SEP = 0.64;

interface PetRoamState {
  tx: number;
  tz: number;
  wait: number;
}

export interface FountainAnimHost {
  readonly tamanMewahGroup: THREE.Group;
  readonly fountainDrops: ReadonlyArray<THREE.Mesh>;
  readonly fountainRipples: ReadonlyArray<THREE.Mesh>;
}

export interface PetsAnimHost {
  readonly petCatGroup: THREE.Group | null;
  readonly petDogGroup: THREE.Group | null;
  readonly actorPositions?: readonly ActorPosition[];
  readonly colliders?: AABB[];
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

  // The three small koi share one orbit and the fountain's visibility/distance gate.
  const school = host.tamanMewahGroup.getObjectByName('garden-koi-orbit');
  if (school) school.rotation.y = -elapsed * 0.36;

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
    if (rMesh.material instanceof THREE.MeshBasicMaterial) {
      rMesh.material.opacity = (1 - phase) * 0.62;
    }
  }
  scrollWaterTextures(elapsed);
}

function stepPetClip(
  pet: THREE.Group, pose: PetPose, dt: number, state: GameState, cyclesPerSecond?: number
): boolean {
  const animation = (pet.userData.petParts as PetParts | undefined)?.animation;
  if (!animation) return false;
  // Clear fallback offsets so the authored motion is applied only once.
  pet.position.y = petGroundY(pet.position.x, pet.position.z, state);
  pet.rotation.x = pet.rotation.z = 0;
  pet.scale.setScalar(1);
  animation.step(pose, dt, cyclesPerSecond);
  return true;
}

function applyPetGait(
  pet: THREE.Group,
  phase: number,
  moving: boolean,
  dt: number,
  elapsed: number
): void {
  const parts = pet.userData.petParts as PetParts | undefined;
  if (!parts) return;

  if (moving) {
    for (let i = 0; i < parts.legs.length; i++) {
      parts.legs[i].rotation.x = Math.sin(phase + LEG_TROT_OFFSETS[i]) * 0.52;
    }
  } else {
    const decay = Math.max(0, 1 - dt * 8);
    for (let i = 0; i < parts.legs.length; i++) {
      parts.legs[i].rotation.x *= decay;
    }
  }

  if (parts.tail) {
    parts.tail.rotation.y = Math.sin(elapsed * (moving ? 8.5 : 2.6)) * (moving ? 0.26 : 0.38);
  }
  if (parts.head) {
    parts.head.position.y =
      parts.headBaseY +
      (moving ? Math.abs(Math.sin(phase * 2)) * 0.005 : Math.sin(elapsed * 1.7) * 0.003);
  }
}

function turnTowardsYaw(pet: THREE.Group, targetYaw: number, dt: number, turnRate: number): void {
  let diff = targetYaw - pet.rotation.y;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  pet.rotation.y += diff * Math.min(1, dt * turnRate);
}

function advancePetWithAvoidance(
  pet: THREE.Group,
  otherPet: THREE.Group | null,
  goalDx: number,
  goalDz: number,
  dist: number,
  step: number,
  dt: number,
  turnRate: number
): void {
  let dirX = goalDx / dist;
  let dirZ = goalDz / dist;

  if (otherPet && otherPet.visible) {
    const ox = otherPet.position.x - pet.position.x;
    const oz = otherPet.position.z - pet.position.z;
    const oDist = Math.hypot(ox, oz);
    if (oDist > 0.001 && oDist < PET_AVOID_RADIUS) {
      const forwardDot = (ox * dirX + oz * dirZ) / oDist;
      if (forwardDot > 0.15) {
        const cross = dirX * oz - dirZ * ox;
        const sideSign = cross >= 0 ? -1 : 1;
        const avoidWeight = (1 - oDist / PET_AVOID_RADIUS) * 1.2;
        dirX += -dirZ * sideSign * avoidWeight;
        dirZ += dirX * sideSign * avoidWeight;
        const len = Math.hypot(dirX, dirZ);
        if (len > 0.001) {
          dirX /= len;
          dirZ /= len;
        }
      }
    }
  }

  pet.position.x += dirX * step;
  pet.position.z += dirZ * step;
  turnTowardsYaw(pet, Math.atan2(dirX, dirZ), dt, turnRate);
}

function petGroundY(x: number, z: number, state: GameState): number {
  const onBlockBVeranda = Boolean(state.upgrades.lahan_baru) && x > 7.8 && z < -1.1;
  const onLiftLobbyF1 =
    Boolean(state.upgrades.lift && state.upgrades.lahan_baru && state.upgrades.lantai_2) &&
    x >= 5.75 &&
    x <= 8.75 &&
    z >= -4.2 &&
    z <= -0.8;
  const floorY = onBlockBVeranda ? 0.21 : onLiftLobbyF1 ? 0.1 : z < -1.1 ? 0.14 : 0.0;
  return floorY + 0.02;
}

function stepPetRoam(
  pet: THREE.Group,
  otherPet: THREE.Group | null,
  spots: ReadonlyArray<readonly [number, number]>,
  dt: number,
  elapsed: number,
  speed: number,
  hopAmp: number,
  strideLen: number,
  state: GameState
): void {
  let roam = pet.userData.petRoam as PetRoamState | undefined;
  if (!roam) {
    roam = { tx: spots[0][0], tz: spots[0][1], wait: 0 };
    pet.userData.petRoam = roam;
  }

  if (roam.wait > 0) {
    roam.wait -= dt;
    if (!stepPetClip(pet, 'Idle', dt, state)) {
      applyPetGait(pet, (pet.userData.petPhase as number | undefined) ?? 0, false, dt, elapsed);
      pet.position.y = petGroundY(pet.position.x, pet.position.z, state);
      pet.scale.set(1, 1 + Math.sin(elapsed * 2.4) * 0.014, 1);
      pet.rotation.z = 0;
      pet.rotation.x = 0;
    }
    if (roam.wait <= 0) {
      let next = spots[Math.floor(Math.random() * spots.length)];
      for (let tries = 0; tries < 6; tries++) {
        const tooCloseToSelf = Math.hypot(next[0] - pet.position.x, next[1] - pet.position.z) < 0.6;
        const tooCloseToOther =
          Boolean(otherPet && otherPet.visible) &&
          Math.hypot(next[0] - otherPet!.position.x, next[1] - otherPet!.position.z) < 0.95;
        if (!tooCloseToSelf && !tooCloseToOther) break;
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
    advancePetWithAvoidance(pet, otherPet, dx, dz, dist, step, dt, 7.5);
    if (stepPetClip(pet, 'Walk', dt, state, speed / (2 * strideLen))) return;
    const phase = ((pet.userData.petPhase as number | undefined) ?? 0) + (step / strideLen) * Math.PI;
    pet.userData.petPhase = phase;
    applyPetGait(pet, phase, true, dt, elapsed);
    const hop = Math.abs(Math.sin(phase));
    pet.position.y = petGroundY(pet.position.x, pet.position.z, state) + hop * hopAmp;
    pet.rotation.z = Math.sin(phase) * 0.015;
    pet.rotation.x = -hop * 0.018;
  } else {
    pet.position.y = petGroundY(pet.position.x, pet.position.z, state);
    pet.rotation.z = 0;
    pet.rotation.x = 0;
    roam.wait = 1.0 + Math.random() * 1.6;
  }
}

function stepPetToSpot(
  pet: THREE.Group,
  otherPet: THREE.Group | null,
  shelterX: number,
  shelterZ: number,
  dt: number,
  elapsed: number,
  speed: number,
  hopAmp: number,
  faceYaw: number,
  state: GameState
): void {
  const dx = shelterX - pet.position.x;
  const dz = shelterZ - pet.position.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 0.08) {
    const step = Math.min(dist, dt * speed);
    advancePetWithAvoidance(pet, otherPet, dx, dz, dist, step, dt, 8.5);
    if (stepPetClip(pet, 'Walk', dt, state, speed / (2 * 0.34))) return;
    const phase = ((pet.userData.petPhase as number | undefined) ?? 0) + (step / 0.34) * Math.PI;
    pet.userData.petPhase = phase;
    applyPetGait(pet, phase, true, dt, elapsed);
    pet.position.y = petGroundY(pet.position.x, pet.position.z, state) + Math.abs(Math.sin(phase)) * hopAmp;
    pet.rotation.z = Math.sin(phase) * 0.015;
    pet.rotation.x = 0;
  } else {
    pet.position.set(shelterX, petGroundY(shelterX, shelterZ, state), shelterZ);
    turnTowardsYaw(pet, faceYaw, dt, 5);
    const night = state.timeOfDay >= 21 || state.timeOfDay < 5;
    if (stepPetClip(pet, night ? 'Sleep' : 'Sit', dt, state)) return;
    applyPetGait(pet, (pet.userData.petPhase as number | undefined) ?? 0, false, dt, elapsed);
    pet.rotation.z = 0;
    pet.rotation.x = 0;
  }
}

function separatePets(cat: THREE.Group, dog: THREE.Group): void {
  if (!cat.visible || !dog.visible) return;
  let dx = dog.position.x - cat.position.x;
  let dz = dog.position.z - cat.position.z;
  let dist = Math.hypot(dx, dz);
  if (dist >= PET_MIN_SEP) return;
  if (dist < 0.001) {
    dx = 1;
    dz = 0;
    dist = 1;
  }
  const halfPush = (PET_MIN_SEP - dist) * 0.5;
  const nx = (dx / dist) * halfPush;
  const nz = (dz / dist) * halfPush;
  cat.position.x -= nx;
  cat.position.z -= nz;
  dog.position.x += nx;
  dog.position.z += nz;
}

function pushPetOutOfActorsAndProps(
  pet: THREE.Group,
  otherPet: THREE.Group | null,
  host: PetsAnimHost,
  state: GameState
): void {
  if (!pet.visible) return;
  const actors = host.actorPositions;
  if (actors) {
    for (let i = 0; i < actors.length; i++) {
      const a = actors[i];
      if (a.obj === pet || a.obj === otherPet) continue;
      if (Math.abs(a.y - pet.position.y) > 1.2) continue;
      const dx = pet.position.x - a.x;
      const dz = pet.position.z - a.z;
      const dist = Math.hypot(dx, dz);
      if (dist < PET_ACTOR_MIN_SEP) {
        if (dist > 0.001) {
          const push = PET_ACTOR_MIN_SEP - dist;
          pet.position.x += (dx / dist) * push;
          pet.position.z += (dz / dist) * push;
        } else {
          pet.position.z += PET_ACTOR_MIN_SEP;
        }
      }
    }
  }
  if (host.colliders) {
    resolveNpcColliderPushout(pet.position, host.colliders, state);
  }
}

function stepPetHappyReaction(
  pet: THREE.Group,
  isDog: boolean,
  dt: number,
  elapsed: number,
  state: GameState
): boolean {
  const timer = (pet.userData.petHappyTimer as number | undefined) ?? 0;
  if (timer <= 0) return false;
  const nextTimer = Math.max(0, timer - dt);
  pet.userData.petHappyTimer = nextTimer;
  const dur = (pet.userData.petHappyDur as number | undefined) ?? 1.6;
  const t = 1 - nextTimer / Math.max(0.2, dur);

  const tx = pet.userData.petHappyTargetX as number | undefined;
  const tz = pet.userData.petHappyTargetZ as number | undefined;
  if (typeof tx === 'number' && typeof tz === 'number') {
    const dx = tx - pet.position.x;
    const dz = tz - pet.position.z;
    if (dx * dx + dz * dz > 0.01) {
      turnTowardsYaw(pet, Math.atan2(dx, dz), dt, 9.5);
    }
  }

  if (stepPetClip(pet, 'Play', dt, state, 1 / Math.max(0.2, dur))) return true;
  const baseY = petGroundY(pet.position.x, pet.position.z, state);
  if (nextTimer <= 0) {
    pet.position.y = baseY;
    pet.rotation.z = 0;
    pet.rotation.x = 0;
    pet.scale.set(1, 1, 1);
    return true;
  }

  const hopFreq = isDog ? 3.5 : 2.5;
  const hopAmp = isDog ? 0.16 : 0.11;
  const hop = Math.abs(Math.sin(t * Math.PI * hopFreq));
  const wagFreq = isDog ? 18 : 13;
  const wagAmp = isDog ? 0.14 : 0.1;
  pet.position.y = baseY + hop * hopAmp;
  pet.rotation.z = Math.sin(elapsed * wagFreq) * wagAmp;
  pet.rotation.x = -hop * (isDog ? 0.09 : 0.06);
  pet.scale.set(1 + 0.05 * hop, 1 + 0.07 * hop, 1 - 0.04 * hop);
  applyPetGait(pet, elapsed * (isDog ? 11 : 8), false, dt, elapsed * 1.8);
  return true;
}

export function stepPetsAnimation(
  host: PetsAnimHost,
  dt: number,
  elapsed: number,
  state: GameState
): void {
  const cat = host.petCatGroup;
  const dog = host.petDogGroup;

  if (cat && !stepPetHappyReaction(cat, false, dt, elapsed, state)) {
    if (state.weather === 'rain') {
      stepPetToSpot(cat, dog, -1.75, -2.15, dt, elapsed, 1.85, 0.016, 0.22, state);
    } else {
      stepPetRoam(cat, dog, CAT_SPOTS, dt, elapsed, 1.35, 0.018, 0.34, state);
    }
  }

  if (dog && !stepPetHappyReaction(dog, true, dt, elapsed, state)) {
    if (state.weather === 'rain') {
      stepPetToSpot(dog, cat, -0.85, -2.15, dt, elapsed, 1.9, 0.022, -0.18, state);
    } else {
      stepPetRoam(dog, cat, DOG_SPOTS, dt, elapsed, 1.4, 0.022, 0.38, state);
    }
  }

  if (cat && dog) {
    separatePets(cat, dog);
  }
  if (cat) {
    pushPetOutOfActorsAndProps(cat, dog, host, state);
  }
  if (dog) {
    pushPetOutOfActorsAndProps(dog, cat, host, state);
  }
  if (cat && dog) {
    separatePets(cat, dog);
  }
  if (cat) {
    const minY = petGroundY(cat.position.x, cat.position.z, state);
    if (cat.position.y < minY) cat.position.y = minY;
  }
  if (dog) {
    const minY = petGroundY(dog.position.x, dog.position.z, state);
    if (dog.position.y < minY) dog.position.y = minY;
  }
}
