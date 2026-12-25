// Pemisahan anti-tumpuk antar-NPC lantai 1 (penghuni, staf, tamu, Ojol, warga
// trotoar, Bu Dewi) dengan pool slot tetap supaya render loop bebas alokasi.
// Pemain tidak ikut karena tidak boleh menggeser NPC. Dipisah dari KosWorld.

import type * as THREE from 'three';
import type { RoomVisuals } from './KosWorld';
import { clampFrontSidewalkZ } from './walkArea.ts';

interface OutdoorRig {
  readonly group: THREE.Object3D;
}

interface RivalRig extends OutdoorRig {
  readonly isWalking: boolean;
}

/** Bagian KosWorld yang dibaca & ditulis pemisahan NPC luar. */
export interface OutdoorSeparationHost {
  outdoorRigCount: number;
  readonly outdoorRigPool: Array<{ pos: THREE.Vector3; movable: boolean }>;
  readonly rooms: ReadonlyArray<RoomVisuals>;
  readonly prospectiveRig: OutdoorRig | null;
  readonly staffRig: OutdoorRig | null;
  readonly laundryStaffRig: OutdoorRig | null;
  readonly pakRtRig: OutdoorRig | null;
  readonly nightGuestRig: OutdoorRig | null;
  readonly movingInTenant: { readonly rig: OutdoorRig } | null;
  readonly departingProspective: { readonly rig: OutdoorRig } | null;
  readonly departingNightGuest: { readonly rig: OutdoorRig } | null;
  readonly ojolRig: OutdoorRig | null;
  readonly departingOjol: { readonly rig: OutdoorRig } | null;
  readonly rivalSomadRig: RivalRig | null;
  readonly buDewiRig: OutdoorRig | null;
  readonly buDewiWalkState: string;
  readonly streetWalkers: ReadonlyArray<{ readonly rig: OutdoorRig; readonly pecelPhase: string }>;
}

function pushOutdoorRig(host: OutdoorSeparationHost, pos: THREE.Vector3, movable: boolean): void {
  const idx = host.outdoorRigCount++;
  let slot = host.outdoorRigPool[idx];
  if (!slot) {
    slot = { pos, movable };
    host.outdoorRigPool[idx] = slot;
  } else {
    slot.pos = pos;
    slot.movable = movable;
  }
}

