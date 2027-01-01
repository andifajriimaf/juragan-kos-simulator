import { NEAR_CURB_Z, ROAD_CENTER_Z, FAR_CURB_Z, WALK_LIMIT_Z, southZ } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import type { GameState } from '../types';
import { canStartWarungVisit } from '../game/economy/businessHours.ts';
import { disposeSprite } from './kosUtils.ts';
import {
  isPlayerOnZebraCross,
  STREET_TRAFFIC_PROFILE,
  ZEBRA_CROSS_HALF_X,
  type TrafficPlayerPosition,
  type TrafficRoadProfile,
} from './roadTraffic.ts';
import { activeActorCount, isPedestrianNight } from './streetCrowdSchedule.ts';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';

export interface StreetWalkerEntity {
  id: string;
  rig: AnimatedFbxCharacter;
  dir: 1 | -1;
  speed: number;
  laneZ: number;
  zOffset: number;
  spawnT: number;
  pecelPhase: 'walk' | 'to_warung' | 'waiting' | 'from_warung' | 'dining';
  swapping?: boolean;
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
  parkedSeconds?: number;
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
  initialPlacement?: boolean;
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
  playerPos: THREE.Vector3,
  /** 0..1 keramaian trotoar dari `computeStreetCrowdLevels`; default semua aktif. */
  pedestrianDensity = 1,
  /** Batas jumlah pejalan kaki dari preset grafis (mis. Hemat); default semua slot. */
  maxWalkers = Number.POSITIVE_INFINITY
): void {
  const { walkers, talkingStreetNpcId, animFrameParity } = ctx;
  const night = isPedestrianNight(state.timeOfDay);
  const activeWalkers = night ? 0 : activeActorCount(walkers.length, pedestrianDensity, maxWalkers);
  let available = activeWalkers;
  let dining = 0;
  for (let i = 0; i < walkers.length; i++) {
    const w = walkers[i];
    if (!w.rig.group.visible) continue;
    if (w.pecelPhase === 'dining') { dining++; continue; }
    if (night && w.id !== talkingStreetNpcId) {
      // Termasuk saat memuat save malam atau melompati jam dengan percepatan waktu.
      w.rig.group.visible = false;
      w.kresekMesh.visible = false;
      w.pecelPhase = 'walk';
      w.pecelTimer = w.pecelCooldown = w.zOffset = 0;
    } else {
      available--;
    }
  }
  // Guests count against the device budget even though they follow a separate route.
  available -= Math.max(0, activeWalkers + dining - maxWalkers);
  // Model jalur warung bisa selesai dimuat belakangan. Tunggu warga lama keluar dulu.
  for (let i = 0; available > 0 && i < activeWalkers; i++) {
    const w = walkers[i];
    if (w.rig.group.visible || w.pecelPhase === 'dining') continue;
    available--;
    // Warga yang diparkir dini hari/hujan masuk lagi dari ujung trotoar begitu jalan ramai,
    // supaya tidak ada yang muncul mendadak di tengah jalan.
    w.rig.group.visible = true;
    w.rig.group.position.set(w.dir === 1 ? -29 : 29, 0.12, w.laneZ);
    w.spawnT = 0;
    w.kresekMesh.visible = false;
  }
  const warungOpenNow = canStartWarungVisit(state.timeOfDay) && ctx.buDewiPresent;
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
    if (!w.rig.group.visible || w.pecelPhase === 'dining') continue;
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
      activeWalkers > 0 &&
      warungOpenNow &&
      // Hanya lajur sisi warung yang boleh mampir agar tidak memotong arus lawan.
      w.laneZ > ROAD_CENTER_Z && w.dir === 1 &&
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
      const targetZ = w.pecelPhase === 'from_warung' ? w.laneZ : southZ(17.75);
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
      if (!other.rig.group.visible) continue;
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
    const minSafeZ = w.laneZ < ROAD_CENTER_Z ? 6.48 : FAR_CURB_Z + 0.35;
    const maxSafeZ = w.laneZ < ROAD_CENTER_Z ? NEAR_CURB_Z - 0.35 : WALK_LIMIT_Z;
    w.rig.group.position.z = Math.max(minSafeZ, Math.min(maxSafeZ, w.laneZ + w.zOffset));
    w.rig.group.rotation.y = w.dir === 1 ? Math.PI / 2 : -Math.PI / 2;

    const walkerDist = Math.hypot(w.rig.group.position.x - playerPos.x, w.rig.group.position.z - playerPos.z);
    if (walkerDist < 14) {
      w.rig.update(dt);
    } else if (walkerDist < 22 && (i & 1) === animFrameParity) {
      w.rig.update(dt * 2);
    }
    if (w.dir === 1 && w.rig.group.position.x > 28) {
      w.kresekMesh.visible = false;
      if (i >= activeWalkers) {
        // Parkir di luar layar: trotoar menyusut jadi lebih sepi tanpa pop-in.
        w.rig.group.position.x = -60;
        w.rig.group.visible = false;
      } else {
        w.rig.group.position.x = -28;
        ctx.rotateStreetWalker(w, -28);
      }
    }
    if (w.dir === -1 && w.rig.group.position.x < -28) {
      w.kresekMesh.visible = false;
      if (i >= activeWalkers) {
        w.rig.group.position.x = 60;
        w.rig.group.visible = false;
      } else {
        w.rig.group.position.x = 28;
        ctx.rotateStreetWalker(w, 28);
      }
    }
  }
}

