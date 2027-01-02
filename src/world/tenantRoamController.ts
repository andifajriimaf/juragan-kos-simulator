import { seatOnBed, seatOnBench, type TenantBeds } from './tenantSeating.ts';
import * as THREE from 'three';
import type { GameState, RoomState } from '../types';
import type { AnimatedFbxCharacter, CharacterGesture } from './QuaterniusCharacterLoader';
import { computeSideDetour, findFreeBenchSeat, getYardBenchSeats, isBenchSeatTaken } from './tenantRoam.ts';
import { LAUNDRY_LOT } from './laundryBounds.ts';
import { getSkybridgeJunctionWaypoint, getStairwayUpWaypoints, isInStairwayCorridor } from './tenantWaypoints.ts';
import { isReducedMotionActive } from '../ui/settings/motionPref.ts';
import { clampFrontSidewalkZ, FRONT_SIDEWALK_LANE } from './walkArea.ts';

export interface TenantRoamState {
  mode: 'hangout' | 'walking_to_room' | 'in_room_brief' | 'walking_out_gate' | 'away_outside' | 'returning_yard';
  waypoints: { x: number; y: number; z: number }[];
  wpIdx: number;
  timer: number;
  faceYaw: number;
  doorAutoClose: boolean;
  benchSeat?: [number, number, number];
  sitAtHangout?: boolean;
  returningForActivity?: 'sleeping' | 'in_room' | 'out';
  stuckSec?: number;
  totalStuckSec?: number;
  bestDist?: number;
  stuckCount?: number;
  gestureCooldown?: number;
  lastGesture?: CharacterGesture;
  peerCheckIn?: number;
  peerIndex?: number;
}

export interface TenantRoamRoomVisual {
  readonly floor: 1 | 2;
  readonly block: 'A' | 'B';
  readonly furnitureMeshes?: TenantBeds;
  readonly centerX: number;
  readonly baseY: number;
  readonly door: { targetAngle: number };
  readonly tenantRig: AnimatedFbxCharacter | null;
  tenantRoam?: TenantRoamState;
}

export interface TenantRoamHost {
  readonly scene: THREE.Scene;
  readonly rooms: readonly TenantRoamRoomVisual[];
  readonly elevatorGroup: THREE.Object3D;
  readonly kolamMewahGroup: THREE.Object3D;
  readonly tamanMewahGroup?: THREE.Object3D;
  readonly secondFloorGroup: THREE.Object3D;
  readonly blockBGroup: THREE.Object3D;
  readonly blockBSecondFloorGroup: THREE.Object3D;
  readonly floor2Y: number;
  readonly npcAvoidTurn: WeakMap<THREE.Object3D, { sign: 1 | -1; expiresAt: number }>;
  setElevatorTargetY(y: number): void;
  pushKolamSafeWaypoints(
    wps: { x: number; y: number; z: number }[],
    fromX: number,
    fromZ: number,
    toX: number,
    toZ: number
  ): void;
  buildExitRoomWaypoints(rv: TenantRoamRoomVisual, spot: [number, number, number]): { x: number; y: number; z: number }[];
  collectOccupiedBenchSeats(excludeRoomIdx: number, includePlayer: boolean): [number, number, number][];
  steerAroundActors(
    selfObj: THREE.Object3D,
    pos: THREE.Vector3,
    dx: number,
    dz: number,
    state: GameState,
    ignoreBenchSeat: boolean
  ): { dirX: number; dirZ: number };
  resolveNpcColliderPushout(pos: THREE.Vector3, state: GameState, ignoreBenchSeat: boolean): void;
}

/**
 * Menjalankan satu langkah state-machine roaming & duduk kursi taman untuk satu penghuni.
 */
