import { assignedLaundryMachine, riniCarryingClean } from '../game/economy/laundryOperations.ts';
import { stepCustomer, type Exchange } from './laundryHandover.ts';
import { stepDoors, stepHint } from './laundryMotion.ts';
import * as THREE from 'three';
import type { GameState } from '../types';
import { disposeObject3D } from './disposeObject.ts';
import { scrollWaterTextures } from './waterTextures.ts';
import {
  computeLaundryMachineLedState,
  stepLaundryRealismEffects,
  type LaundryRealismRefs,
} from './laundryRealismEnhancements.ts';

export interface LaundryMachineVisualRef {
  readonly group: THREE.Object3D;
  readonly baseX: number;
  readonly drumSpinGroup: THREE.Object3D;
  readonly dryerSpinGroup: THREE.Object3D;
  readonly dryerClothesPile?: THREE.Object3D;
  readonly clothesPile?: THREE.Object3D;
  readonly waterDisc: THREE.Object3D;
  readonly dryerGlowDisc: THREE.Object3D;
  readonly ledMat?: THREE.MeshStandardMaterial;
  readonly dryerLedMat?: THREE.MeshStandardMaterial;
  readonly badge: THREE.Object3D;
}

export interface WalkableRigRef {
  setHoldingPhone?(holding: boolean): void;
  setWalking(walking: boolean): void;
  update(dt: number): void;
}

export interface LaundryCustomerVisualRef {
  readonly exchange?: Exchange;
  readonly root: THREE.Object3D;
  readonly badge: THREE.Object3D;
  readonly rig?: WalkableRigRef | null;
  readonly targetX: number;
  readonly targetZ: number;
  readonly waypoints: ReadonlyArray<readonly [number, number]>;
  wpIdx: number;
}

export interface DepartingLaundryCustomerRef {
  readonly parcel?: THREE.Group;
  receiveTime?: number;
  readonly root: THREE.Object3D;
  readonly rig?: WalkableRigRef | null;
  readonly waypoints: ReadonlyArray<readonly [number, number]>;
  wpIdx: number;
}

export interface WarungCustomerVisualRef {
  readonly root: THREE.Object3D;
  readonly badge: THREE.Object3D;
  readonly rig?: WalkableRigRef | null;
  readonly targetX: number;
  readonly targetZ: number;
}

export interface DepartingWarungCustomerRef {
  readonly root: THREE.Object3D;
  readonly rig?: WalkableRigRef | null;
  readonly exitX: number;
  readonly exitZ: number;
}

export interface KoiJumpAnimationRef {
  readonly interval: number;
  readonly phase: number;
  readonly duration: number;
  readonly height: number;
  readonly splashGroup: THREE.Group;
  readonly splashRing: THREE.Mesh;
  readonly splashDrops: readonly THREE.Mesh[];
}

export interface KoiFishRef {
  readonly mesh: THREE.Object3D;
  readonly radius: number;
  readonly speed: number;
  readonly phase: number;
  /** Pivot sirip ekor opsional agar koi mengibaskan ekor saat berenang. */
  readonly tailPivot?: THREE.Object3D;
  readonly jump?: KoiJumpAnimationRef;
}

export interface KoiDropRef {
  readonly mesh: THREE.Object3D;
  readonly tier: number;
  readonly angle: number;
  readonly phase: number;
}

export interface SideBusinessAnimHost {
  readonly laundryMachines: readonly LaundryMachineVisualRef[];
  readonly laundryRealismRefs?: LaundryRealismRefs;
  readonly laundryCustomerVisuals: ReadonlyMap<string, LaundryCustomerVisualRef>;
  readonly departingLaundryCustomers: DepartingLaundryCustomerRef[];
  readonly warungCustomerVisuals: ReadonlyMap<string, WarungCustomerVisualRef>;
  readonly departingWarungCustomers: DepartingWarungCustomerRef[];
  customerNearLaundryDoor: boolean;
}

export interface KoiPondAnimHost {
  readonly kolamMewahGroup: THREE.Object3D;
  readonly kolamMewahKoi: readonly KoiFishRef[];
  readonly kolamMewahRipples: readonly THREE.Mesh[];
  readonly kolamMewahDrops: readonly KoiDropRef[];
}

const ledScratch = computeLaundryMachineLedState('idle', 0, 0);
const LAUNDRY_DOOR_X = -1.65;
const LAUNDRY_DOOR_Z = 3.65;
const LAUNDRY_DOOR_SENSOR_RADIUS = 1.35;
const KOI_POND_CENTER_X = 7.45;
const KOI_POND_CENTER_Z = 1.65;
const KOI_POND_CULL_RADIUS = 20;
const KOI_SPLASH_DURATION = 0.82;
const KOI_WATER_SURFACE_Y = 0.255;