/** Scratch status aktif per kendaraan (dipakai ulang tiap frame, tanpa alokasi array baru). */
const activeVehicleScratch: boolean[] = [];

/**
 * Tandai kendaraan yang boleh tampil untuk keramaian 0..1. Kuota dihitung dari
 * seluruh slot kendaraan supaya jalan benar-benar menyusut saat malam makin larut;
 * selama kuota ≥ 2 kedua arah lajur tetap terwakili (bukan hanya satu lajur ramai).
 * Saat dini hari kuota boleh 0 agar jalan raya tenang sepenuhnya.
 */
function markActiveVehicles(
  vehicles: readonly TrafficVehicleEntity[],
  density: number,
  out: boolean[],
  maxVehicles = Number.POSITIVE_INFINITY
): void {
  out.length = vehicles.length;
  const total = vehicles.length;
  let countForward = 0;
  for (let i = 0; i < total; i++) {
    if (vehicles[i].dir === 1) countForward++;
  }
  const countBackward = total - countForward;
  // Batas preset grafis & keramaian berlaku untuk total kendaraan kedua arah lajur.
  const activeTotal = activeActorCount(total, density, maxVehicles, 0);
  let limitForward = 0;
  let limitBackward = 0;
  if (activeTotal >= total) {
    limitForward = countForward;
    limitBackward = countBackward;
  } else if (activeTotal > 0) {
    limitForward = Math.round((activeTotal * countForward) / total);
    limitForward = Math.max(0, Math.min(countForward, limitForward));
    limitBackward = Math.min(countBackward, activeTotal - limitForward);
    limitForward = Math.min(countForward, activeTotal - limitBackward);
    if (activeTotal >= 2 && countForward > 0 && countBackward > 0) {
      // Kedua arah tetap terwakili selama kuota total mencukupi.
      if (limitForward < 1) {
        limitForward = 1;
        limitBackward = Math.min(countBackward, activeTotal - 1);
      }
      if (limitBackward < 1) {
        limitBackward = 1;
        limitForward = Math.min(countForward, activeTotal - 1);
      }
    }
  }
  let rankForward = 0;
  let rankBackward = 0;
  for (let i = 0; i < total; i++) {
    const forward = vehicles[i].dir === 1;
    const rank = forward ? rankForward++ : rankBackward++;
    out[i] = rank < (forward ? limitForward : limitBackward);
  }
}

// Dengan dua slot, jumlah kendaraan saja hanya memberi tiga tingkat keramaian.
// Di bawah ambang dua kendaraan, tambah jeda hingga 20 detik sebelum masuk lagi.
const TWO_VEHICLE_DENSITY = 0.75;
const WAIT_SECONDS_PER_DENSITY = 40;

function parkVehicle(v: TrafficVehicleEntity, road: TrafficRoadProfile): void {
  v.group.visible = false;
  v.group.position.x = -v.dir * road.parkedX;
  v.currentSpeed = 0;
  v.parkedSeconds = 0;
}