export function updateTenantRoamStep(
  host: TenantRoamHost,
  rv: TenantRoamRoomVisual,
  idx: number,
  rState: RoomState | undefined,
  state: GameState,
  dt: number
): void {
  const rig = rv.tenantRig;
  const roam = rv.tenantRoam;
  if (!rig || !roam) return;

  const pos = rig.group.position;
  if (rig.group.parent !== host.scene) host.scene.add(rig.group);

  // Malam / jam tidur: penghuni di semua blok (Blok A & B, Lt.1 & Lt.2) tidak boleh jalan keluar kos!
  const h = ((state.timeOfDay % 24) + 24) % 24;
  const isBedtime = h >= 20.5 || h < 6.0 || rState?.tenant?.activity === 'sleeping';
  if (isBedtime && roam.mode === 'walking_out_gate' && roam.returningForActivity !== 'out') {
    roam.mode = 'walking_to_room';
    roam.returningForActivity = rState?.tenant?.activity === 'sleeping' ? 'sleeping' : 'in_room';
    roam.benchSeat = undefined;
    roam.sitAtHangout = false;
    roam.waypoints = buildToRoomWaypointsForRoam(host, rv, pos);
    roam.wpIdx = 0;
  }

  if (roam.mode === 'hangout' || roam.mode === 'in_room_brief' || roam.mode === 'away_outside') {
    updateRoamIdleMode(host, rv, idx, rState, state, dt, rig, roam, pos);
  } else {
    updateRoamWalking(host, rv, idx, rState, state, dt, rig, roam, pos);
  }

  // Penghuni yang berjalan di trotoar depan tetap di jalurnya — tidak menembus pagar lahan.
  if (pos.y < 1.2) {
    pos.z = clampFrontSidewalkZ(pos.x, pos.z);
  }
  // Keep ground-floor tenant feet flush on top of sidewalk (0.13), veranda tiles (0.145), and room floor (0.16)
  if (pos.y < 1.2 && roam.mode !== 'away_outside') {
    if (pos.z >= 6.02 && pos.y < 0.13) {
      pos.y = 0.13;
    } else if (pos.z <= -1.04 && pos.z >= -3.5 && pos.y < 0.145) {
      pos.y = 0.145;
    } else if (pos.z < -3.5 && pos.y < 0.16) {
      pos.y = 0.16;
    }
  }

  const nearOwnDoor =
    Math.abs(pos.x - rv.centerX) < 0.85 &&
    Math.abs(pos.z - -3.5) < 1.15 &&
    Math.abs(pos.y - rv.baseY) < 0.85;
  if (nearOwnDoor) {
    rv.door.targetAngle = Math.PI * 0.55;
    roam.doorAutoClose = true;
  } else if (roam.doorAutoClose) {
    rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
    roam.doorAutoClose = false;
  }
}