function removeAndDisposeNode(root: THREE.Object3D): void {
  root.parent?.remove(root);
  disposeObject3D(root);
}

export function stepLaundryAnimation(
  host: SideBusinessAnimHost,
  dt: number,
  elapsed: number,
  state: GameState,
  inside = false,
  nearby = true,
): void {
  if (state.sideBusiness !== 'laundry' || !state.laundry) return;

  const machines = state.laundry.machines;
  const assigned = assignedLaundryMachine(state.laundry);
  stepHint(host.laundryMachines, state.laundry, Boolean(state.upgrades?.laundry_mewah), inside, elapsed);
  for (let i = 0; i < machines.length; i++) {
    const machine = machines[i];
    const visual = host.laundryMachines[i];
    if (!visual) continue;

    // A reservation follows Rini until she reaches the actual machine.
    const reserved = assigned === i && machine.status === 'prep_wash';
    const collected = assigned === i && machine.status === 'done' && riniCarryingClean(state.laundry);
    if (machine.status === 'done' && visual.dryerClothesPile) visual.dryerClothesPile.visible = !collected;
    stepDoors(visual.group, reserved || collected ? 'idle' : machine.status, dt, nearby);
    if (machine.status === 'prep_wash' && visual.clothesPile) visual.clothesPile.visible = !reserved;
    const isWashing = machine.status === 'washing';
    const isDrying = machine.status === 'drying';
    visual.waterDisc.visible = isWashing;
    visual.dryerGlowDisc.visible = isDrying;

    if (nearby && isWashing) {
      visual.drumSpinGroup.rotation.z += dt * 8.5;
      visual.waterDisc.rotation.z -= dt * 4.2;
      visual.group.position.x = visual.baseX + Math.sin(elapsed * 42 + i * 2) * 0.0045;
    } else if (nearby && isDrying) {
      visual.dryerSpinGroup.rotation.z -= dt * 6.2;
      visual.group.position.x = visual.baseX + Math.sin(elapsed * 32 + i * 2) * 0.003;
    } else {
      visual.group.position.x = visual.baseX;
    }

    if (nearby && visual.ledMat && visual.dryerLedMat) {
      const led = computeLaundryMachineLedState(machine.status, elapsed, i, ledScratch);
      visual.ledMat.color.setHex(led.washerHex);
      visual.ledMat.emissive.setHex(led.washerEmissiveHex);
      visual.ledMat.emissiveIntensity = led.washerIntensity;
      visual.dryerLedMat.color.setHex(led.dryerHex);
      visual.dryerLedMat.emissive.setHex(led.dryerEmissiveHex);
      visual.dryerLedMat.emissiveIntensity = led.dryerIntensity;
    }

    visual.badge.position.y =
      2.16 + (machine.status === 'done' ? Math.sin(elapsed * 5.5 + i) * 0.08 : 0);
  }

  if (host.laundryRealismRefs) {
    stepLaundryRealismEffects(host.laundryRealismRefs, dt, elapsed, state.timeOfDay, state.laundry);
  }

  let nearDoor = false;

  for (const vis of host.laundryCustomerVisuals.values()) {
    const wp = vis.wpIdx < vis.waypoints.length ? vis.waypoints[vis.wpIdx] : null;
    const goalX = wp ? wp[0] : vis.targetX;
    const goalZ = wp ? wp[1] : vis.targetZ;
    const dx = goalX - vis.root.position.x;
    const dz = goalZ - vis.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.08) {
      const step = Math.min(dist, dt * 1.7);
      vis.root.position.x += (dx / dist) * step;
      vis.root.position.z += (dz / dist) * step;
      vis.root.rotation.y = Math.atan2(dx, dz);
      vis.rig?.setWalking(true);
    } else if (wp && vis.wpIdx < vis.waypoints.length - 1) {
      vis.root.position.x = goalX;
      vis.root.position.z = goalZ;
      vis.wpIdx += 1;
      vis.rig?.setWalking(true);
    } else {
      vis.root.position.x = vis.targetX;
      vis.root.position.z = vis.targetZ;
      vis.root.rotation.y = Math.PI;
      vis.rig?.setWalking(false);
    }

    if (
      Math.hypot(vis.root.position.x - LAUNDRY_DOOR_X, vis.root.position.z - LAUNDRY_DOOR_Z) <
      LAUNDRY_DOOR_SENSOR_RADIUS
    ) {
      nearDoor = true;
    }

    if (vis.exchange) stepCustomer(vis.exchange, vis.rig, dist > 0.08, nearby, dt, elapsed);
    if (nearby) vis.rig?.update(dt);
    vis.badge.position.y = 2.15 + Math.sin(elapsed * 3.5) * 0.06;
  }

  for (let i = host.departingLaundryCustomers.length - 1; i >= 0; i--) {
    const dep = host.departingLaundryCustomers[i];
    if (dep.parcel && dep.receiveTime && dep.receiveTime > 0) {
      dep.receiveTime = Math.max(0, dep.receiveTime - dt);
      const t = dep.receiveTime / 0.62;
      dep.parcel.position.set(0, 0.86 + t * 0.2, 0.34 + t * 0.32);
      dep.rig?.update(dt);
      continue;
    }
    const wp = dep.waypoints[dep.wpIdx];
    if (!wp) {
      removeAndDisposeNode(dep.root);
      host.departingLaundryCustomers.splice(i, 1);
      continue;
    }

    const dx = wp[0] - dep.root.position.x;
    const dz = wp[1] - dep.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.14) {
      const step = Math.min(dist, dt * 1.8);
      let dirX = dx / dist;
      let dirZ = dz / dist;
      // Minggir sedikit ke samping jika papasan dengan pelanggan yang antre/masuk di dekat kasir (anti adu kepala).
      for (const other of host.laundryCustomerVisuals.values()) {
        const odx = other.root.position.x - dep.root.position.x;
        const odz = other.root.position.z - dep.root.position.z;
        const odist = Math.hypot(odx, odz);
        if (odist > 0.001 && odist < 0.78) {
          const forwardDot = (odx * dirX + odz * dirZ) / odist;
          if (forwardDot > 0.15) {
            const perpX = -dirZ;
            const perpZ = dirX;
            const sideSign = odx * perpX + odz * perpZ >= 0 ? -1 : 1;
            dirX += perpX * sideSign * 0.65;
            dirZ += perpZ * sideSign * 0.65;
            const norm = Math.hypot(dirX, dirZ) || 1;
            dirX /= norm;
            dirZ /= norm;
          }
        }
      }
      dep.root.position.x += dirX * step;
      dep.root.position.z += dirZ * step;
      dep.root.rotation.y = Math.atan2(dirX, dirZ);
      dep.rig?.setWalking(true);
      dep.rig?.update(dt);
    } else if (dep.wpIdx < dep.waypoints.length - 1) {
      dep.wpIdx += 1;
      dep.rig?.setWalking(true);
      dep.rig?.update(dt);
    } else {
      removeAndDisposeNode(dep.root);
      host.departingLaundryCustomers.splice(i, 1);
      continue;
    }

    if (
      Math.hypot(dep.root.position.x - LAUNDRY_DOOR_X, dep.root.position.z - LAUNDRY_DOOR_Z) <
      LAUNDRY_DOOR_SENSOR_RADIUS
    ) {
      nearDoor = true;
    }
  }

  host.customerNearLaundryDoor = nearDoor;
}

