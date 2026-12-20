// Visual 3D aliran sungai kecil & kolam pancing cozy di sisi kanan Lahan Kiri.
// Seluruh lapisan horizontal punya jarak ketinggian tegas (dasar sungai +0.01,
// permukaan air +0.09, dermaga kayu +0.26, rumput dasar -0.04) agar nol z-fighting.
// `update(dt)` nol alokasi (hanya geser UV tekstur air & ayunan pelampung ringan).

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import { makeCanvasTexture, tagInteractable } from '../kosUtils';
import { disposeObject3D } from '../disposeObject';

export class FishingPondBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly waterTex: THREE.CanvasTexture;
  private readonly bobber: THREE.Mesh;
  private bobberPhase = 0;

  constructor() {
    this.group.name = 'left_lot_fishing_pond';

    // Aliran sungai / kolam pancing berada di sisi kanan dalam pagar:
    // X = 5.2 .. 8.85 (lebar 3.65 m), Z = -12.5 .. 1.9 (mengalir dari belakang pagar ke kolam)
    const streamCenterX = 7.05;
    const streamCenterZ = -5.3;
    const streamWidth = 3.55;
    const streamLength = 14.4;

    // 1. Dasar sungai (kerikil gelap) di Y = +0.01 (terpisah +0.05 dari rumput Y = -0.04)
    const bedMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.96 });
    const bedMesh = new THREE.Mesh(new THREE.BoxGeometry(streamWidth, 0.04, streamLength), bedMat);
    bedMesh.position.set(streamCenterX, -0.01, streamCenterZ);
    bedMesh.receiveShadow = true;
    this.group.add(bedMesh);

    // 2. Permukaan air di Y = +0.09 (terpisah +0.08 dari dasar sungai -> nol z-fighting)
    this.waterTex = makeCanvasTexture(256, 256, (ctx, w, h) => {
      ctx.fillStyle = '#38bdf8';
      ctx.fillRect(0, 0, w, h);
      ctx.fillStyle = 'rgba(186, 230, 253, 0.35)';
      for (let row = 0; row < 12; row++) {
        const y = (row * h) / 12;
        ctx.fillRect(14 + (row % 3) * 32, y + 4, 86, 6);
        ctx.fillRect(130 - (row % 2) * 28, y + 12, 74, 5);
      }
      ctx.fillStyle = 'rgba(14, 116, 144, 0.25)';
      for (let row = 0; row < 10; row++) {
        const y = (row * h) / 10;
        ctx.fillRect(40 + (row % 4) * 24, y + 16, 92, 5);
      }
    });
    this.waterTex.wrapS = THREE.RepeatWrapping;
    this.waterTex.wrapT = THREE.RepeatWrapping;
    this.waterTex.repeat.set(1.5, 4.5);

    const waterMat = new THREE.MeshStandardMaterial({
      map: this.waterTex,
      color: 0x7dd3fc,
      roughness: 0.22,
      metalness: 0.08,
      transparent: true,
      opacity: 0.88,
    });
    const waterMesh = new THREE.Mesh(new THREE.PlaneGeometry(streamWidth - 0.16, streamLength - 0.16), waterMat);
    waterMesh.rotation.x = -Math.PI / 2;
    waterMesh.position.set(streamCenterX, 0.09, streamCenterZ);
    waterMesh.receiveShadow = true;
    this.group.add(waterMesh);

    // 3. Batu tepi sungai (kiri, kanan, ujung depan)
    const rockMat = new THREE.MeshStandardMaterial({ color: 0x78716c, roughness: 0.92 });
    const rockLightMat = new THREE.MeshStandardMaterial({ color: 0xa8a29e, roughness: 0.9 });
    const rockGeo = new THREE.DodecahedronGeometry(0.32, 0);

    const rockSpots: readonly [number, number, number][] = [
      // Tepi kiri (menghadap kebun)
      [5.22, -7.8, 1.05],
      [5.18, -6.2, 0.9],
      [5.25, -4.6, 1.15],
      [5.2, -0.4, 1.0],
      [5.28, 0.9, 1.1],
      // Ujung depan kolam
      [6.1, 1.92, 1.15],
      [7.1, 1.98, 1.0],
      [8.15, 1.88, 1.1],
      // Tepi kanan (dekat pagar timur)
      [8.82, 0.8, 0.95],
      [8.86, -0.9, 1.1],
      [8.8, -2.7, 1.0],
      [8.84, -4.5, 1.15],
      [8.82, -6.4, 0.95],
      [8.8, -8.0, 1.05],
    ];
    for (let i = 0; i < rockSpots.length; i++) {
      const [rx, rz, sc] = rockSpots[i];
      const rock = new THREE.Mesh(rockGeo, i % 2 === 0 ? rockMat : rockLightMat);
      rock.position.set(rx, 0.14 * sc, rz);
      rock.scale.set(sc * 1.15, sc * 0.72, sc);
      rock.rotation.y = i * 0.9;
      rock.castShadow = true;
      rock.receiveShadow = true;
      this.group.add(rock);
    }

    // 4. Rumpun ilalang/rumput air cozy di sudut kolam
    const reedMat = new THREE.MeshStandardMaterial({ color: 0x3f8f47, roughness: 0.85 });
    const reedGeo = new THREE.ConeGeometry(0.08, 0.65, 5);
    const reedSpots: readonly [number, number][] = [
      [5.05, -7.2],
      [5.0, 1.55],
      [8.65, 1.45],
      [8.72, -5.6],
    ];
    for (let i = 0; i < reedSpots.length; i++) {
      const [tx, tz] = reedSpots[i];
      for (let b = 0; b < 3; b++) {
        const blade = new THREE.Mesh(reedGeo, reedMat);
        blade.position.set(tx + (b - 1) * 0.11, 0.32, tz + ((b % 2) - 0.5) * 0.08);
        blade.rotation.z = (b - 1) * 0.16;
        this.group.add(blade);
      }
    }

    // 5. Dermaga kayu kecil di tepi barat kolam (X = 4.65 .. 5.95, Z = -3.35 .. -1.45)
    const plankMat = new THREE.MeshStandardMaterial({ color: 0x9a6337, roughness: 0.84 });
    const postMat = new THREE.MeshStandardMaterial({ color: 0x6b4423, roughness: 0.88 });
    const dockGroup = new THREE.Group();
    dockGroup.position.set(5.3, 0, -2.4);

    // 4 tiang penyangga dermaga
    const postGeo = new THREE.CylinderGeometry(0.075, 0.085, 0.52, 7);
    const postOffsets: readonly [number, number][] = [
      [-0.55, -0.82],
      [0.55, -0.82],
      [-0.55, 0.82],
      [0.55, 0.82],
    ];
    for (const [ox, oz] of postOffsets) {
      const post = new THREE.Mesh(postGeo, postMat);
      post.position.set(ox, 0.22, oz);
      post.castShadow = true;
      dockGroup.add(post);
    }

    // Papan dermaga di Y = +0.26 (jauh di atas air Y = +0.09)
    const plankGeo = new THREE.BoxGeometry(1.36, 0.07, 0.32);
    for (let p = 0; p < 5; p++) {
      const plank = new THREE.Mesh(plankGeo, plankMat);
      plank.position.set(0, 0.26, -0.74 + p * 0.37);
      plank.castShadow = true;
      plank.receiveShadow = true;
      dockGroup.add(plank);
    }

    // Ember kayu + joran bambu sandar di ujung dermaga
    const bucketMat = new THREE.MeshStandardMaterial({ color: 0xb45309, roughness: 0.8 });
    const bucket = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.13, 0.28, 8), bucketMat);
    bucket.position.set(-0.35, 0.43, -0.62);
    bucket.castShadow = true;
    dockGroup.add(bucket);

    const rodMat = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.72 });
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.032, 1.75, 6), rodMat);
    rod.position.set(0.56, 0.88, 0.62);
    rod.rotation.z = -0.62;
    rod.castShadow = true;
    dockGroup.add(rod);

    this.group.add(dockGroup);

    // 6. Pelampung pancing mungil mengapung di air (diayun halus saat update)
    const bobberMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    this.bobber = new THREE.Mesh(new THREE.SphereGeometry(0.075, 8, 8), bobberMat);
    this.bobber.position.set(6.55, 0.12, -1.78);
    this.group.add(this.bobber);

    // 7. Trigger interaktif di dermaga pancing
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    const trigger = new THREE.Mesh(new THREE.BoxGeometry(2.6, 2.2, 3.0), triggerMat);
    trigger.position.set(4.85, 1.1, -2.4);
    tagInteractable(trigger, {
      id: 'left_lot_fishing_spot',
      kind: 'left_lot_fishing_spot',
      label: 'Mancing di Sungai Kiri',
    });
    this.group.add(trigger);
    this.interactables.push(trigger);

    // 8. Collider badan air supaya pemain tidak tercebur ke sungai
    this.colliders.push({
      minX: 5.25,
      maxX: 9.0,
      minZ: -8.8,
      maxZ: 2.05,
      floor: 1,
    });
  }

  /** Animasi aliran air & pelampung pancing ringan (nol alokasi). */
  public update(dt: number): void {
    const safeDt = dt > 0 && dt < 0.2 ? dt : 0.016;
    this.waterTex.offset.y = (this.waterTex.offset.y - safeDt * 0.18) % 1;
    this.bobberPhase += safeDt * 2.6;
    this.bobber.position.y = 0.12 + Math.sin(this.bobberPhase) * 0.025;
  }

  public dispose(): void {
    disposeObject3D(this.group);
    this.waterTex.dispose();
  }
}