function updateRoamIdleMode(host: TenantRoamHost, rv: TenantRoamRoomVisual, idx: number, rState: RoomState | undefined, state: GameState, dt: number, rig: AnimatedFbxCharacter, roam: TenantRoamState, pos: THREE.Vector3): void {
  if (roam.mode === 'hangout' || roam.mode === 'in_room_brief' || roam.mode === 'away_outside') {
    rig.setWalking(false);
    // If the bench this tenant was sitting on was removed (e.g. replaced by Kolam Koi Tengah), stand them up immediately
    if (roam.sitAtHangout && roam.benchSeat) {
      const seats = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
      const seatStillExists = seats.some(
        (s) => Math.hypot(s[0] - roam.benchSeat![0], s[1] - roam.benchSeat![1]) < 0.35
      );
      if (!seatStillExists) {
        roam.sitAtHangout = false;
        roam.benchSeat = undefined;
      }
    }
    const atBenchSeat =
      roam.mode === 'hangout' &&
      Boolean(roam.sitAtHangout && roam.benchSeat) &&
      Math.hypot(pos.x - roam.benchSeat![0], pos.z - roam.benchSeat![1]) < 0.45;
    if (atBenchSeat && roam.benchSeat) {
      seatOnBench(rig, roam.benchSeat, Boolean(state.upgrades.kolam_mewah));
    } else if (rig.isSitting) {
      rig.setSitting(false);
      if (roam.mode === 'hangout') pos.y = 0;
    }
    roam.timer -= dt;
    if (roam.mode === 'hangout') {
      let targetYaw = atBenchSeat ? roam.benchSeat![2] : roam.faceYaw;
      // F6-15: saat santai dekat penghuni lain, sesekali saling hadap untuk interaksi kecil.
      let socialPeer = false;
      // Cache the room index only. Read the live pose for smooth turns between scans.
      roam.peerCheckIn = (roam.peerCheckIn ?? 0) - dt;
      if (roam.peerCheckIn <= 0) {
        roam.peerCheckIn = 0.45 + (idx % 3) * 0.05;
        roam.peerIndex = undefined;
        for (let o = 0; o < host.rooms.length; o++) {
          if (o === idx) continue;
          const other = host.rooms[o];
          if (!other.tenantRig?.group.visible || other.tenantRoam?.mode !== 'hangout') continue;
          const peer = other.tenantRig.group.position;
          if (Math.abs(peer.y - pos.y) > 0.8) continue;
          const d2 = (peer.x - pos.x) ** 2 + (peer.z - pos.z) ** 2;
          if (d2 < 2.8 ** 2 && d2 > 0.25 ** 2) {
            roam.peerIndex = o;
            break;
          }
        }
      }
      const other = roam.peerIndex === undefined ? undefined : host.rooms[roam.peerIndex];
      if (other?.tenantRig?.group.visible && other.tenantRoam?.mode === 'hangout') {
        socialPeer = true;
        const peer = other.tenantRig.group.position;
        if (!atBenchSeat) targetYaw = Math.atan2(peer.x - pos.x, peer.z - pos.z);
      }
      let diff = targetYaw - rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.group.rotation.y += diff * Math.min(1, dt * 4);
      roam.gestureCooldown = Math.max(0, (roam.gestureCooldown ?? 3.5) - dt);
      if (roam.gestureCooldown === 0) {
        roam.gestureCooldown = 5.5 + (idx % 3) * 0.6;
        if (!isReducedMotionActive()) {
          // F6-13: variasi gestur, hindari pengulangan.
          const options: readonly CharacterGesture[] = atBenchSeat
            ? ['nod', 'sip']
            : socialPeer
              ? ['wave', 'nod']
              : ['nod', 'wave'];
          const last = roam.lastGesture;
          const pool = options.filter((g) => g !== last);
          const pick = (pool.length > 0 ? pool : options)[(state.day + idx + Math.floor(state.timeOfDay * 2)) % (pool.length > 0 ? pool.length : options.length)];
          roam.lastGesture = pick;
          rig.playGesture?.(pick, 1.25);
        }
      }
    }
    if (roam.timer <= 0) {
      if (atBenchSeat) {
        rig.setSitting(false);
        pos.y = 0;
      }
      const hNow = ((state.timeOfDay % 24) + 24) % 24;
      const isNight = hNow >= 20.5 || hNow < 6.0 || rState?.tenant?.activity === 'sleeping' || (roam.mode === 'hangout' && (state.weather === 'rain'));
      if (isNight) {
        if (roam.mode === 'in_room_brief') {
          rv.tenantRoam = undefined;
          return;
        }
        roam.mode = 'walking_to_room';
        roam.returningForActivity = rState?.tenant?.activity === 'sleeping' ? 'sleeping' : 'in_room';
        roam.benchSeat = undefined;
        roam.sitAtHangout = false;
        roam.waypoints = buildToRoomWaypointsForRoam(host, rv, pos);
        roam.wpIdx = 0;
        return;
      }
      if (roam.mode === 'hangout') {
        const benchSeats = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
        const occupiedSeats = host.collectOccupiedBenchSeats(idx, true);
        const freeBench = findFreeBenchSeat(benchSeats, occupiedSeats);
        const roll = Math.random();
        const facilitySpots: [number, number, number][] = [];
        if (state.upgrades.dispenser_bersama) {
          facilitySpots.push([4.85, -2.55, Math.PI * 0.5]);
        }
        if (state.upgrades.lahan_baru && state.sideBusiness === 'laundry') {
          facilitySpots.push([LAUNDRY_LOT.centerX - 1.65, LAUNDRY_LOT.doorZ + 1.2, Math.PI]);
        }
        if (state.upgrades.lahan_baru) {
          facilitySpots.push([17.55, 2.75, Math.PI / 2]);
        }
        const farFacilitySpots = facilitySpots.filter((s) => Math.hypot(s[0] - pos.x, s[1] - pos.z) >= 2.2);

        if (!atBenchSeat && freeBench && roll < 0.16) {
          roam.mode = 'returning_yard';
          roam.faceYaw = freeBench[2];
          roam.benchSeat = freeBench;
          roam.sitAtHangout = true;
          const wps: { x: number; y: number; z: number }[] = [];
          pushLaneWaypoints(host, wps, pos.x, pos.z, freeBench[0], freeBench[1]);
          roam.waypoints = wps;
          roam.wpIdx = 0;
        } else if (farFacilitySpots.length > 0 && roll < 0.28) {
          const fSpot = farFacilitySpots[Math.floor(Math.random() * farFacilitySpots.length)];
          roam.mode = 'returning_yard';
          roam.faceYaw = fSpot[2];
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          const wps: { x: number; y: number; z: number }[] = [];
          pushLaneWaypoints(host, wps, pos.x, pos.z, fSpot[0], fSpot[1]);
          roam.waypoints = wps;
          roam.wpIdx = 0;
        } else {
          // Default: return calmly to room instead of pacing aimlessly around the yard
          roam.mode = 'walking_to_room';
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          roam.waypoints = buildToRoomWaypointsForRoam(host, rv, pos);
          roam.wpIdx = 0;
        }
      } else if (roam.mode === 'in_room_brief') {
        const spot = pickYardSpotForRoam(host, rv, idx, pos, state);
        roam.mode = 'returning_yard';
        roam.faceYaw = spot[2];
        roam.waypoints = host.buildExitRoomWaypoints(rv, spot);
        roam.wpIdx = 0;
      } else if (roam.mode === 'away_outside') {
        const spot = pickYardSpotForRoam(host, rv, idx, pos, state);
        roam.mode = 'returning_yard';
        roam.faceYaw = spot[2];
        const wps: { x: number; y: number; z: number }[] = [
          { x: 0.0, y: 0.13, z: 6.95 },
          { x: 0.0, y: 0.0, z: 4.35 },
        ];
        pushLaneWaypoints(host, wps, 0.0, 4.35, spot[0], spot[1]);
        roam.waypoints = wps;
        roam.wpIdx = 0;
      }
    }
  }
}