export function stepWarungAnimation(
  host: SideBusinessAnimHost,
  dt: number,
  elapsed: number,
  state: GameState
): void {
  // Warung seberang dikelola Bu Dewi — visual pelanggan warung pemain kini selalu kosong.
  if (host.warungCustomerVisuals.size === 0 && host.departingWarungCustomers.length === 0) return;

  for (const vis of host.warungCustomerVisuals.values()) {
    const dx = vis.targetX - vis.root.position.x;
    const dz = vis.targetZ - vis.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.06) {
      const step = Math.min(dist, dt * 1.55);
      vis.root.position.x += (dx / dist) * step;
      vis.root.position.z += (dz / dist) * step;
      vis.root.rotation.y = Math.atan2(dx, dz);
      vis.rig?.setWalking(true);
    } else {
      vis.root.rotation.y = Math.PI;
      vis.rig?.setWalking(false);
    }

    vis.rig?.update(dt);
    vis.badge.position.y = 2.15 + Math.sin(elapsed * 3.5) * 0.06;
  }

  for (let i = host.departingWarungCustomers.length - 1; i >= 0; i--) {
    const dep = host.departingWarungCustomers[i];
    const dx = dep.exitX - dep.root.position.x;
    const dz = dep.exitZ - dep.root.position.z;
    const dist = Math.hypot(dx, dz);

    if (dist > 0.2) {
      const step = Math.min(dist, dt * 1.7);
      dep.root.position.x += (dx / dist) * step;
      dep.root.position.z += (dz / dist) * step;
      dep.root.rotation.y = Math.atan2(dx, dz);
      dep.rig?.setWalking(true);
      dep.rig?.update(dt);
    } else {
      removeAndDisposeNode(dep.root);
      host.departingWarungCustomers.splice(i, 1);
    }
  }
}

