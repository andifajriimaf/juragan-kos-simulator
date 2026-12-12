import * as THREE from 'three';
import type { GameState, RoomState } from '../types';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { computeSideDetour, findFreeBenchSeat, getYardBenchSeats, isBenchSeatTaken } from './tenantRoam';
import { LAUNDRY_LOT } from './laundryBounds';
import { getSkybridgeJunctionWaypoint, getStairwayUpWaypoints } from './tenantWaypoints';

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
  bestDist?: number;
  stuckCount?: number;
  /** Seconds spent heading to the current waypoint; watchdog abandons unreachable targets (orbiting NPCs never trip stuck detection). */
  wpTime?: number;
}

export interface TenantRoamRoomVisual {
  readonly floor: 1 | 2;
  readonly block: 'A' | 'B';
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

  if (roam.mode === 'hangout' || roam.mode === 'in_room_brief' || roam.mode === 'away_outside') {
    updateRoamIdleMode(host, rv, idx, rState, state, dt, rig, roam, pos);
  } else {
    updateRoamWalking(host, rv, idx, rState, state, dt, rig, roam, pos);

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
    const atBenchSeat =
      roam.mode === 'hangout' &&
      Boolean(roam.sitAtHangout && roam.benchSeat) &&
      Math.hypot(pos.x - roam.benchSeat![0], pos.z - roam.benchSeat![1]) < 0.45;
    rig.setSitting(atBenchSeat);
    roam.timer -= dt;
    if (roam.mode === 'hangout') {
      let diff = roam.faceYaw - rig.group.rotation.y;
      while (diff > Math.PI) diff -= Math.PI * 2;
      while (diff < -Math.PI) diff += Math.PI * 2;
      rig.group.rotation.y += diff * Math.min(1, dt * 4);
      if (Math.random() < dt * 0.22) {
        rig.playGesture?.(atBenchSeat ? 'nod' : Math.random() < 0.55 ? 'nod' : 'wave', 1.25);
      }
    }
    if (roam.timer <= 0) {
      if (roam.mode === 'hangout') {
        const benchSeats = getYardBenchSeats(Boolean(state.upgrades.kolam_mewah));
        const occupiedSeats = host.collectOccupiedBenchSeats(idx, true);
        const freeBench = findFreeBenchSeat(benchSeats, occupiedSeats);
        const roll = Math.random();
        const facilitySpots: [number, number, number][] = [];
        if (state.upgrades.lahan_baru && state.sideBusiness === 'laundry') {
          facilitySpots.push([LAUNDRY_LOT.centerX - 1.65, LAUNDRY_LOT.doorZ + 1.2, Math.PI]);
        }
        if (state.yardDecor?.gazebo_taman) {
          facilitySpots.push([-3.55, 2.8, -Math.PI * 0.5]);
        }
        if (roll < 0.3) {
          roam.mode = 'walking_out_gate';
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          const exitSideX = Math.random() < 0.5 ? -8.5 : 8.5;
          const wps: { x: number; y: number; z: number }[] = [];
          host.pushKolamSafeWaypoints(wps, pos.x, pos.z, 0.0, 4.35);
          wps.push({ x: 0.0, y: 0.0, z: 4.35 });
          wps.push({ x: 0.0, y: 0.0, z: 7.2 });
          wps.push({ x: exitSideX, y: 0.0, z: 7.6 });
          roam.waypoints = wps;
          roam.wpIdx = 0;
        } else if (!atBenchSeat && freeBench && roll < 0.52) {
          roam.mode = 'returning_yard';
          roam.faceYaw = freeBench[2];
          roam.benchSeat = freeBench;
          roam.sitAtHangout = true;
          const wps: { x: number; y: number; z: number }[] = [];
          host.pushKolamSafeWaypoints(wps, pos.x, pos.z, freeBench[0], freeBench[1]);
          wps.push({ x: freeBench[0], y: 0.0, z: freeBench[1] });
          roam.waypoints = wps;
          roam.wpIdx = 0;
        } else if (facilitySpots.length > 0 && roll < 0.7) {
          const fSpot = facilitySpots[Math.floor(Math.random() * facilitySpots.length)];
          roam.mode = 'returning_yard';
          roam.faceYaw = fSpot[2];
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          const wps: { x: number; y: number; z: number }[] = [];
          host.pushKolamSafeWaypoints(wps, pos.x, pos.z, fSpot[0], fSpot[1]);
          wps.push({ x: fSpot[0], y: 0.0, z: fSpot[1] });
          roam.waypoints = wps;
          roam.wpIdx = 0;
        } else if (roll < 0.88) {
          roam.mode = 'walking_to_room';
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          roam.waypoints = buildToRoomWaypointsForRoam(host, rv, pos);
          roam.wpIdx = 0;
        } else {
          const spot = pickYardSpotForRoam(host, idx, pos, state);
          roam.mode = 'returning_yard';
          roam.faceYaw = spot[2];
          roam.benchSeat = undefined;
          roam.sitAtHangout = false;
          const wps: { x: number; y: number; z: number }[] = [];
          host.pushKolamSafeWaypoints(wps, pos.x, pos.z, spot[0], spot[1]);
          wps.push({ x: spot[0], y: 0.0, z: spot[1] });
          roam.waypoints = wps;
          roam.wpIdx = 0;
        }
      } else if (roam.mode === 'in_room_brief') {
        const spot = pickYardSpotForRoam(host, idx, pos, state);
        roam.mode = 'returning_yard';
        roam.faceYaw = spot[2];
        roam.waypoints = host.buildExitRoomWaypoints(rv, spot);
        roam.wpIdx = 0;
      } else if (roam.mode === 'away_outside') {
        const spot = pickYardSpotForRoam(host, idx, pos, state);
        roam.mode = 'returning_yard';
        roam.faceYaw = spot[2];
        const wps: { x: number; y: number; z: number }[] = [
          { x: 0.0, y: 0.0, z: 6.95 },
          { x: 0.0, y: 0.0, z: 4.35 },
        ];
        host.pushKolamSafeWaypoints(wps, 0.0, 4.35, spot[0], spot[1]);
        wps.push({ x: spot[0], y: 0.0, z: spot[1] });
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
      const dist3 = Math.hypot(dx, dy, dz);
      const speed = 1.48;
      if (dist3 > 0.12) {
        moveRoamTowardWaypoint(host, idx, state, dt, rig, roam, pos, wp);

      } else {
        pos.set(wp.x, wp.y, wp.z);
        roam.wpIdx += 1;
        roam.stuckSec = 0;
        roam.bestDist = undefined;
        roam.stuckCount = 0;
        roam.wpTime = 0;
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
            } else {
              const chilling = !rState?.invitedIn;
              rig.setSitting(chilling);
              rig.group.position.set(
                rv.centerX - (chilling ? 0.62 : 0.25),
                rv.baseY + (chilling ? 0.14 : 0.08),
                chilling ? bedZ + 0.35 : -5.1
              );
              rig.group.rotation.set(0, chilling ? Math.PI * 0.45 : 0, 0);
            }
          } else if (roam.mode === 'walking_to_room') {
            roam.mode = 'in_room_brief';
            roam.timer = 12 + Math.random() * 8;
          } else if (roam.mode === 'walking_out_gate' && roam.returningForActivity === 'out') {
            if (roam.doorAutoClose) {
              rv.door.targetAngle = rState?.doorOpen ? Math.PI * 0.55 : 0;
            }
            rv.tenantRoam = undefined;
            rig.group.visible = false;
          } else if (roam.mode === 'walking_out_gate') {
            roam.mode = 'away_outside';
            roam.timer = 18 + Math.random() * 14;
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
                host.pushKolamSafeWaypoints(wps, pos.x, pos.z, altSeat[0], altSeat[1]);
                wps.push({ x: altSeat[0], y: 0.0, z: altSeat[1] });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              } else {
                const fresh = pickYardSpotForRoam(host, idx, pos, state);
                roam.mode = 'returning_yard';
                roam.faceYaw = fresh[2];
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const wps: { x: number; y: number; z: number }[] = [];
                host.pushKolamSafeWaypoints(wps, pos.x, pos.z, fresh[0], fresh[1]);
                wps.push({ x: fresh[0], y: 0.0, z: fresh[1] });
                roam.waypoints = wps;
                roam.wpIdx = 0;
              }
            } else {
              roam.mode = 'hangout';
              roam.timer = 14 + Math.random() * 8;
            }
          } else {
            roam.mode = 'hangout';
            roam.timer = 10 + Math.random() * 7;
          }
        }
      }
    }
}