function updateRoamWalking(host: TenantRoamHost, rv: TenantRoamRoomVisual, idx: number, rState: RoomState | undefined, state: GameState, dt: number, rig: AnimatedFbxCharacter, roam: TenantRoamState, pos: THREE.Vector3): void {
    const wp = roam.waypoints[roam.wpIdx];
    if (wp) {
      const dx = wp.x - pos.x;
      const dy = wp.y - pos.y;
      const dz = wp.z - pos.z;
      const horiz = Math.hypot(dx, dz);
      const dist3 = Math.hypot(horiz, dy);
      // Lantai teras (0.145) & kamar (0.16) mengangkat pos.y sedikit di atas y=0 waypoint.
      // Anggap waypoint tercapai jika jarak horizontal sudah dekat dan selisih y hanya setinggi
      // lantai, supaya penghuni tidak "jalan di tempat" mengejar waypoint yang tak pernah tercapai.
      const reached = dist3 <= 0.12 || (horiz <= 0.12 && Math.abs(dy) <= 0.18);
      if (!reached) {
        moveRoamTowardWaypoint(host, rv, idx, state, dt, rig, roam, pos, wp);

      } else {
        pos.set(wp.x, wp.y, wp.z);
        roam.wpIdx += 1;
        roam.stuckSec = 0;
        roam.totalStuckSec = 0;
        roam.bestDist = undefined;
        roam.stuckCount = 0;
        if (roam.wpIdx >= roam.waypoints.length) {
          rig.setWalking(false);
          if (roam.mode === 'walking_to_room' && roam.returningForActivity) {
            const targetAct = roam.returningForActivity;
            if (roam.doorAutoClose) {
              rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
            }
            rv.tenantRoam = undefined;
            const parentObj =
              rv.floor === 2
                ? rv.block === 'B'
                  ? host.blockBSecondFloorGroup
                  : host.secondFloorGroup
                : rv.block === 'B'
                  ? host.blockBGroup
                  : host.scene;
            if (rig.group.parent !== parentObj) parentObj.add(rig.group);
            const bedZ = rv.block === 'B' ? -8.3 : -7.1;
            if (targetAct === 'sleeping') {
              rig.setSitting(false);
              rig.group.position.set(rv.centerX - 1.07, rv.baseY + 0.68, bedZ + 0.85);
              rig.group.rotation.set(-Math.PI / 2, 0, 0);
            } else if (rv.furnitureMeshes && rState && !rState.invitedIn &&
                       (rState.furniture.kasur || rState.furniture.kasur_mewah)) {
              seatOnBed(rig, rv.furnitureMeshes, rState.furniture.kasur_mewah);
            } else {
              rig.setSitting(false);
              rig.group.position.set(rv.centerX - 0.15, rv.baseY + 0.16, -5.05);
              rig.group.rotation.set(0, 0, 0);
            }
          } else if (roam.mode === 'walking_to_room') {
            roam.mode = 'in_room_brief';
            roam.timer = 35 + Math.random() * 20;
          } else if (roam.mode === 'walking_out_gate' && roam.returningForActivity === 'out') {
            if (roam.doorAutoClose) {
              rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
            }
            rv.tenantRoam = undefined;
            rig.group.visible = false;
          } else if (roam.mode === 'walking_out_gate') {
            roam.mode = 'away_outside';
            roam.timer = 30 + Math.random() * 18;
          } else if (roam.sitAtHangout && roam.benchSeat) {
            const occupiedNow = host.collectOccupiedBenchSeats(idx, true);
            if (isBenchSeatTaken(roam.benchSeat, occupiedNow)) {
              const benchSeats = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
              const altSeat = findFreeBenchSeat(benchSeats, occupiedNow);
              if (altSeat) {
                roam.mode = 'returning_yard';
                roam.faceYaw = altSeat[2];
                roam.benchSeat = altSeat;
                roam.sitAtHangout = true;
                const wps: { x: number; y: number; z: number }[] = [];
                pushLaneWaypoints(host, wps, pos.x, pos.z, altSeat[0], altSeat[1]);
                roam.waypoints = wps;
                roam.wpIdx = 0;
              } else {
                const fresh = pickYardSpotForRoam(host, rv, idx, pos, state);
                roam.mode = 'returning_yard';
                roam.faceYaw = fresh[2];
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const wps: { x: number; y: number; z: number }[] = [];
                pushLaneWaypoints(host, wps, pos.x, pos.z, fresh[0], fresh[1]);
                roam.waypoints = wps;
                roam.wpIdx = 0;
              }
            } else {
              roam.mode = 'hangout';
              roam.timer = 35 + Math.random() * 22;
            }
          } else {
            roam.mode = 'hangout';
            roam.timer = 30 + Math.random() * 20;
          }
        }
      }
    }
}

