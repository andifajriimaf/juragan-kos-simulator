import * as THREE from 'three';
import type { GameState } from '../types';
import { isBuDewiOpenTime } from '../game/economy/businessHours.ts';
import { disposeSprite } from './kosUtils.ts';
import { isPlayerOnZebraCross, ZEBRA_CROSS_HALF_X } from './roadTraffic.ts';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

export interface StreetWalkerEntity {
  id: string;
  rig: AnimatedFbxCharacter;
  dir: 1 | -1;
  speed: number;
  laneZ: number;
  zOffset: number;
  spawnT: number;
  pecelPhase: 'walk' | 'to_warung' | 'waiting' | 'from_warung';
  pecelTimer: number;
  pecelCooldown: number;
  kresekMesh: THREE.Object3D;
  umbrellaColor: number;
  poolIdx?: number;
}

export interface TrafficVehicleEntity {
  group: THREE.Group;
  wheels: THREE.Object3D[];
  dir: 1 | -1;
  baseSpeed: number;
  currentSpeed: number;
  laneZ: number;
  halfLen: number;
  halfWidth?: number;
  kind: 'car' | 'bike' | 'mpv';
  omelanSprite: THREE.Sprite | null;
  omelanTimer: number;
  lastOmelanIdx: number;
}

const OMELAN_LINES = [
  'WOY LIHAT-LIHAT DONG!',
  'HATI-HATI NYEBRANG MENDADAK!',
  'TIN TIIIN!! MAU KEMANA SIH?!',
  'ADUH HAMPIR KETABRAK NIH!',
  'BUSSET NGEREM MENDADAK!',
] as const;

const QUEUE_LINES = [
  'WOY KOK MACET?!',
  'TIN TIIIN!! JALAN DONG!',
  'ADA APA SIH DI DEPAN?!',
] as const;

const OJOL_BLOCK_LINES = [
  'WOY BANG OJOL MINGGIR DIKIT!',
  'TIIIN!! JANGAN PARKIR DI JALAN!',
  'CEPETAN BANG OJOL, MACET NIH!',
] as const;

export interface StreetWalkerUpdateContext {
  readonly walkers: readonly StreetWalkerEntity[];
  readonly talkingStreetNpcId: string | null;
  readonly animFrameParity: number;
  readonly buDewiPresent: boolean;
  rotateStreetWalker(w: StreetWalkerEntity, spawnX: number): void;
}

export interface TrafficUpdateContext {
  readonly vehicles: readonly TrafficVehicleEntity[];
  readonly activeOjolScooter: THREE.Object3D | null;
  ojolHonkCooldown: number;
  makeOmelanSprite(text: string): THREE.Sprite;
  onTrafficHonk?: ((kind: 'car' | 'motor') => void) | null;
}

