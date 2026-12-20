// Pengisi daftar collider per frame untuk PlayerControls: collider statis + kendaraan
// lalu lintas, motor Ojol, tumpukan sampah, & semua aktor ber-rig. Memakai pool
// AABB tetap supaya render loop bebas alokasi.

import type * as THREE from 'three';
import type { AABB, RoomVisuals } from './KosWorld';

interface VisibleRig {
  readonly group: THREE.Object3D;
}

/** Bagian KosWorld yang dibaca oleh pengisi collider. */
export interface ColliderFillHost {
  readonly colliders: AABB[];
  readonly dynamicColliderPool: AABB[];
  readonly trafficVehicles: ReadonlyArray<{
    readonly group: THREE.Object3D;
    readonly halfLen: number;
    readonly laneZ: number;
    readonly halfWidth: number;
  }>;
  readonly ojolScooter: { readonly group: THREE.Object3D } | null;
  readonly trashMeshes: ReadonlyMap<string, THREE.Object3D>;
  readonly departingOjol: { readonly rig: VisibleRig; readonly scooter: { readonly group: THREE.Object3D } | null } | null;
  readonly rooms: ReadonlyArray<RoomVisuals>;
  readonly prospectiveRig: VisibleRig | null;
  readonly staffRig: VisibleRig | null;
  readonly laundryStaffRig: VisibleRig | null;
  readonly pakRtRig: VisibleRig | null;
  readonly nightGuestRig: VisibleRig | null;
  readonly movingInTenant: { readonly rig: VisibleRig } | null;
  readonly ojolRig: VisibleRig | null;
  readonly rivalSomadRig: VisibleRig | null;
  readonly buDewiRig: VisibleRig | null;
  readonly departingProspective: { readonly rig: VisibleRig } | null;
  readonly departingNightGuest: { readonly rig: VisibleRig } | null;
  readonly petCatGroup: THREE.Object3D | null;
  readonly petDogGroup: THREE.Object3D | null;
  readonly streetWalkers: ReadonlyArray<{ readonly rig: VisibleRig }>;
  readonly laundryCustomerVisuals: ReadonlyMap<string, { readonly root: THREE.Object3D }>;
  readonly warungCustomerVisuals: ReadonlyMap<
    string,
    { readonly rig: VisibleRig | null; readonly root: THREE.Object3D }
  >;
  readonly departingWarungCustomers: ReadonlyArray<{ readonly root: THREE.Object3D }>;
  readonly departingLaundryCustomers: ReadonlyArray<{ readonly root: THREE.Object3D }>;
  isInVisibleScene(obj: THREE.Object3D): boolean;
  getActorWorldPos(obj: THREE.Object3D): THREE.Vector3;
}