function moveRoamTowardWaypoint(host: TenantRoamHost, rv: TenantRoamRoomVisual, idx: number, state: GameState, dt: number, rig: AnimatedFbxCharacter, roam: TenantRoamState, pos: THREE.Vector3, wp: { x: number; y: number; z: number }): void {
    const dx = wp.x - pos.x;
    const dy = wp.y - pos.y;
    const dz = wp.z - pos.z;
    const dist3 = Math.hypot(dx, dy, dz);
    const speed = 1.48;
        const step = Math.min(dist3, speed * dt);
        const horiz = Math.hypot(dx, dz);
        if (horiz > 0.04) {
          const prevX = pos.x;
          const prevZ = pos.z;
          const nearLiftShaft =
            host.elevatorGroup.visible && Math.abs(pos.x - 7.25) < 1.15 && (pos.z < -2.35 || wp.z < -2.35);
          const onStairsOrBalcony = isInStairwayCorridor(pos.x, pos.y, pos.z, wp.x, wp.y, wp.z) || nearLiftShaft;
          let dirX: number;
          let dirZ: number;
          if (onStairsOrBalcony) {
            dirX = dx / horiz;
            dirZ = dz / horiz;
          } else {
            const steered = host.steerAroundActors(rig.group, pos, dx, dz, state, Boolean(roam.benchSeat));
            dirX = steered.dirX;
            dirZ = steered.dirZ;
          }
          const horizStep = (horiz / dist3) * step;
          pos.x += dirX * horizStep;
          pos.z += dirZ * horizStep;
          pos.y += (dy / dist3) * step;
          if (!onStairsOrBalcony && pos.z >= 6.02 && pos.y < 0.13) {
            pos.y = 0.13;
          }
          if (!onStairsOrBalcony) {
            host.resolveNpcColliderPushout(pos, state, Boolean(roam.benchSeat));
            pos.z = clampFrontSidewalkZ(pos.x, pos.z);
          }
          const moved = Math.hypot(pos.x - prevX, pos.z - prevZ);
          const newDist3 = Math.hypot(wp.x - pos.x, wp.y - pos.y, wp.z - pos.z);
          const onFrontSidewalk =
            Math.abs(pos.x) > FRONT_SIDEWALK_LANE.gateHalfWidthX &&
            pos.z >= FRONT_SIDEWALK_LANE.minZ &&
            wp.z >= FRONT_SIDEWALK_LANE.minZ;
          if (roam.bestDist === undefined || newDist3 < roam.bestDist - 0.06) {
            roam.bestDist = newDist3;
            roam.stuckSec = 0;
            roam.totalStuckSec = 0;
          } else if (!onStairsOrBalcony && (moved < horizStep * 0.35 || newDist3 >= roam.bestDist - 0.03)) {
            roam.stuckSec = (roam.stuckSec ?? 0) + dt;
            roam.totalStuckSec = (roam.totalStuckSec ?? 0) + dt;
            if (roam.totalStuckSec >= 2.5) {
              // Anti-stuck guarantee: never shuffle or walk in place longer than 2.5s
              roam.stuckSec = 0;
              roam.totalStuckSec = 0;
              roam.bestDist = undefined;
              roam.stuckCount = 0;
              if (roam.mode === 'returning_yard') {
                roam.mode = 'hangout';
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                roam.faceYaw = 0;
                roam.timer = 30 + Math.random() * 18;
                rig.setWalking(false);
                rig.setSitting(false);
                return;
              }
              if (onFrontSidewalk) {
                // Sedang di trotoar: jangan lompat ke waypoint halaman/lahan, lanjutkan saja di jalur trotoar.
                return;
              }
              if (roam.wpIdx < roam.waypoints.length - 1) {
                roam.wpIdx += 1;
              } else {
                pos.set(wp.x, wp.y, wp.z);
              }
              return;
            }
            if (roam.stuckSec > 0.55) {
              roam.stuckSec = 0;
              roam.bestDist = undefined;
              roam.stuckCount = (roam.stuckCount ?? 0) + 1;
              const cachedTurn = host.npcAvoidTurn.get(rig.group);
              const turnSign: 1 | -1 = cachedTurn
                ? roam.stuckCount % 2 === 1
                  ? cachedTurn.sign
                  : cachedTurn.sign === 1
                    ? -1
                    : 1
                : roam.stuckCount % 2 === 1
                  ? 1
                  : -1;
              host.npcAvoidTurn.set(rig.group, { sign: turnSign, expiresAt: performance.now() + 1800 });
              if (!onFrontSidewalk && roam.stuckCount >= 3 && roam.wpIdx < roam.waypoints.length - 1) {
                roam.wpIdx += 1;
                roam.stuckCount = 0;
              } else if (onFrontSidewalk) {
                // Detour tetap di jalur trotoar: pindah lajur & maju searah tujuan, bukan ke tengah halaman.
                const aheadDir = dx >= 0 ? 1 : -1;
                const laneZ = pos.z > 6.95 ? 6.55 : 7.3;
                const detour = { x: pos.x + aheadDir * 1.4, y: pos.y, z: laneZ };
                if (roam.waypoints.length >= 10) {
                  roam.waypoints[roam.wpIdx] = detour;
                } else {
                  roam.waypoints.splice(roam.wpIdx, 0, detour);
                }
              } else if (pos.y < 1.8 && pos.z < -0.6 && pos.x > 3.6 && pos.x < 9.2) {
                roam.waypoints.splice(roam.wpIdx, 0, { x: pos.x < 6.5 ? 2.8 : 11.4, y: 0.0, z: 0.65 });
              } else if (host.kolamMewahGroup.visible && pos.y < 1.8 && pos.x > 3.9 && pos.x < 11.0 && pos.z > -0.7 && pos.z < 4.0) {
                const escZ = pos.z < 1.65 ? -1.15 : 4.45;
                const escX = pos.x < 5.6 ? 3.75 : pos.x > 9.3 ? 11.15 : pos.x;
                roam.waypoints.splice(roam.wpIdx, 0, { x: escX, y: 0.0, z: escZ });
              } else if (host.tamanMewahGroup?.visible && pos.y < 1.8 && pos.x < -1.8 && pos.z > -0.8 && pos.z < 3.6) {
                roam.waypoints.splice(roam.wpIdx, 0, { x: -1.2, y: 0.0, z: 0.25 });
              } else if (pos.y < 1.8 && pos.x < -2.6 && pos.z > 2.6) {
                roam.waypoints.splice(roam.wpIdx, 0, { x: -2.2, y: 0.0, z: 2.2 });
              } else if (roam.mode === 'returning_yard' && roam.stuckCount >= 2) {
                // Settle calmly instead of picking yet another random detour
                roam.mode = 'hangout';
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                roam.faceYaw = 0;
                roam.timer = 30 + Math.random() * 18;
                roam.stuckCount = 0;
                roam.totalStuckSec = 0;
                rig.setWalking(false);
                rig.setSitting(false);
                return;
              } else {
                const detour = computeSideDetour(pos.x, pos.z, dx, dz, turnSign, 1.5, Boolean(state.upgrades.lahan_baru));
                if (roam.waypoints.length >= 10) {
                  roam.waypoints[roam.wpIdx] = { x: detour.x, y: pos.y, z: detour.z };
                } else {
                  roam.waypoints.splice(roam.wpIdx, 0, { x: detour.x, y: pos.y, z: detour.z });
                }
              }
            }
          }
          const targetYaw = Math.atan2(dirX, dirZ);
          let diff = targetYaw - rig.group.rotation.y;
          while (diff > Math.PI) diff -= Math.PI * 2;
          while (diff < -Math.PI) diff += Math.PI * 2;
          rig.group.rotation.y += diff * Math.min(1, dt * 8);
        } else {
          const liftStep = Math.min(Math.abs(dy), 2.4 * dt);
          pos.y += Math.sign(dy) * liftStep;
          if (host.elevatorGroup.visible && Math.abs(pos.x - 7.25) < 0.85 && pos.z < -3.05) {
            host.setElevatorTargetY(Math.max(0, Math.min(host.floor2Y, pos.y)));
            rig.group.rotation.y = 0;
            rig.setWalking(false);
            rig.setSitting(false);
          }
        }
        if (horiz > 0.04) {
          rig.setWalking(true);
          rig.setSitting(false);
        }
}