/** Animasi lalu lintas, rem darurat, antrean, dan balon omelan. */
export function updateTrafficSystem(
  ctx: TrafficUpdateContext,
  dt: number,
  playerPos: TrafficPlayerPosition,
  /** 0..1 keramaian jalan dari `computeStreetCrowdLevels`; default semua kendaraan aktif. */
  trafficDensity = 1,
  /** Pengali laju kendaraan (jalan lengang → lebih kencang); default 1. */
  speedMultiplier = 1,
  /** Batas jumlah kendaraan dari preset grafis (mis. Hemat); default semua slot. */
  maxVehicles = Number.POSITIVE_INFINITY,
  /** Profil batas jalan (default: jalan raya depan KosKita; Pasar memakai profilnya sendiri). */
  road: TrafficRoadProfile = STREET_TRAFFIC_PROFILE
): number {
  const { vehicles, activeOjolScooter } = ctx;
  const safeSpeedMul = Number.isFinite(speedMultiplier) && speedMultiplier > 0 ? speedMultiplier : 1;
  markActiveVehicles(vehicles, trafficDensity, activeVehicleScratch, maxVehicles);
  let ojolHonkCooldown = ctx.ojolHonkCooldown;
  if (ojolHonkCooldown > 0) ojolHonkCooldown -= dt;

  // Kendaraan yang diparkir saat jalan lengang masuk lagi dari ujung jalan yang jauh;
  // kendaraan nonaktif tetap menunggu giliran, bukan ikut muncul kembali.
  const gap = Math.max(0, TWO_VEHICLE_DENSITY - trafficDensity) * WAIT_SECONDS_PER_DENSITY;
  if (ctx.initialPlacement) {
    for (let i = 0; i < vehicles.length; i++) {
      if (!activeVehicleScratch[i]) parkVehicle(vehicles[i], road);
    }
    ctx.initialPlacement = false;
  }
  let visibleCount = 0;
  for (let i = 0; i < vehicles.length; i++) if (vehicles[i].group.visible) visibleCount++;
  const visibleCap = Number.isFinite(maxVehicles) ? Math.max(0, Math.floor(maxVehicles)) : vehicles.length;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (v.group.visible) continue;
    if (v.parkedSeconds !== undefined) {
      v.parkedSeconds += dt;
      if (v.parkedSeconds < gap) continue;
    }
    if (!activeVehicleScratch[i] || visibleCount >= visibleCap) continue;
    v.group.visible = true;
    visibleCount++;
    v.currentSpeed = v.baseSpeed * safeSpeedMul;
    const respawnFar = road.respawnFarX + (i % 3) * road.respawnStaggerX;
    v.group.position.x = v.dir === 1 ? -respawnFar : respawnFar;
  }

  const playerOnZebra = isPlayerOnZebraCross(playerPos.x, playerPos.z);
  const onRoad = playerPos.z >= southZ(7.15) && playerPos.z <= southZ(14.95);
  const pitchBlend = 1 - Math.exp(-8.0 * dt);
  const accelerate = 1 - Math.exp(-2.8 * dt);

  for (let vi = 0; vi < vehicles.length; vi++) {
    const v = vehicles[vi];
    if (!v.group.visible) continue;
    const cruiseSpeed = v.baseSpeed * safeSpeedMul;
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
    if (!yieldedAtZebra && onRoad && Math.abs(v.laneZ - playerPos.z) < 2.05) {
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
    let leadSpeed = cruiseSpeed;
    for (let j = 0; j < vehicles.length; j++) {
      const other = vehicles[j];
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

    let targetSpeed = cruiseSpeed;
    if (brakedForPlayer) {
      targetSpeed = 0;
    } else if (yieldedAtZebra) {
      targetSpeed = zebraYieldGap <= 2.4 ? 0 : cruiseSpeed * Math.max(0, Math.min(1, (zebraYieldGap - 2.2) / 5.2));
    } else if (brakedForOjol) {
      targetSpeed = ojolGap < 2.4 ? 0 : cruiseSpeed * Math.max(0, Math.min(1, (ojolGap - 2.2) / 3.0));
    } else if (minGapAhead < 6.5) {
      const factor = Math.max(0, Math.min(1, (minGapAhead - 2.0) / 4.5));
      targetSpeed = factor <= 0.02 ? 0 : Math.min(cruiseSpeed, leadSpeed + (cruiseSpeed - leadSpeed) * factor);
    }

    const blend = targetSpeed < v.currentSpeed
      ? 1 - Math.exp(-(brakedForPlayer ? 11.0 : yieldedAtZebra ? 7.5 : 5.5) * dt)
      : accelerate;
    v.currentSpeed += (targetSpeed - v.currentSpeed) * blend;
    if (v.currentSpeed < 0.05 && targetSpeed === 0) v.currentSpeed = 0;

    const desiredPitch = brakedForPlayer && v.currentSpeed > 0.35 ? -0.03 * v.dir : 0;
    if (v.group.rotation.z !== desiredPitch) v.group.rotation.z += (desiredPitch - v.group.rotation.z) * pitchBlend;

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
    if (v.wheels.length && v.currentSpeed !== 0) {
      for (let j = 0; j < v.wheels.length; j++) {
        const w = v.wheels[j];
        if (w.userData.spinAxis === 'x') {
          w.rotation.x += (w.userData.spinDir ?? 1) * v.currentSpeed * dt * 2.8;
        } else {
          w.rotation.z -= v.currentSpeed * dt * (w.userData.radiansPerMeter ?? 2.8);
        }
      }
    }
    if (v.dir * v.group.position.x > road.wrapX && (!activeVehicleScratch[vi] || gap > 0)) {
      parkVehicle(v, road);
      continue;
    }
    if (v.dir === 1 && v.group.position.x > road.wrapX) {
      let spawnX = -(road.respawnFarX + Math.random() * road.respawnSpreadX);
      for (const other of vehicles) {
        if (other !== v && other.dir === 1 && Math.abs(other.laneZ - v.laneZ) <= 0.75) {
          if (Math.abs(other.group.position.x - spawnX) < 16) {
            spawnX = Math.min(spawnX, other.group.position.x - 18);
          }
        }
      }
      v.group.position.x = spawnX;
    }
    if (v.dir === -1 && v.group.position.x < -road.wrapX) {
      let spawnX = road.respawnFarX + Math.random() * road.respawnSpreadX;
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