function moveRoamTowardWaypoint(host: TenantRoamHost, idx: number, state: GameState, dt: number, rig: AnimatedFbxCharacter, roam: TenantRoamState, pos: THREE.Vector3, wp: { x: number; y: number; z: number }): void {
    const dx = wp.x - pos.x;
    const dy = wp.y - pos.y;
    const dz = wp.z - pos.z;
    const dist3 = Math.hypot(dx, dy, dz);
    const speed = 1.48;
        // Watchdog: an NPC orbiting an obstacle keeps "moving", so stuck detection may
        // never fire. Abandon any waypoint not reached within 6s regardless of progress.
        roam.wpTime = (roam.wpTime ?? 0) + dt;
        if (roam.wpTime > 6) {
          roam.wpTime = 0;
          roam.stuckSec = 0;
          roam.bestDist = undefined;
          roam.stuckCount = 0;
          if (roam.mode === 'returning_yard') {
            const fresh = pickYardSpotForRoam(host, idx, pos, state);
            roam.faceYaw = fresh[2];
            roam.benchSeat = undefined;
            roam.sitAtHangout = false;
            const wps: { x: number; y: number; z: number }[] = [{ x: pos.x, y: pos.y, z: pos.z }];
            host.pushKolamSafeWaypoints(wps, pos.x, pos.z, fresh[0], fresh[1]);
            wps.push({ x: fresh[0], y: 0.0, z: fresh[1] });
            roam.waypoints = wps;
            roam.wpIdx = 1;
          } else if (roam.wpIdx < roam.waypoints.length - 1) {
            roam.wpIdx += 1;
          } else {
            pos.set(wp.x, wp.y, wp.z);
          }
          return;
        }
        const step = Math.min(dist3, speed * dt);
        const horiz = Math.hypot(dx, dz);
        if (horiz > 0.04) {
          const prevX = pos.x;
          const prevZ = pos.z;
          const nearLiftShaft =
            host.elevatorGroup.visible && Math.abs(pos.x - 7.25) < 1.15 && (pos.z < -2.35 || wp.z < -2.35);
          const onStairsOrBalcony = pos.y > 0.2 || wp.y > 0.2 || nearLiftShaft;
          const { dirX, dirZ } = onStairsOrBalcony
            ? { dirX: dx / horiz, dirZ: dz / horiz }
            : host.steerAroundActors(rig.group, pos, dx, dz, state, Boolean(roam.benchSeat));
          const horizStep = (horiz / dist3) * step;
          pos.x += dirX * horizStep;
          pos.z += dirZ * horizStep;
          pos.y += (dy / dist3) * step;
          if (!onStairsOrBalcony) {
            host.resolveNpcColliderPushout(pos, state, Boolean(roam.benchSeat));
          }
          const moved = Math.hypot(pos.x - prevX, pos.z - prevZ);
          const newDist3 = Math.hypot(wp.x - pos.x, wp.y - pos.y, wp.z - pos.z);
          if (roam.bestDist === undefined || newDist3 < roam.bestDist - 0.06) {
            roam.bestDist = newDist3;
            roam.stuckSec = 0;
          } else if (!onStairsOrBalcony && (moved < horizStep * 0.35 || newDist3 >= roam.bestDist - 0.03)) {
            roam.stuckSec = (roam.stuckSec ?? 0) + dt;
            if (roam.stuckSec > 0.5) {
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
              if (roam.mode === 'returning_yard' && roam.stuckCount >= 2) {
                // Give up on this yard target (e.g. a spot pocketed behind a bench) and pick a
                // fresh one BEFORE spatial detours — otherwise the same detour repeats forever
                // and the NPC orbits/spins in place behind the obstacle.
                const fresh = pickYardSpotForRoam(host, idx, pos, state);
                roam.faceYaw = fresh[2];
                roam.benchSeat = undefined;
                roam.sitAtHangout = false;
                const wps: { x: number; y: number; z: number }[] = [{ x: pos.x, y: pos.y, z: pos.z }];
                host.pushKolamSafeWaypoints(wps, pos.x, pos.z, fresh[0], fresh[1]);
                wps.push({ x: fresh[0], y: 0.0, z: fresh[1] });
                roam.waypoints = wps;
                roam.wpIdx = 1;
                roam.stuckCount = 0;
              } else if (roam.stuckCount >= 3 && roam.wpIdx < roam.waypoints.length - 1) {
                roam.wpIdx += 1;
                roam.stuckCount = 0;
              } else if (pos.y < 1.8 && pos.z < -0.6 && pos.x > 3.6 && pos.x < 9.2) {
                roam.waypoints.splice(roam.wpIdx, 0, { x: pos.x < 6.5 ? 2.8 : 11.4, y: 0.0, z: 0.65 });
              } else if (host.kolamMewahGroup.visible && pos.y < 1.8 && pos.x > 3.9 && pos.x < 11.0 && pos.z > -0.7 && pos.z < 4.0) {
                const escZ = pos.z < 1.65 ? -1.15 : 4.45;
                const escX = pos.x < 5.6 ? 3.75 : pos.x > 9.3 ? 11.15 : pos.x;
                roam.waypoints.splice(roam.wpIdx, 0, { x: escX, y: 0.0, z: escZ });
              } else if (pos.y < 1.8 && pos.x < -2.6 && pos.z > 2.6) {
                roam.waypoints.splice(roam.wpIdx, 0, { x: -2.2, y: 0.0, z: 2.2 });
              } else {
                const detour = computeSideDetour(pos.x, pos.z, dx, dz, turnSign, 1.65, Boolean(state.upgrades.lahan_baru));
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

function pickYardSpotForRoam(host: TenantRoamHost, idx: number, pos: THREE.Vector3, state: GameState): [number, number, number] {
    const spots: [number, number, number][] = [
      [2.4, 0.3, Math.PI * 0.35],
      [2.8, 3.85, -Math.PI * 0.65],
      [-1.85, 0.45, Math.PI * 0.25],
      [-3.4, 0.55, -Math.PI * 0.25],
      [-3.3, 3.15, Math.PI * 0.75],
      [1.6, 4.55, Math.PI],
      [-5.2, 0.2, Math.PI * 0.2],
      [3.15, -0.45, Math.PI * 0.4],
    ];
    if (state.upgrades.lahan_baru) {
      spots.push(
        [12.4, 4.45, Math.PI * 0.75],
        [13.6, 2.25, Math.PI * 0.45],
        [15.6, 4.1, -Math.PI * 0.7],
        [12.6, -0.35, 0.15],
        [15.2, 0.6, -Math.PI * 0.35],
        [7.45, 4.65, Math.PI]
      );
      if (state.sideBusiness === 'laundry') {
        spots.push([LAUNDRY_LOT.centerX - 1.65, LAUNDRY_LOT.doorZ + 1.2, Math.PI]);
      }
    }
    if (state.yardDecor?.gazebo_taman) {
      spots.push([-3.55, 2.8, -Math.PI * 0.5]);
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
    if (rv.floor === 2) {
      const useLift = host.elevatorGroup.visible && (rv.block === 'B' || Math.random() < 0.7);
      if (useLift) {
        const approachX = pos.x >= 7.25 ? 11.4 : 2.95;
        host.pushKolamSafeWaypoints(wps, pos.x, pos.z, approachX, 0.55);
        wps.push({ x: approachX, y: 0.0, z: 0.55 });
        wps.push({ x: 7.25, y: 0.0, z: -2.25 });
        wps.push({ x: 7.25, y: 0.16, z: -3.95 });
        wps.push({ x: 7.25, y: host.floor2Y, z: -3.95 });
        wps.push(getSkybridgeJunctionWaypoint(host.floor2Y));
      } else {
        host.pushKolamSafeWaypoints(wps, pos.x, pos.z, -6.82, 2.05);
        wps.push(...getStairwayUpWaypoints(host.floor2Y));
        if (rv.block === 'B') {
          wps.push(getSkybridgeJunctionWaypoint(host.floor2Y));
        }
      }
      wps.push({ x: rv.centerX, y: host.floor2Y, z: -2.22 });
      wps.push({ x: rv.centerX, y: host.floor2Y, z: -5.1 });
    } else {
      const entryX = rv.block === 'B' ? 11.8 : rv.centerX;
      const entryZ = rv.block === 'B' ? -0.35 : -1.95;
      host.pushKolamSafeWaypoints(wps, pos.x, pos.z, entryX, entryZ);
      if (rv.block === 'B') wps.push({ x: 11.8, y: 0.0, z: -0.35 });
      wps.push({ x: rv.centerX, y: 0.08, z: -1.95 });
      wps.push({ x: rv.centerX, y: 0.14, z: -5.1 });
    }
    return wps;
}