function pushLaneWaypoints(
  host: TenantRoamHost,
  wps: { x: number; y: number; z: number }[],
  fromX: number,
  fromZ: number,
  toX: number,
  toZ: number
): void {
  // Follow the clear veranda/yard corridor before turning instead of cutting diagonally through props
  const crossingTeras = (fromZ <= -1.2 && toZ >= 1.2) || (fromZ >= 1.2 && toZ <= -1.2);
  if (crossingTeras && Math.abs(toX - fromX) > 2.2) {
    const laneZ = fromZ <= -1.2 ? -1.45 : 1.55;
    host.pushKolamSafeWaypoints(wps, fromX, fromZ, toX, laneZ);
    wps.push({ x: toX, y: 0.0, z: laneZ });
    host.pushKolamSafeWaypoints(wps, toX, laneZ, toX, toZ);
  } else {
    host.pushKolamSafeWaypoints(wps, fromX, fromZ, toX, toZ);
  }
  wps.push({ x: toX, y: 0.0, z: toZ });
}

function pickYardSpotForRoam(host: TenantRoamHost, rv: TenantRoamRoomVisual, idx: number, pos: THREE.Vector3, state: GameState): [number, number, number] {
    const badWeather = state.weather === 'rain';
    const spots: [number, number, number][] = [
      [2.4, 0.3, Math.PI * 0.35],
      [2.8, 3.85, -Math.PI * 0.65],
      [-1.85, 0.45, Math.PI * 0.25],
      host.tamanMewahGroup?.visible ? [-1.1, 0.55, -Math.PI * 0.25] : [-3.4, 0.55, -Math.PI * 0.25],
      [1.6, 4.55, Math.PI],
    ];
    if (rv.floor === 1) {
      spots.push([rv.centerX + 0.65, -1.85, 0]);
      // F6-15: teras/koridor depan kamar sendiri (interaksi lebih variatif, tidak cuma tengah halaman).
      spots.push([rv.centerX, -2.1, Math.PI]);
      spots.push([rv.centerX + (idx % 2 === 0 ? -0.9 : 0.9), -1.35, idx % 2 === 0 ? Math.PI * 0.2 : -Math.PI * 0.2]);
    } else {
      // Lantai 2: balkon/koridor depan kamar.
      spots.push([rv.centerX + (idx % 2 === 0 ? 0.7 : -0.7), -2.25, 0]);
    }
    if (state.upgrades.dispenser_bersama) {
      spots.push([4.85, -2.55, Math.PI * 0.5]);
    }
    if (state.upgrades.lahan_baru && !badWeather) {
      spots.push(
        [12.4, 4.45, Math.PI * 0.75],
        [13.6, 2.25, Math.PI * 0.45],
        [15.6, 4.1, -Math.PI * 0.7],
        [12.6, -0.35, 0.15]
      );
      if (state.sideBusiness === 'laundry') {
        spots.push([LAUNDRY_LOT.centerX - 1.65, LAUNDRY_LOT.doorZ + 1.2, Math.PI]);
      }
      spots.push([17.55, 2.75, Math.PI / 2]);
    } else if (state.upgrades.lahan_baru && badWeather) {
      // Cuaca buruk: tetap bisa nongkrong di teras laundry/blok B yang terlindung, bukan area terbuka jauh.
      spots.push([11.8, -0.35, Math.PI * 0.5]);
      if (state.sideBusiness === 'laundry') {
        spots.push([LAUNDRY_LOT.centerX - 1.25, LAUNDRY_LOT.doorZ + 0.9, Math.PI]);
      }
    }

    const takenCoords: [number, number][] = [];
    for (let oIdx = 0; oIdx < host.rooms.length; oIdx++) {
      const other = host.rooms[oIdx];
      if (oIdx === idx || !other.tenantRig || !other.tenantRig.group.visible) continue;
      takenCoords.push([other.tenantRig.group.position.x, other.tenantRig.group.position.z]);
      const oWps = other.tenantRoam?.waypoints;
      if (oWps && oWps.length > 0) {
        const last = oWps[oWps.length - 1];
        takenCoords.push([last.x, last.z]);
      }
    }

    const freeSpots = spots.filter(
      (s) =>
        Math.hypot(s[0] - pos.x, s[1] - pos.z) >= 3.2 &&
        !takenCoords.some(([tx, tz]) => Math.hypot(s[0] - tx, s[1] - tz) < 1.8)
    );
    const fallbackFree = spots.filter(
      (s) => !takenCoords.some(([tx, tz]) => Math.hypot(s[0] - tx, s[1] - tz) < 1.8)
    );
    const pool = freeSpots.length > 0 ? freeSpots : fallbackFree.length > 0 ? fallbackFree : spots;
    return pool[Math.floor(Math.random() * pool.length)];
}

