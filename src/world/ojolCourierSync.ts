import { OJOL_LANE_Z } from '../game/core/streetLayout.ts';
// Sinkronisasi aktor kurir Ojol di dunia: datang naik motor sambil membawa paket,
// atau pulang menaiki motornya lagi. Dipisah dari KosWorld; host menyediakan state
// aktor & aksi scene.

import * as THREE from 'three';
import type { GameState } from '../types';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { removeAndDispose } from './disposeObject';
import { buildOjolScooterMesh } from './ojolScooterMesh';
import { addPropContactShadow } from './buildingContactShadows';
import { createDetailedParcelMesh } from './handPropMeshes';
import { makeBadgeSprite, tagInteractable } from './kosUtils';
import {
  OJOL_RIDER_SEAT_Y,
  type DepartingOjolState,
  type OjolPhase,
  type OjolScooterVisual,
} from './ojolSystem';

/** Bagian KosWorld yang diisi oleh sinkronisasi aktor kurir Ojol. */
export interface OjolCourierSyncHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  ojolRig: AnimatedFbxCharacter | null;
  ojolScooter: OjolScooterVisual | null;
  ojolPkgBox: THREE.Object3D | null;
  ojolBadge: THREE.Sprite | null;
  ojolEntryDir: -1 | 1;
  ojolSpawning: boolean;
  ojolReqId: number;
  ojolPhase: OjolPhase;
  ojolPhaseTimer: number;
  departingOjol: DepartingOjolState | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  removeInteractable(obj: THREE.Object3D): void;
}

/** Sinkronisasi aktor kurir Ojol: datang naik motor + bawa paket, atau pulang naik motornya lagi. */
export function syncOjolCourierActor(host: OjolCourierSyncHost, state: GameState): void {
  // Ojol Food/Package Delivery Courier — rides in on an Indonesian green matic scooter with rear thermal bag,
  // parks outside the front gate, dismounts, opens the rear bag to take out the package, walks in, then rides away!
  const ojolActive = Boolean(state.ojolOrder?.active && !state.ojolOrder.pickedUp);
  if (ojolActive && !host.ojolRig && !host.ojolSpawning) {
    host.ojolSpawning = true;
    const ojolReqId = ++host.ojolReqId;
    const orderLabel = state.ojolOrder.itemLabel;
    const tName = state.ojolOrder.tenantName;
    // Always ride in from the left along the north asphalt lane (dir = +1) so Ojol never rides against traffic or on the sidewalk!
    const entryDir: -1 | 1 = -1;
    quaterniusChars
      .createAsync({
        gender: 'male',
        outfitStyle: 'hoodie',
        bodyBuild: 48,
        heightRatio: 52,
        accessory: 'cap',
        skinColor: 0xd9a066,
        hairColor: 0x1c1917,
        shirtColor: 0x16a34a, // Iconic Indonesian green Ojol jacket!
        pantsColor: 0x1e293b,
        isOjol: true,
      })
      .then((oj) => {
        host.ojolSpawning = false;
        if (ojolReqId !== host.ojolReqId) return;
        const scooter = buildOjolScooterMesh((c, r) => host.mat(c, r));
        const startX = -22.5;
        const rideZ = OJOL_LANE_Z;
        const faceYaw = Math.PI / 2;
        scooter.group.position.set(startX, 0.02, rideZ);
        scooter.group.rotation.y = faceYaw;
        // Bayangan kontak lembut di bawah motor ojol (ikut bergerak bersama motornya).
        addPropContactShadow(scooter.group, 0, 0, 1.0);
        host.scene.add(scooter.group);

        // Driver sits on the scooter while riding in (package is still inside the rear bag!)
        oj.group.position.set(startX - 0.12, OJOL_RIDER_SEAT_Y, rideZ);
        oj.group.rotation.y = faceYaw;
        oj.setWalking(false);
        oj.setSitting(true);
        oj.setRiding?.(true);
        oj.setCarrying(false);

        // Realistic kraft cardboard parcel / food box (hidden until driver opens the rear bag after parking!)
        const pkgBox = createDetailedParcelMesh((c, r) => host.mat(c, r), 0.34, 0.24, 0.28);
        pkgBox.position.set(0.0, 1.12, 0.34);
        pkgBox.visible = false;
        oj.group.add(pkgBox);
        const badge = makeBadgeSprite('OJOL', '#16a34a');
        badge.position.set(0, 2.2, 0);
        oj.group.add(badge);
        tagInteractable(oj.group, {
          id: 'ojol_courier',
          kind: 'ojol_courier',
          label: `Terima ${orderLabel} (${tName})`,
        });
        host.scene.add(oj.group);
        host.interactables.push(oj.group);
        host.ojolRig = oj;
        host.ojolScooter = scooter;
        host.ojolPkgBox = pkgBox;
        host.ojolBadge = badge;
        host.ojolEntryDir = entryDir;
        host.ojolPhase = 'riding_in';
        host.ojolPhaseTimer = 0;
      })
      .catch(() => {
        host.ojolSpawning = false;
      });
  } else if (!ojolActive && host.ojolRig) {
    // Instead of disappearing, Ojol courier walks back out to his parked scooter, mounts up, & rides away!
    host.removeInteractable(host.ojolRig.group);
    if (host.ojolPkgBox) host.ojolPkgBox.visible = false;
    if (host.ojolBadge) host.ojolBadge.visible = false;
    host.ojolRig.setCarrying(false);
    host.ojolRig.setSitting(false);
    host.ojolRig.setRiding?.(false);
    host.ojolRig.playGesture?.('nod', 0.8);
    if (host.departingOjol) {
      removeAndDispose(host.scene, host.departingOjol.rig.group);
      if (host.departingOjol.scooter) removeAndDispose(host.scene, host.departingOjol.scooter.group);
    }
    host.departingOjol = {
      rig: host.ojolRig,
      scooter: host.ojolScooter,
      stage: 0,
      exitX: -host.ojolEntryDir * 24.0,
    };
    host.ojolRig = null;
    host.ojolScooter = null;
    host.ojolPkgBox = null;
    host.ojolBadge = null;
  }
}