export function stepKoiPondAnimation(
  host: KoiPondAnimHost,
  elapsed: number,
  playerPos: THREE.Vector3
): void {
  if (!host.kolamMewahGroup.visible) return;
  if (
    Math.hypot(playerPos.x - KOI_POND_CENTER_X, playerPos.z - KOI_POND_CENTER_Z) >=
    KOI_POND_CULL_RADIUS
  ) {
    return;
  }

  for (let i = 0; i < host.kolamMewahKoi.length; i++) {
    const koi = host.kolamMewahKoi[i];
    const ang = elapsed * koi.speed + koi.phase;
    const x = KOI_POND_CENTER_X + Math.cos(ang) * koi.radius;
    const z = KOI_POND_CENTER_Z + Math.sin(ang) * koi.radius;
    let y = KOI_WATER_SURFACE_Y;

    const jump = koi.jump;
    if (jump) {
      const cycleTime = (elapsed + jump.phase) % jump.interval;
      const jumping = cycleTime < jump.duration;
      if (jumping) {
        y += Math.sin((cycleTime / jump.duration) * Math.PI) * jump.height;
      }

      const splashElapsed = cycleTime - jump.duration;
      const splashActive = splashElapsed >= 0 && splashElapsed < KOI_SPLASH_DURATION;
      if (jump.splashGroup.visible !== splashActive) jump.splashGroup.visible = splashActive;
      if (splashActive) {
        const splashProgress = splashElapsed / KOI_SPLASH_DURATION;
        const entryElapsed = elapsed - splashElapsed;
        const entryAng = entryElapsed * koi.speed + koi.phase;
        jump.splashGroup.position.set(
          KOI_POND_CENTER_X + Math.cos(entryAng) * koi.radius,
          0,
          KOI_POND_CENTER_Z + Math.sin(entryAng) * koi.radius
        );
        const ringScale = 0.22 + splashProgress * 0.82;
        jump.splashRing.scale.set(ringScale, ringScale, 1);
        if (jump.splashRing.material instanceof THREE.MeshBasicMaterial) {
          jump.splashRing.material.opacity = (1 - splashProgress) * 0.52;
        }

        const dropRadius = 0.05 + splashProgress * 0.28;
        const dropHeight = Math.sin(splashProgress * Math.PI) * 0.2;
        for (let di = 0; di < jump.splashDrops.length; di++) {
          const drop = jump.splashDrops[di];
          const dropAng = (di / jump.splashDrops.length) * Math.PI * 2 + koi.phase;
          drop.position.set(
            Math.cos(dropAng) * dropRadius,
            0.316 + dropHeight,
            Math.sin(dropAng) * dropRadius
          );
          if (!drop.visible) drop.visible = true;
        }
      }
    }

    koi.mesh.position.set(x, y, z);
    koi.mesh.rotation.y = -ang + (koi.speed > 0 ? 0 : Math.PI);
    if (koi.tailPivot) {
      const swishRate = 4.6 + Math.abs(koi.speed) * 2.2;
      koi.tailPivot.rotation.y = Math.sin(elapsed * swishRate + koi.phase) * 0.34;
    }
  }

  const rippleCount = host.kolamMewahRipples.length;
  for (let i = 0; i < rippleCount; i++) {
    const rp = host.kolamMewahRipples[i];
    const phase = (elapsed * 0.65 + i / rippleCount) % 1;
    const sc = 0.6 + phase * 1.65;
    rp.scale.set(sc, sc, 1);
    if (rp.material instanceof THREE.MeshBasicMaterial) {
      rp.material.opacity = (1 - phase) * 0.45;
    }
  }

  for (let i = 0; i < host.kolamMewahDrops.length; i++) {
    const drop = host.kolamMewahDrops[i];
    const t = (elapsed * 1.35 + drop.phase) % 1;
    let r = 0;
    let y = 0.32;
    if (drop.tier === 0) {
      r = 0.06 + t * 0.36;
      y = 1.94 + Math.sin(t * Math.PI) * 0.42 - t * 0.38;
    } else if (drop.tier === 1) {
      r = 0.47 + t * 0.24;
      y = 1.56 - t * t * 0.6;
    } else {
      r = 0.87 + t * 0.3;
      y = 0.96 - t * t * 0.64;
    }
    drop.mesh.position.set(
      KOI_POND_CENTER_X + Math.cos(drop.angle) * r,
      y,
      KOI_POND_CENTER_Z + Math.sin(drop.angle) * r
    );
  }
  scrollWaterTextures(elapsed);
}