function buildToRoomWaypointsForRoam(host: TenantRoamHost, rv: TenantRoamRoomVisual, pos: THREE.Vector3): { x: number; y: number; z: number }[] {
    const wps: { x: number; y: number; z: number }[] = [];
    if (pos.z > 5.9) {
      wps.push({ x: 0.0, y: 0.13, z: 6.85 });
      wps.push({ x: 0.0, y: 0.0, z: 4.35 });
    }
    const startX = wps.length > 0 ? wps[wps.length - 1].x : pos.x;
    const startZ = wps.length > 0 ? wps[wps.length - 1].z : pos.z;
    if (rv.floor === 2) {
      const useLift = host.elevatorGroup.visible && (rv.block === 'B' || Math.random() < 0.7);
      if (useLift) {
        const approachX = startX >= 7.25 ? 11.4 : 2.95;
        host.pushKolamSafeWaypoints(wps, startX, startZ, approachX, 0.55);
        wps.push({ x: approachX, y: 0.0, z: 0.55 });
        wps.push({ x: 7.25, y: 0.0, z: -2.25 });
        wps.push({ x: 7.25, y: 0.16, z: -3.95 });
        wps.push({ x: 7.25, y: host.floor2Y, z: -3.95 });
        wps.push(getSkybridgeJunctionWaypoint(host.floor2Y));
      } else {
        host.pushKolamSafeWaypoints(wps, startX, startZ, -6.82, 2.05);
        wps.push(...getStairwayUpWaypoints(host.floor2Y));
        if (rv.block === 'B') {
          wps.push(getSkybridgeJunctionWaypoint(host.floor2Y));
        }
      }
      wps.push({ x: rv.centerX, y: host.floor2Y, z: -2.22 });
      wps.push({ x: rv.centerX, y: host.floor2Y, z: -5.1 });
    } else {
      const routeVia102 = rv.block === 'A' && rv.centerX < -2.0 && Boolean(host.tamanMewahGroup?.visible);
      const entryX = rv.block === 'B' ? 11.8 : routeVia102 ? 0.0 : rv.centerX;
      const entryZ = rv.block === 'B' ? -0.35 : routeVia102 ? -0.4 : -1.95;
      host.pushKolamSafeWaypoints(wps, startX, startZ, entryX, entryZ);
      if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
      if (routeVia102) {
        wps.push({ x: 0.0, y: 0.0, z: -0.4 });
        wps.push({ x: 0.0, y: 0.08, z: -1.95 });
      }
      wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
      wps.push({ x: rv.centerX, y: 0.14, z: -5.1 });
    }
    return wps;
}


