// Reset semua aktor sementara (pengunjung, tamu malam, Ojol, Pak RT, rival) saat
// kembali ke layar judul / memuat save: hentikan request tertunda & buang rig 3D-nya.
// Dipisah dari KosWorld; host menyediakan state aktor & aksi scene.

import type * as THREE from 'three';
import { removeAndDispose } from './disposeObject';
import type { AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import type { PakRtPhase } from './pakRtIntroSystem';

type ScooterVisual = { group: THREE.Group; wheels: THREE.Object3D[]; bagLid: THREE.Object3D };

/** Bagian KosWorld yang dibaca & ditulis reset aktor sementara. */
export interface TransientResetHost {
  readonly scene: THREE.Scene;
  pakRtReqId: number;
  nightGuestReqId: number;
  ojolReqId: number;
  prospectiveId: string | null;
  nightGuestSpawning: boolean;
  ojolSpawning: boolean;
  movingInTenant: {
    rig: AnimatedFbxCharacter;
    roomIndex: number;
    waypoints: { x: number; y: number; z: number }[];
    wpIdx: number;
    elapsedSec: number;
  } | null;
  departingProspective: { rig: AnimatedFbxCharacter; stage: number; exitX: number } | null;
  prospectiveRig: AnimatedFbxCharacter | null;
  prospectiveBadge: THREE.Sprite | null;
  departingOjol: { rig: AnimatedFbxCharacter; scooter: ScooterVisual | null; stage: number; exitX: number } | null;
  ojolRig: AnimatedFbxCharacter | null;
  ojolBadge: THREE.Sprite | null;
  ojolPkgBox: THREE.Object3D | null;
  ojolScooter: ScooterVisual | null;
  departingNightGuest: { rig: AnimatedFbxCharacter; stage: 0 | 1 } | null;
  nightGuestRig: AnimatedFbxCharacter | null;
  pakRtRig: AnimatedFbxCharacter | null;
  pakRtBadge: THREE.Sprite | null;
  pakRtPhase: PakRtPhase;
  rivalSomadRig: AnimatedFbxCharacter | null;
  rivalSomadSpawning: boolean;
  departingRivalSomad: { rig: AnimatedFbxCharacter; dir: 1 | -1; laneZ: number } | null;
  removeInteractable(obj: THREE.Object3D): void;
}

export function resetTransientActorsState(host: TransientResetHost): void {
  host.pakRtReqId++;
  host.nightGuestReqId++;
  host.ojolReqId++;
  host.prospectiveId = null;
  host.nightGuestSpawning = false;
  host.ojolSpawning = false;
  if (host.movingInTenant) {
    removeAndDispose(host.scene, host.movingInTenant.rig.group);
    host.movingInTenant = null;
  }
  if (host.departingProspective) {
    removeAndDispose(host.scene, host.departingProspective.rig.group);
    host.departingProspective = null;
  }
  if (host.prospectiveRig) {
    host.removeInteractable(host.prospectiveRig.group);
    removeAndDispose(host.scene, host.prospectiveRig.group);
    host.prospectiveRig = null;
    host.prospectiveBadge = null;
  }
  if (host.departingOjol) {
    removeAndDispose(host.scene, host.departingOjol.rig.group);
    if (host.departingOjol.scooter) removeAndDispose(host.scene, host.departingOjol.scooter.group);
    host.departingOjol = null;
  }
  if (host.ojolRig) {
    host.removeInteractable(host.ojolRig.group);
    removeAndDispose(host.scene, host.ojolRig.group);
    host.ojolRig = null;
    host.ojolBadge = null;
    host.ojolPkgBox = null;
  }
  if (host.ojolScooter) {
    removeAndDispose(host.scene, host.ojolScooter.group);
    host.ojolScooter = null;
  }
  if (host.departingNightGuest) {
    removeAndDispose(host.scene, host.departingNightGuest.rig.group);
    host.departingNightGuest = null;
  }
  if (host.nightGuestRig) {
    host.removeInteractable(host.nightGuestRig.group);
    removeAndDispose(host.scene, host.nightGuestRig.group);
    host.nightGuestRig = null;
  }
  if (host.pakRtRig) {
    removeAndDispose(host.scene, host.pakRtRig.group);
    host.pakRtRig = null;
    host.pakRtBadge = null;
    host.pakRtPhase = 'idle';
  }
  if (host.rivalSomadRig) {
    host.removeInteractable(host.rivalSomadRig.group);
    removeAndDispose(host.scene, host.rivalSomadRig.group);
    host.rivalSomadRig = null;
    host.rivalSomadSpawning = false;
  }
  if (host.departingRivalSomad) {
    removeAndDispose(host.scene, host.departingRivalSomad.rig.group);
    host.departingRivalSomad = null;
  }
}
