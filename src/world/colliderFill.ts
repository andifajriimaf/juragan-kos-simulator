import { bindStaticColliderPrefix } from './staticColliderIndex.ts';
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

// Penambah collider dinamis memakai scratch modul supaya pemanggilan tiap frame bebas closure/objek baru.
const dynamicFillScratch = { poolIdx: 0 };

const staticPrefixes = new WeakMap<AABB[], { source: readonly AABB[]; count: number }>();

/** The caller owns this scratch array exclusively. Kos static bounds are append-only;
 * preserve their prefix and truncate only the previous frame's dynamic objects. */
export function retainStaticColliderPrefix(source: readonly AABB[], out: AABB[]): void {
  const previous = staticPrefixes.get(out);
  const count = source.length;
  if (!previous || previous.source !== source || previous.count !== count || out.length < count ||
      (count > 0 && (out[0] !== source[0] || out[count - 1] !== source[count - 1]))) {
    out.length = 0;
    for (let i = 0; i < count; i++) out.push(source[i]);
    staticPrefixes.set(out, { source, count });
    bindStaticColliderPrefix(source, out);
  } else {
    out.length = count;
  }
}

function allocBox(
  host: ColliderFillHost,
  out: AABB[],
  minX: number,
  maxX: number,
  minZ: number,
  maxZ: number,
  floor: 1 | 2
): void {
  const poolIdx = dynamicFillScratch.poolIdx++;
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
  out.push(box);
}

function pushScooterBox(host: ColliderFillHost, out: AABB[], grp: THREE.Object3D): void {
  const yaw = grp.rotation.y;
  const fx = Math.sin(yaw);
  const fz = Math.cos(yaw);
  const ex = Math.abs(fx) * 0.95 + Math.abs(fz) * 0.3;
  const ez = Math.abs(fz) * 0.95 + Math.abs(fx) * 0.3;
  const p = grp.position;
  allocBox(host, out, p.x - ex, p.x + ex, p.z - ez, p.z + ez, 1);
}

function pushCharBox(
  host: ColliderFillHost,
  out: AABB[],
  pos: THREE.Vector3,
  visible = true
): void {
  if (!visible) return;
  const inDoorway = pos.z > -4.05 && pos.z < -2.85;
  const half = inDoorway ? 0.16 : 0.28;
  allocBox(host, out, pos.x - half, pos.x + half, pos.z - half, pos.z + half, pos.y > 1.8 ? 2 : 1);
}

function pushObjCharBox(
  host: ColliderFillHost,
  out: AABB[],
  obj: THREE.Object3D | null | undefined
): void {
  if (!obj || !host.isInVisibleScene(obj)) return;
  pushCharBox(host, out, host.getActorWorldPos(obj), true);
}

export function fillAllCollidersFrom(host: ColliderFillHost, out: AABB[]): AABB[] {
  retainStaticColliderPrefix(host.colliders, out);
  dynamicFillScratch.poolIdx = 0;
  const vehicles = host.trafficVehicles;
  for (let i = 0; i < vehicles.length; i++) {
    const v = vehicles[i];
    if (!v.group.visible) continue;
    allocBox(
      host,
      out,
      v.group.position.x - v.halfLen,
      v.group.position.x + v.halfLen,
      v.laneZ - v.halfWidth,
      v.laneZ + v.halfWidth,
      1
    );
  }
  // Ojol courier scooter (parked/riding/departing): yaw-aware AABB so the whole bike
  // is solid, not just the center circle — previously the ends could be walked through.
  if (host.ojolScooter?.group.visible) pushScooterBox(host, out, host.ojolScooter.group);
  // Active trash piles are solid little heaps you bump into, not walk through.
  for (const grp of host.trashMeshes.values()) {
    if (!grp.visible) continue;
    const p = grp.position;
    allocBox(host, out, p.x - 0.4, p.x + 0.4, p.z - 0.4, p.z + 0.4, 1);
  }
  if (host.departingOjol?.scooter?.group.visible) pushScooterBox(host, out, host.departingOjol.scooter.group);
  const rooms = host.rooms;
  for (let i = 0; i < rooms.length; i++) {
    const rv = rooms[i];
    if (rv.tenantRig && rv.tenantRig.group.visible) {
      pushCharBox(host, out, rv.tenantRig.group.position, true);
    }
  }
  if (host.prospectiveRig && host.prospectiveRig.group.visible) {
    pushCharBox(host, out, host.prospectiveRig.group.position, true);
  }
  if (host.staffRig && host.staffRig.group.visible) {
    pushCharBox(host, out, host.staffRig.group.position, true);
  }
  const walkers = host.streetWalkers;
  for (let i = 0; i < walkers.length; i++) {
    const w = walkers[i];
    pushCharBox(host, out, w.rig.group.position, w.rig.group.visible);
  }
  // Full cast pass-through guard: every other rigged character/group that can stand
  // or walk in the world also blocks the player.
  if (host.laundryStaffRig) pushCharBox(host, out, host.laundryStaffRig.group.position, host.laundryStaffRig.group.visible);
  if (host.pakRtRig) pushCharBox(host, out, host.pakRtRig.group.position, host.pakRtRig.group.visible);
  if (host.nightGuestRig) pushCharBox(host, out, host.nightGuestRig.group.position, host.nightGuestRig.group.visible);
  if (host.movingInTenant) pushCharBox(host, out, host.movingInTenant.rig.group.position, true);
  if (host.ojolRig) pushCharBox(host, out, host.ojolRig.group.position, host.ojolRig.group.visible);
  if (host.departingOjol) pushCharBox(host, out, host.departingOjol.rig.group.position, host.departingOjol.rig.group.visible);
  if (host.rivalSomadRig) pushCharBox(host, out, host.rivalSomadRig.group.position, host.rivalSomadRig.group.visible);
  if (host.buDewiRig) pushCharBox(host, out, host.buDewiRig.group.position, host.buDewiRig.group.visible);
  if (host.departingProspective) pushCharBox(host, out, host.departingProspective.rig.group.position, host.departingProspective.rig.group.visible);
  if (host.departingNightGuest) pushCharBox(host, out, host.departingNightGuest.rig.group.position, host.departingNightGuest.rig.group.visible);
  if (host.petCatGroup) pushCharBox(host, out, host.petCatGroup.position, host.petCatGroup.visible);
  if (host.petDogGroup) pushCharBox(host, out, host.petDogGroup.position, host.petDogGroup.visible);
  for (const vis of host.laundryCustomerVisuals.values()) {
    pushObjCharBox(host, out, vis.root);
  }
  for (const vis of host.warungCustomerVisuals.values()) {
    pushObjCharBox(host, out, vis.rig?.group ?? vis.root);
  }
  for (const dep of host.departingWarungCustomers) pushObjCharBox(host, out, dep.root);
  for (const dep of host.departingLaundryCustomers) pushObjCharBox(host, out, dep.root);
  return out;
}