/** Only residents actually standing in the same outdoor space can greet the player. */
export function nearbyCompanion(rooms: readonly TenantRoamRoomVisual[], index: number): number {
  const speaker = rooms[index];
  if (speaker?.tenantRoam?.mode !== 'hangout' || !speaker.tenantRig?.group.visible) return -1;
  const pos = speaker.tenantRig.group.position;
  let closest = -1;
  let limit = 1.9 ** 2;
  for (let i = 0; i < rooms.length; i++) {
    if (i === index) continue;
    const { tenantRig, tenantRoam } = rooms[i];
    if (tenantRoam?.mode !== 'hangout' || !tenantRig?.group.visible) continue;
    const p = tenantRig.group.position;
    if (p.z < -3.2 || Math.abs(pos.y - p.y) > 0.9) continue;
    const distance = (pos.x - p.x) ** 2 + (pos.z - p.z) ** 2;
    if (distance < limit) { closest = i; limit = distance; }
  }
  return closest;
}

export function nearbyResident(rooms: readonly TenantRoamRoomVisual[], player: THREE.Vector3): number {
  if (player.z < -3.2 || player.y > 1) return -1;
  let best = -1;
  let limit = 2.2 ** 2;
  for (let i = 0; i < rooms.length; i++) {
    const { tenantRoam, tenantRig } = rooms[i];
    if (!tenantRig?.group.visible || !tenantRoam ||
        (tenantRoam.mode !== 'hangout' && tenantRoam.mode !== 'walking_out_gate')) continue;
    const p = tenantRig.group.position;
    if (p.z < -3.2 || Math.abs(p.y - player.y) > 0.9) continue;
    const d2 = (p.x - player.x) ** 2 + (p.z - player.z) ** 2;
    if (d2 < limit) {
      best = i;
      limit = d2;
    }
  }
  return best;
}