/** Animasi pejalan kaki trotoar: berhenti menyapa Juragan, mampir Warung Pecel, & hindari tabrakan. */
export function updateStreetWalkersSystem(
  ctx: StreetWalkerUpdateContext,
  dt: number,
  state: GameState,
  playerPos: THREE.Vector3
): void {
  const { walkers, talkingStreetNpcId, animFrameParity } = ctx;
  const warungOpenNow = isBuDewiOpenTime(state.timeOfDay) && ctx.buDewiPresent;
  let warungOccupants = 0;
  if (warungOpenNow) {
    for (let k = 0; k < walkers.length; k++) {
      const phase = walkers[k].pecelPhase;
      if (phase === 'to_warung' || phase === 'waiting') {
        warungOccupants++;
      }
    }
  }
  for (let i = 0; i < walkers.length; i++) {
    const w = walkers[i];
    if (!w.rig.group.visible) continue;
    if (w.spawnT < 1) {
      w.spawnT = Math.min(1, w.spawnT + dt / 0.35);
      const ease = 1 - (1 - w.spawnT) * (1 - w.spawnT);
      w.rig.group.scale.setScalar(0.01 + 0.99 * ease);
    }
    if (talkingStreetNpcId && w.id === talkingStreetNpcId) {
      w.rig.setWalking(false);
      const dx = playerPos.x - w.rig.group.position.x;
      const dz = playerPos.z - w.rig.group.position.z;
      if (Math.hypot(dx, dz) > 0.05) {
        w.rig.group.rotation.y = Math.atan2(dx, dz);
      }
      w.rig.update(dt);
      continue;
    }

    if (w.pecelCooldown > 0) w.pecelCooldown = Math.max(0, w.pecelCooldown - dt);
    if (
      w.pecelPhase === 'walk' &&
      warungOpenNow &&
      w.laneZ > 12 &&
      w.pecelCooldown <= 0 &&
      warungOccupants === 0 &&
      Math.abs(w.rig.group.position.x - 4.7) < 1.15
    ) {
      w.pecelPhase = 'to_warung';
      w.pecelTimer = 0;
      warungOccupants++;
    }

    if (w.pecelPhase !== 'walk') {
      if (w.pecelPhase === 'to_warung' && !warungOpenNow) {
        w.pecelPhase = 'from_warung';
        w.pecelCooldown = 12;
      }
      const targetX = 4.7;
      const targetZ = w.pecelPhase === 'from_warung' ? w.laneZ : 17.75;
      if (w.pecelPhase === 'waiting') {
        w.rig.setWalking(false);
        w.rig.group.rotation.y = 0;
        w.pecelTimer += dt;
        if (w.pecelTimer >= 3.2 || !warungOpenNow) {
          if (warungOpenNow) w.kresekMesh.visible = true;
          w.pecelPhase = 'from_warung';
          w.pecelCooldown = 36;
          if (warungOccupants > 0) warungOccupants--;
        }
        w.rig.update(dt);
        continue;
      }
      const dxW = targetX - w.rig.group.position.x;
      const dzW = targetZ - w.rig.group.position.z;
      const distW = Math.hypot(dxW, dzW);
      if (distW > 0.14) {
        const stepW = Math.min(distW, w.speed * dt);
        w.rig.group.position.x += (dxW / distW) * stepW;
        w.rig.group.position.z += (dzW / distW) * stepW;
        w.rig.group.rotation.y = Math.atan2(dxW, dzW);
        w.rig.setWalking(true);
      } else {
        w.rig.group.position.set(targetX, 0.12, targetZ);
        if (w.pecelPhase === 'to_warung') {
          w.pecelPhase = 'waiting';
          w.pecelTimer = 0;
          w.rig.setWalking(false);
        } else {
          w.pecelPhase = 'walk';
        }
      }
      w.rig.update(dt);
      continue;
    }

    let desiredOffset = 0;
    const wx = w.rig.group.position.x;
    const wz = w.rig.group.position.z;
    for (let j = 0; j < walkers.length; j++) {
      if (i === j) continue;
      const other = walkers[j];
      const ox = other.rig.group.position.x;
      const oz = other.rig.group.position.z;
      const ahead = (ox - wx) * w.dir;
      if (ahead > -0.45 && ahead < 2.2 && Math.abs(oz - wz) < 0.82) {
        desiredOffset = w.dir === 1 ? -0.38 : 0.38;
        break;
      }
    }

    w.zOffset += (desiredOffset - w.zOffset) * Math.min(1, dt * 5.5);
    w.rig.setWalking(true);
    w.rig.group.position.x += w.dir * w.speed * dt;
    const minSafeZ = w.laneZ < 10 ? 6.48 : 15.05;
    const maxSafeZ = w.laneZ < 10 ? 7.38 : 17.9;
    w.rig.group.position.z = Math.max(minSafeZ, Math.min(maxSafeZ, w.laneZ + w.zOffset));
    w.rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;

    const walkerDist = Math.hypot(w.rig.group.position.x - playerPos.x, w.rig.group.position.z - playerPos.z);
    if (walkerDist < 14) {
      w.rig.update(dt);
    } else if (walkerDist < 22 && (i & 1) === animFrameParity) {
      w.rig.update(dt * 2);
    }
    if (w.dir === 1 && w.rig.group.position.x > 28) {
      w.rig.group.position.x = -28;
      w.kresekMesh.visible = false;
      ctx.rotateStreetWalker(w, -28);
    }
    if (w.dir === -1 && w.rig.group.position.x < -28) {
      w.rig.group.position.x = 28;
      w.kresekMesh.visible = false;
      ctx.rotateStreetWalker(w, 28);
    }
  }
}

