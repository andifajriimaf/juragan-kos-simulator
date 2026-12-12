import * as THREE from 'three';
import type { GameState } from '../types';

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
      const shelterX = -1.75;
      const shelterZ = -2.15;
      const dx = shelterX - cat.position.x;
      const dz = shelterZ - cat.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const step = Math.min(dist, dt * 1.9);
        cat.position.x += (dx / dist) * step;
        cat.position.z += (dz / dist) * step;
        cat.position.y = 0.02 + Math.abs(Math.sin(elapsed * 8.5)) * 0.025;
        cat.rotation.y = Math.atan2(dx, dz);
        cat.rotation.z = Math.sin(elapsed * 8.5) * 0.035;
      } else {
        cat.position.set(shelterX, 0.02, shelterZ);
        let diff = 0.22 - cat.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        cat.rotation.y += diff * Math.min(1, dt * 5);
        cat.rotation.z = 0;
      }
    } else {
      const spotIdx = Math.floor(elapsed / 8.5) % CAT_SPOTS.length;
      const [targetX, targetZ] = CAT_SPOTS[spotIdx];
      const dx = targetX - cat.position.x;
      const dz = targetZ - cat.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.1) {
        const step = Math.min(dist, dt * 1.45);
        cat.position.x += (dx / dist) * step;
        cat.position.z += (dz / dist) * step;
        const hop = Math.abs(Math.sin(elapsed * 9.5));
        cat.position.y = 0.02 + hop * 0.055;
        cat.rotation.z = Math.sin(elapsed * 9.5) * 0.05;
        cat.rotation.x = -hop * 0.06;
        cat.rotation.y = Math.atan2(dx, dz);
      } else {
        cat.position.y = 0.02;
        cat.scale.set(1, 1 + Math.sin(elapsed * 2.4) * 0.018, 1);
        cat.rotation.z = Math.sin(elapsed * 1.1) * 0.025;
        cat.rotation.x = 0;
      }
    }
  }

  const dog = host.petDogGroup;
  if (dog) {
    if (state.weather === 'rain') {
      const shelterX = -0.85;
      const shelterZ = -2.15;
      const dx = shelterX - dog.position.x;
      const dz = shelterZ - dog.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.08) {
        const step = Math.min(dist, dt * 1.95);
        dog.position.x += (dx / dist) * step;
        dog.position.z += (dz / dist) * step;
        dog.position.y = 0.02 + Math.abs(Math.sin(elapsed * 9.0)) * 0.04;
        dog.rotation.y = Math.atan2(dx, dz);
        dog.rotation.z = Math.sin(elapsed * 9.0) * 0.05;
      } else {
        dog.position.set(shelterX, 0.02, shelterZ);
        let diff = -0.18 - dog.rotation.y;
        while (diff > Math.PI) diff -= Math.PI * 2;
        while (diff < -Math.PI) diff += Math.PI * 2;
        dog.rotation.y += diff * Math.min(1, dt * 5);
        dog.rotation.z = 0;
        dog.rotation.x = 0;
      }
    } else {
      const spotIdx = Math.floor((elapsed + 3.5) / 9.0) % DOG_SPOTS.length;
      const [targetX, targetZ] = DOG_SPOTS[spotIdx];
      const dx = targetX - dog.position.x;
      const dz = targetZ - dog.position.z;
      const dist = Math.hypot(dx, dz);
      if (dist > 0.1) {
        const step = Math.min(dist, dt * 1.5);
        dog.position.x += (dx / dist) * step;
        dog.position.z += (dz / dist) * step;
        const hop = Math.abs(Math.sin(elapsed * 10.5));
        dog.position.y = 0.02 + hop * 0.065;
        dog.rotation.z = Math.sin(elapsed * 10.5) * 0.06;
        dog.rotation.x = -hop * 0.06;
        dog.rotation.y = Math.atan2(dx, dz);
      } else {
        dog.position.y = 0.02;
        dog.scale.set(1, 1 + Math.sin(elapsed * 2.8) * 0.02, 1);
        dog.rotation.z = Math.sin(elapsed * 1.4) * 0.03;
        dog.rotation.x = 0;
      }
    }
  }
}
