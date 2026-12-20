// Pintu kamar, kamar mandi, & pintu laundry menutup otomatis setelah Juragan
// menjauh — mengingat pintu mana yang sudah dilewati. Dipisah dari main.ts.

import type { GameState } from '../types';
import { getRoomCenterX } from '../game/tenant/tenantSchedule';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds';

/** Bagian JuraganKosGame yang dibaca & ditulis penutup pintu otomatis. */
export interface AutoCloseDoorsHost {
  readonly state: GameState;
  readonly playerPos: { readonly x: number; readonly y: number; readonly z: number };
  readonly passedDoors: Set<string>;
  onDoorClosed(): void;
}

export function updateAutoCloseDoorsState(host: AutoCloseDoorsHost): void {
  const px = host.playerPos.x;
  const py = host.playerPos.y;
  const pz = host.playerPos.z;
  const playerFloor: 1 | 2 = py > 1.8 ? 2 : 1;
  let anyClosed = false;

  const rooms = host.state.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const room = rooms[i];
    const floor: 1 | 2 = room.floor === 2 ? 2 : 1;
    if (room.doorOpen) {
      const key = `room_${i}`;
      const cx = getRoomCenterX(i);
      const dist = playerFloor === floor ? Math.hypot(px - cx, pz - -2.4) : 99;
      if (dist < 1.25) {
        host.passedDoors.add(key);
      } else if ((host.passedDoors.has(key) && dist > 1.55) || dist > 3.6) {
        host.passedDoors.delete(key);
        room.doorOpen = false;
        room.invitedIn = false;
        anyClosed = true;
      }
    } else if (host.passedDoors.size > 0) {
      host.passedDoors.delete(`room_${i}`);
    }

    if (room.bathDoorOpen) {
      const key = `bath_${i}`;
      const cx = getRoomCenterX(i);
      const dist = playerFloor === floor ? Math.hypot(px - cx, pz - -8.15) : 99;
      if (dist < 1.25) {
        host.passedDoors.add(key);
      } else if ((host.passedDoors.has(key) && dist > 1.55) || dist > 3.6) {
        host.passedDoors.delete(key);
        room.bathDoorOpen = false;
        anyClosed = true;
      }
    } else if (host.passedDoors.size > 0) {
      host.passedDoors.delete(`bath_${i}`);
    }
  }

  const laundry = host.state.laundry;
  if (laundry?.doorOpen) {
    const activeLot = host.state.upgrades.laundry_mewah ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
    const doorCx = (activeLot.doorMinX + activeLot.doorMaxX) * 0.5;
    const dist = playerFloor === 1 ? Math.hypot(px - doorCx, pz - activeLot.doorZ) : 99;
    if (dist < 1.35) {
      host.passedDoors.add('laundry_door');
    } else if ((host.passedDoors.has('laundry_door') && dist > 1.75) || dist > 4.2) {
      host.passedDoors.delete('laundry_door');
      laundry.doorOpen = false;
      anyClosed = true;
    }
  } else if (host.passedDoors.size > 0) {
    host.passedDoors.delete('laundry_door');
  }

  if (anyClosed) {
    host.onDoorClosed();
  }
}