/** Animasi lalu lintas jalan depan: rem darurat untuk Juragan/Ojol, antrean mobil, & balon omelan supir. */
export function updateTrafficSystem(
  ctx: TrafficUpdateContext,
  dt: number,
  playerPos: THREE.Vector3
): number {
  const { vehicles, activeOjolScooter } = ctx;
  let ojolHonkCooldown = ctx.ojolHonkCooldown;
  if (ojolHonkCooldown > 0) ojolHonkCooldown -= dt;

  const playerOnZebra = isPlayerOnZebraCross(playerPos.x, playerPos.z);

  for (const v of vehicles) {
    if (!v.group.visible) continue;
    const vx = v.group.position.x;
    let brakedForPlayer = false;
    let yieldedAtZebra = false;
    let zebraYieldGap = Infinity;
    let brakedForVehicle = false;
    let brakedForOjol = false;

    if (playerOnZebra) {
      // Berhenti ramah sebelum tepi zebra cross di kedua lajur saat Juragan menyebrang.
      const stopLineX = -v.dir * (ZEBRA_CROSS_HALF_X + 0.55);
      const distToStopLine = v.dir === 1 ? stopLineX - (vx + v.halfLen) : (vx - v.halfLen) - stopLineX;
      if (distToStopLine > -0.6 && distToStopLine < 7.5) {
        yieldedAtZebra = true;
        zebraYieldGap = distToStopLine;
      }
    }
    if (!yieldedAtZebra && playerPos.z >= 7.15 && playerPos.z <= 14.95 && Math.abs(v.laneZ - playerPos.z) < 2.05) {
      const aheadPlayer = v.dir === 1 ? playerPos.x - vx : vx - playerPos.x;
      // Hanya rem darurat jika pemain memang masih di depan bumper depan kendaraan;
      // bila badan kendaraan sudah melintang melewati X pemain, biarkan kendaraan tuntas melintas agar tidak mogok menutup zebra cross.
      const minBrakeAhead = playerOnZebra ? v.halfLen - 0.15 : 0.2;
      if (aheadPlayer > minBrakeAhead && aheadPlayer < v.halfLen + 5.8) {
        brakedForPlayer = true;
      }
    }

    let ojolGap = Infinity;
    if (activeOjolScooter && v.dir === 1 && Math.abs(v.laneZ - activeOjolScooter.position.z) < 1.35) {
      const dxOj = activeOjolScooter.position.x - vx;
      const bumperGapOj = dxOj - (v.halfLen + 1.15);
      if (bumperGapOj > -0.9 && bumperGapOj < 4.8) {
        brakedForOjol = true;
        ojolGap = bumperGapOj;
      }
    }

    let minGapAhead = Infinity;
    let leadSpeed = v.baseSpeed;
    for (const other of vehicles) {
      if (other === v || !other.group.visible || other.dir !== v.dir || Math.abs(other.laneZ - v.laneZ) > 0.75) continue;
      const dx = v.dir === 1 ? other.group.position.x - vx : vx - other.group.position.x;
      if (dx <= 0) continue;
      const bumperGap = dx - (v.halfLen + other.halfLen);
      if (bumperGap < minGapAhead) {
        minGapAhead = bumperGap;
        leadSpeed = other.currentSpeed;
      }
    }
    if (minGapAhead < 4.5) {
      brakedForVehicle = true;
    }
    if (minGapAhead < 0.8) {
      v.currentSpeed = 0;
      v.group.position.x -= v.dir * Math.min(0.6, 0.85 - minGapAhead);
    }

    let targetSpeed = v.baseSpeed;
    if (brakedForPlayer) {
      targetSpeed = 0;
    } else if (yieldedAtZebra) {
      targetSpeed = zebraYieldGap <= 2.4 ? 0 : v.baseSpeed * Math.max(0, Math.min(1, (zebraYieldGap - 2.2) / 5.2));
    } else if (brakedForOjol) {
      targetSpeed = ojolGap < 2.4 ? 0 : v.baseSpeed * Math.max(0, Math.min(1, (ojolGap - 2.2) / 3.0));
    } else if (minGapAhead < 6.5) {
      const factor = Math.max(0, Math.min(1, (minGapAhead - 2.0) / 4.5));
      targetSpeed = factor <= 0.02 ? 0 : Math.min(v.baseSpeed, leadSpeed + (v.baseSpeed - leadSpeed) * factor);
    }

    const dampRate = targetSpeed < v.currentSpeed ? (brakedForPlayer ? 11.0 : yieldedAtZebra ? 7.5 : 5.5) : 2.8;
    v.currentSpeed += (targetSpeed - v.currentSpeed) * (1 - Math.exp(-dampRate * dt));
    if (v.currentSpeed < 0.05 && targetSpeed === 0) v.currentSpeed = 0;

    const desiredPitch = brakedForPlayer && v.currentSpeed > 0.35 ? -0.03 * v.dir : 0;
    v.group.rotation.z += (desiredPitch - v.group.rotation.z) * (1 - Math.exp(-8.0 * dt));

    if (brakedForPlayer && v.omelanTimer <= 0) {
      v.lastOmelanIdx = (v.lastOmelanIdx + 1) % OMELAN_LINES.length;
      if (v.omelanSprite) {
        v.group.remove(v.omelanSprite);
        disposeSprite(v.omelanSprite);
      }
      v.omelanSprite = ctx.makeOmelanSprite(OMELAN_LINES[v.lastOmelanIdx]);
      v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
      v.group.add(v.omelanSprite);
      v.omelanTimer = 2.6;
    } else if (brakedForOjol && v.currentSpeed < 0.45) {
      if (v.omelanTimer <= 0) {
        if (v.omelanSprite) {
          v.group.remove(v.omelanSprite);
          disposeSprite(v.omelanSprite);
        }
        const line = OJOL_BLOCK_LINES[Math.floor(Math.random() * OJOL_BLOCK_LINES.length)];
        v.omelanSprite = ctx.makeOmelanSprite(line);
        v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
        v.group.add(v.omelanSprite);
        v.omelanTimer = 2.5;
      }
      if (ojolHonkCooldown <= 0 && playerPos.z >= 4.2) {
        ojolHonkCooldown = 6.5 + Math.random() * 2.5;
        ctx.onTrafficHonk?.(v.kind === 'bike' ? 'motor' : 'car');
      }
    } else if (brakedForVehicle && v.currentSpeed < 0.3 && v.omelanTimer <= 0 && Math.random() < 0.03) {
      if (v.omelanSprite) {
        v.group.remove(v.omelanSprite);
        disposeSprite(v.omelanSprite);
      }
      const line = QUEUE_LINES[Math.floor(Math.random() * QUEUE_LINES.length)];
      v.omelanSprite = ctx.makeOmelanSprite(line);
      v.omelanSprite.position.set(0, v.kind === 'bike' ? 2.25 : 2.55, 0);
      v.group.add(v.omelanSprite);
      v.omelanTimer = 2.1;
    }

    if (v.omelanTimer > 0) {
      v.omelanTimer -= dt;
      if (v.omelanTimer <= 0 && v.omelanSprite) {
        v.group.remove(v.omelanSprite);
        disposeSprite(v.omelanSprite);
        v.omelanSprite = null;
      }
    }

    v.group.position.x += v.dir * v.currentSpeed * dt;
    if (Math.abs(v.group.position.x - playerPos.x) < 22) {
      for (const w of v.wheels) {
        if (w.userData.spinAxis === 'x') {
          w.rotation.x += (w.userData.spinDir ?? 1) * v.currentSpeed * dt * 2.8;
        } else {
          w.rotation.z -= v.currentSpeed * dt * 2.8;
        }
      }
    }
    if (v.dir === 1 && v.group.position.x > 48) {
      let spawnX = -(78 + Math.random() * 52);
      for (const other of vehicles) {
        if (other !== v && other.dir === 1 && Math.abs(other.laneZ - v.laneZ) <= 0.75) {
          if (Math.abs(other.group.position.x - spawnX) < 16) {
            spawnX = Math.min(spawnX, other.group.position.x - 18);
          }
        }
      }
      v.group.position.x = spawnX;
    }
    if (v.dir === -1 && v.group.position.x < -48) {
      let spawnX = 78 + Math.random() * 52;
      for (const other of vehicles) {
        if (other !== v && other.dir === -1 && Math.abs(other.laneZ - v.laneZ) <= 0.75) {
          if (Math.abs(other.group.position.x - spawnX) < 16) {
            spawnX = Math.max(spawnX, other.group.position.x + 18);
          }
        }
      }
      v.group.position.x = spawnX;
    }
  }

  return ojolHonkCooldown;
}