export function fillAllCollidersFrom(host: ColliderFillHost, out: AABB[]): AABB[] {
  out.length = 0;
  for (let i = 0; i < host.colliders.length; i++) {
    out.push(host.colliders[i]);
  }
  let poolIdx = 0;
  const allocBox = (minX: number, maxX: number, minZ: number, maxZ: number, floor: 1 | 2) => {
    let box = host.dynamicColliderPool[poolIdx];
    if (!box) {
      box = { minX, maxX, minZ, maxZ, floor };
      host.dynamicColliderPool[poolIdx] = box;
    } else {
      box.minX = minX;
      box.maxX = maxX;
      box.minZ = minZ;
      box.maxZ = maxZ;
      box.floor = floor;
    }
    poolIdx++;
    out.push(box);
  };
  for (let i = 0; i < host.trafficVehicles.length; i++) {
    const v = host.trafficVehicles[i];
    if (!v.group.visible) continue;
    allocBox(
      v.group.position.x - v.halfLen,
      v.group.position.x + v.halfLen,
      v.laneZ - v.halfWidth,
      v.laneZ + v.halfWidth,
      1
    );
  }
  // Ojol courier scooter (parked/riding/departing): yaw-aware AABB so the whole bike
  // is solid, not just the center circle — previously the ends could be walked through.
  const pushScooter = (grp: THREE.Object3D) => {
    const yaw = grp.rotation.y;
    const fx = Math.sin(yaw);
    const fz = Math.cos(yaw);
    const ex = Math.abs(fx) * 0.95 + Math.abs(fz) * 0.3;
    const ez = Math.abs(fz) * 0.95 + Math.abs(fx) * 0.3;
    const p = grp.position;
    allocBox(p.x - ex, p.x + ex, p.z - ez, p.z + ez, 1);
  };
  if (host.ojolScooter?.group.visible) pushScooter(host.ojolScooter.group);
  // Active trash piles are solid little heaps you bump into, not walk through.
  for (const grp of host.trashMeshes.values()) {
    if (!grp.visible) continue;
    const p = grp.position;
    allocBox(p.x - 0.4, p.x + 0.4, p.z - 0.4, p.z + 0.4, 1);
  }
  if (host.departingOjol?.scooter?.group.visible) pushScooter(host.departingOjol.scooter.group);
  const pushChar = (pos: THREE.Vector3, visible = true) => {
    if (!visible) return;
    const inDoorway = pos.z > -4.05 && pos.z < -2.85;
    const half = inDoorway ? 0.16 : 0.28;
    allocBox(pos.x - half, pos.x + half, pos.z - half, pos.z + half, pos.y > 1.8 ? 2 : 1);
  };
  for (let i = 0; i < host.rooms.length; i++) {
    const rv = host.rooms[i];
    if (rv.tenantRig && rv.tenantRig.group.visible) {
      pushChar(rv.tenantRig.group.position, true);
    }
  }
  if (host.prospectiveRig && host.prospectiveRig.group.visible) {
    pushChar(host.prospectiveRig.group.position, true);
  }
  if (host.staffRig && host.staffRig.group.visible) {
    pushChar(host.staffRig.group.position, true);
  }
  for (let i = 0; i < host.streetWalkers.length; i++) {
    const w = host.streetWalkers[i];
    pushChar(w.rig.group.position, w.rig.group.visible);
  }
  // Full cast pass-through guard: every other rigged character/group that can stand
  // or walk in the world also blocks the player.
  if (host.laundryStaffRig) pushChar(host.laundryStaffRig.group.position, host.laundryStaffRig.group.visible);
  if (host.pakRtRig) pushChar(host.pakRtRig.group.position, host.pakRtRig.group.visible);
  if (host.nightGuestRig) pushChar(host.nightGuestRig.group.position, host.nightGuestRig.group.visible);
  if (host.movingInTenant) pushChar(host.movingInTenant.rig.group.position, true);
  if (host.ojolRig) pushChar(host.ojolRig.group.position, host.ojolRig.group.visible);
  if (host.departingOjol) pushChar(host.departingOjol.rig.group.position, host.departingOjol.rig.group.visible);
  if (host.rivalSomadRig) pushChar(host.rivalSomadRig.group.position, host.rivalSomadRig.group.visible);
  if (host.buDewiRig) pushChar(host.buDewiRig.group.position, host.buDewiRig.group.visible);
  if (host.departingProspective) pushChar(host.departingProspective.rig.group.position, host.departingProspective.rig.group.visible);
  if (host.departingNightGuest) pushChar(host.departingNightGuest.rig.group.position, host.departingNightGuest.rig.group.visible);
  if (host.petCatGroup) pushChar(host.petCatGroup.position, host.petCatGroup.visible);
  if (host.petDogGroup) pushChar(host.petDogGroup.position, host.petDogGroup.visible);
  const pushObjChar = (obj: THREE.Object3D | null | undefined) => {
    if (!obj || !host.isInVisibleScene(obj)) return;
    pushChar(host.getActorWorldPos(obj), true);
  };
  for (const vis of host.laundryCustomerVisuals.values()) {
    pushObjChar(vis.root);
  }
  for (const vis of host.warungCustomerVisuals.values()) {
    pushObjChar(vis.rig?.group ?? vis.root);
  }
  for (const dep of host.departingWarungCustomers) pushObjChar(dep.root);
  for (const dep of host.departingLaundryCustomers) pushObjChar(dep.root);
  return out;
}