export function updateOutdoorSeparationState(host: OutdoorSeparationHost): void {
  // Live anti-stacking separation pass untuk semua NPC lantai 1 (penghuni, staf, tamu, ojol, warga trotoar, pelanggan).
  // Pemain TIDAK ikut di sini karena pemain tidak boleh mendorong/menggeser NPC.
  host.outdoorRigCount = 0;
  for (let idx = 0; idx < host.rooms.length; idx++) {
    const rv = host.rooms[idx];
    if (
      rv.tenantRig &&
      rv.tenantRig.group.visible &&
      rv.tenantRig.group.position.y < 0.15 &&
      rv.tenantRig.group.position.z > -2.6 &&
      !(rv.tenantRig.group.position.x < -5.85 && rv.tenantRig.group.position.z < 2.25)
    ) {
      const isSeated = Boolean(
        rv.tenantRig.isSitting ||
          (rv.tenantRoam?.sitAtHangout && rv.tenantRoam.benchSeat && rv.tenantRoam.mode === 'hangout')
      );
      pushOutdoorRig(host, rv.tenantRig.group.position, !isSeated);
    }
  }
  if (host.prospectiveRig && host.prospectiveRig.group.visible) {
    pushOutdoorRig(host, host.prospectiveRig.group.position, false);
  }
  if (host.staffRig && host.staffRig.group.visible && host.staffRig.group.position.y < 0.5) {
    pushOutdoorRig(host, host.staffRig.group.position, true);
  }
  if (host.laundryStaffRig && host.laundryStaffRig.group.visible) {
    pushOutdoorRig(host, host.laundryStaffRig.group.position, false);
  }
  if (host.pakRtRig && host.pakRtRig.group.visible) {
    pushOutdoorRig(host, host.pakRtRig.group.position, false);
  }
  if (host.nightGuestRig && host.nightGuestRig.group.visible && host.nightGuestRig.group.position.y < 0.5) {
    pushOutdoorRig(host, host.nightGuestRig.group.position, true);
  }
  if (host.movingInTenant && host.movingInTenant.rig.group.visible && host.movingInTenant.rig.group.position.y < 0.5) {
    pushOutdoorRig(host, host.movingInTenant.rig.group.position, true);
  }
  if (host.departingProspective && host.departingProspective.rig.group.visible) {
    pushOutdoorRig(host, host.departingProspective.rig.group.position, true);
  }
  if (host.departingNightGuest && host.departingNightGuest.rig.group.visible && host.departingNightGuest.rig.group.position.y < 0.5) {
    pushOutdoorRig(host, host.departingNightGuest.rig.group.position, true);
  }
  if (host.ojolRig && host.ojolRig.group.visible) {
    pushOutdoorRig(host, host.ojolRig.group.position, false);
  }
  if (host.departingOjol && host.departingOjol.rig.group.visible) {
    pushOutdoorRig(host, host.departingOjol.rig.group.position, true);
  }
  if (host.rivalSomadRig && host.rivalSomadRig.group.visible) {
    pushOutdoorRig(host, host.rivalSomadRig.group.position, host.rivalSomadRig.isWalking);
  }
  if (host.buDewiRig && host.buDewiRig.group.visible) {
    pushOutdoorRig(host, host.buDewiRig.group.position, host.buDewiWalkState !== 'present');
  }
  for (let i = 0; i < host.streetWalkers.length; i++) {
    const w = host.streetWalkers[i];
    if (w.rig.group.visible) {
      pushOutdoorRig(host, w.rig.group.position, w.pecelPhase === 'walk');
    }
  }
  // Catatan: pelanggan Laundry & Warung berada di ruang koordinat lokal `sideBusinessGroup`,
  // jadi tidak boleh dicampur ke pool koordinat dunia ini (menghindari dorongan hantu & deadlock di depan kasir).

  const minSep = 0.78;
  const count = host.outdoorRigCount;
  for (let i = 0; i < count; i++) {
    const a = host.outdoorRigPool[i];
    for (let j = i + 1; j < count; j++) {
      const b = host.outdoorRigPool[j];
      if (!a.movable && !b.movable) continue;
      if (Math.abs(a.pos.y - b.pos.y) > 0.6) continue;
      let dx = b.pos.x - a.pos.x;
      let dz = b.pos.z - a.pos.z;
      let dist = Math.hypot(dx, dz);
      if (dist < minSep) {
        if (dist < 0.001) {
          dx = 0.7;
          dz = 0.7;
          dist = 1;
        }
        const push = (minSep - dist) * 0.54;
        const ux = dx / dist;
        const uz = dz / dist;
        // Tambah geseran lateral ke kanan agar 2 NPC yang papasan adu kepala selalu saling minggir, tidak deadlock.
        const lx = -uz * push * 0.42;
        const lz = ux * push * 0.42;
        const nx = ux * push;
        const nz = uz * push;
        if (a.movable && b.movable) {
          a.pos.x -= nx - lx;
          a.pos.z -= nz - lz;
          b.pos.x += nx + lx;
          b.pos.z += nz + lz;
        } else if (a.movable) {
          a.pos.x -= nx * 1.45 - lx * 1.35;
          a.pos.z -= nz * 1.45 - lz * 1.35;
        } else if (b.movable) {
          b.pos.x += nx * 1.45 + lx * 1.35;
          b.pos.z += nz * 1.45 + lz * 1.35;
        }
      }
    }
  }
  // Pemisahan anti-tumpuk tidak boleh mendorong aktor menembus pagar "TANAH DIJUAL"/tembok halaman:
  // aktor yang berada di trotoar depan dijaga tetap di jalur trotoarnya.
  for (let i = 0; i < count; i++) {
    const slot = host.outdoorRigPool[i];
    if (!slot.movable) continue;
    slot.pos.z = clampFrontSidewalkZ(slot.pos.x, slot.pos.z);
  }
}
