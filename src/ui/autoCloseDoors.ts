// Pintu kamar, kamar mandi, & pintu laundry membuka otomatis saat Juragan
// mendekat (tetap menghormati privasi penghuni) dan menutup lagi saat menjauh.

import type { GameState } from '../types.ts';
import { getRoomCenterX } from '../game/tenant/tenantSchedule.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds.ts';

/** Bagian JuraganKosGame yang dibaca & ditulis pengatur pintu otomatis. */
export interface AutoCloseDoorsHost {
  readonly state: GameState;
  readonly playerPos: { readonly x: number; readonly y: number; readonly z: number };
  readonly passedDoors: Set<string>;
  onDoorOpened?(): void;
  onDoorClosed(): void;
}

// Cache string key per indeks kamar supaya pemanggilan tiap frame bebas alokasi string baru.
const ROOM_DOOR_KEYS: (string | undefined)[] = [];
const BATH_DOOR_KEYS: (string | undefined)[] = [];

function roomDoorKey(index: number): string {
  let key = ROOM_DOOR_KEYS[index];
  if (key === undefined) {
    key = `room_${index}`;
    ROOM_DOOR_KEYS[index] = key;
  }
  return key;
}

function bathDoorKey(index: number): string {
  let key = BATH_DOOR_KEYS[index];
  if (key === undefined) {
    key = `bath_${index}`;
    BATH_DOOR_KEYS[index] = key;
  }
  return key;
}

function distanceSquared(dx: number, dz: number): number {
  return dx * dx + dz * dz;
}

export function updateAutoCloseDoorsState(host: AutoCloseDoorsHost): void {
  const px = host.playerPos.x;
  const py = host.playerPos.y;
  const pz = host.playerPos.z;
  const playerFloor: 1 | 2 = py > 1.8 ? 2 : 1;
  let anyOpened = false;
  let anyClosed = false;

  const rooms = host.state.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const floor: 1 | 2 = room.floor === 2 ? 2 : 1;
    const cx = getRoomCenterX(i);
    const sameFloor = playerFloor === floor;
    // Pintu kamar berada di z = -3.50; jarak diukur langsung ke kusen agar responsif dari luar maupun dalam kamar.
    const roomDoorDist = sameFloor ? distanceSquared(px - cx, pz - -3.5) : Infinity;
    const roomKey = roomDoorKey(i);

    if (room.doorOpen) {
      if (roomDoorDist < 1.25 * 1.25) {
        host.passedDoors.add(roomKey);
      } else if ((host.passedDoors.has(roomKey) && roomDoorDist > 1.75 * 1.75) || roomDoorDist > 3.6 * 3.6) {
        host.passedDoors.delete(roomKey);
        room.doorOpen = false;
        room.invitedIn = false;
        anyClosed = true;
      }
    } else {
      if (host.passedDoors.size > 0) {
        host.passedDoors.delete(roomKey);
      }
      // Auto-open saat mendekati kusen: selalu buka bila dari dalam kamar (keluar), kamar kosong, atau sudah diizinkan masuk.
      const insideRoom = pz < -3.55;
      const canAutoOpen = insideRoom || !room.tenant || Boolean(room.invitedIn);
      if (canAutoOpen && roomDoorDist < 1.35 * 1.35) {
        room.doorOpen = true;
        host.passedDoors.add(roomKey);
        anyOpened = true;
      }
    }

    // Pintu kamar mandi berada di z = -8.15 (Blok A) atau z = -9.35 (Blok B), dengan pusat bukaan di cx + 0.36.
    const bathDoorZ = room.block === 'B' ? -9.35 : -8.15;
    const bathDoorX = cx + 0.36;
    const bathDoorDist = sameFloor ? distanceSquared(px - bathDoorX, pz - bathDoorZ) : Infinity;
    const bathKey = bathDoorKey(i);
    if (room.bathDoorOpen) {
      if (bathDoorDist < 1.25 * 1.25) {
        host.passedDoors.add(bathKey);
      } else if ((host.passedDoors.has(bathKey) && bathDoorDist > 1.65 * 1.65) || bathDoorDist > 3.6 * 3.6) {
        host.passedDoors.delete(bathKey);
        room.bathDoorOpen = false;
        anyClosed = true;
      }
    } else {
      if (host.passedDoors.size > 0) {
        host.passedDoors.delete(bathKey);
      }
      const insideBath = pz < bathDoorZ - 0.1;
      const canAutoOpenBath = insideBath || !room.tenant || Boolean(room.invitedIn);
      if (canAutoOpenBath && bathDoorDist < 1.15 * 1.15) {
        room.bathDoorOpen = true;
        host.passedDoors.add(bathKey);
        anyOpened = true;
      }
    }
  }

  const laundry = host.state.laundry;
  const hasLaundry = Boolean(host.state.upgrades.lahan_baru && host.state.sideBusiness === 'laundry' && laundry);
  if (hasLaundry && laundry) {
    const activeLot = host.state.upgrades.laundry_mewah ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
    const doorCx = (activeLot.doorMinX + activeLot.doorMaxX) * 0.5;
    const dist = playerFloor === 1 ? distanceSquared(px - doorCx, pz - activeLot.doorZ) : Infinity;
    if (laundry.doorOpen) {
      if (dist < 1.35 * 1.35) {
        host.passedDoors.add('laundry_door');
      } else if ((host.passedDoors.has('laundry_door') && dist > 1.85 * 1.85) || dist > 4.2 * 4.2) {
        host.passedDoors.delete('laundry_door');
        laundry.doorOpen = false;
        anyClosed = true;
      }
    } else {
      if (host.passedDoors.size > 0) {
        host.passedDoors.delete('laundry_door');
      }
      // Jarak buka otomatis < 0.85m agar saat pemain keluar lewat tombol interaksi
      // (yang menempatkan pemain di ±0.95m / ±1.25m dari kusen) pintu tidak langsung terbuka ulang.
      if (dist < 0.85 * 0.85) {
        laundry.doorOpen = true;
        host.passedDoors.add('laundry_door');
        anyOpened = true;
      }
    }
  } else if (host.passedDoors.size > 0) {
    host.passedDoors.delete('laundry_door');
  }

  if (anyOpened) {
    host.onDoorOpened?.();
  }
  if (anyClosed) {
    host.onDoorClosed();
  }
}
