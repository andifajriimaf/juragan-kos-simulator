// Visual 3D 4 Petak Ekspansi Hybrid 2+2 Lahan Kiri (Opsi C):
// - Sebelum dibeli: pagar patok ringan + papan kayu "TANAH DIJUAL"
// - Sesudah dibeli:
//   1) extra_veggie: bedeng sayur tambahan (InstancedMesh tanaman)
//   2) fruit_orchard: kebun buah stroberi & jeruk (InstancedMesh pohon + buah)
//   3) greenhouse: Rumah Kaca (material kaca transparan tunggal ringan, tetap hijau saat salju)
//   4) fish_smokehouse: Tambak ikan + Gubuk Olahan 2x (atap bereaksi hujan/salju)
// Zero allocation di syncState() / syncWeather(), 0 shadow caster prop kecil, .dispose() lengkap.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotExpansionPlotId, LeftLotExpansionState } from '../../types';
import { makeCanvasTexture, tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';
import { EXPANSION_PLOT_IDS, EXPANSION_PLOT_SPECS } from '../../game/sideZone/leftLotExpansionRules.ts';

export type ExpansionWeatherMode = 'sunny' | 'rain' | 'snow';

interface PlotPlacement {
  readonly id: LeftLotExpansionPlotId;
  readonly x: number;
  readonly z: number;
}

// 2 petak ekspansi besar & lega di seberang selatan jalan kerikil (Z = 13.0):
// Kiri = Rumah Kaca (Greenhouse), Kanan = Full Lahan Tanah.
export const EXPANSION_PLOT_PLACEMENTS: readonly PlotPlacement[] = [
  { id: 'greenhouse', x: -5.2, z: 13.0 },
  { id: 'extra_veggie', x: 5.2, z: 13.0 },
];

interface PlotVisualHandle {
  readonly id: LeftLotExpansionPlotId;
  readonly lockedGroup: THREE.Group;
  readonly unlockedGroup: THREE.Group;
  readonly readyBeacon: THREE.Mesh;
}

export class LeftLotExpansionBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly handles: PlotVisualHandle[] = [];
  private readonly signTextures: THREE.CanvasTexture[] = [];
  private readonly foliageMats: THREE.MeshStandardMaterial[] = [];
  private readonly roofMats: THREE.MeshStandardMaterial[] = [];
  private readonly pondWaterMat: THREE.MeshStandardMaterial;
  private readonly snowCapsGroup = new THREE.Group();

  constructor() {
    this.group.name = 'left_lot_expansion_hybrid_2x2';

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8541, roughness: 0.85 });
    const orchardLeafMat = new THREE.MeshStandardMaterial({ color: 0x3b9446, roughness: 0.82 });
    const ghLeafMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.78 });
    const berryMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.45 });
    const orangeMat = new THREE.MeshStandardMaterial({ color: 0xf97316, roughness: 0.45 });
    const glassMat = new THREE.MeshStandardMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.34,
      roughness: 0.14,
      metalness: 0.08,
      depthWrite: false,
    });
    const hutWallMat = new THREE.MeshStandardMaterial({ color: 0xb47b48, roughness: 0.86 });
    const hutRoofMat = new THREE.MeshStandardMaterial({ color: 0x9f3b26, roughness: 0.82 });
    const snowCapMat = new THREE.MeshStandardMaterial({ color: 0xeef6ff, roughness: 0.92 });
    this.pondWaterMat = new THREE.MeshStandardMaterial({
      color: 0x0ea5e9,
      roughness: 0.18,
      metalness: 0.1,
    });
    this.foliageMats.push(leafMat, orchardLeafMat);
    this.roofMats.push(hutRoofMat);

    // Geometri bersama (ringan di HP Play Store / App Store)
    const stakeGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.72, 6);
    const cropGeo = new THREE.ConeGeometry(0.2, 0.36, 6);
    const trunkGeo = new THREE.CylinderGeometry(0.08, 0.11, 0.85, 6);
    const crownGeo = new THREE.DodecahedronGeometry(0.48, 0);
    const fruitGeo = new THREE.SphereGeometry(0.075, 6, 6);
    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const scratch = new THREE.Object3D();

    for (let pIdx = 0; pIdx < EXPANSION_PLOT_PLACEMENTS.length; pIdx++) {
      const place = EXPANSION_PLOT_PLACEMENTS[pIdx];
      const spec = EXPANSION_PLOT_SPECS[place.id];
      const plotRoot = new THREE.Group();
      plotRoot.position.set(place.x, 0, place.z);

      // --- A. Tampilan terkunci: pagar patok ringan + papan "TANAH DIJUAL" (petak besar 8,4 m × 3,4 m) ---
      const lockedGroup = new THREE.Group();
      const stakeInst = new THREE.InstancedMesh(stakeGeo, woodMat, 10);
      const stakePos: readonly [number, number][] = [
        [-4.1, -1.65],
        [-2.05, -1.65],
        [0, -1.65],
        [2.05, -1.65],
        [4.1, -1.65],
        [-4.1, 1.65],
        [-2.05, 1.65],
        [0, 1.65],
        [2.05, 1.65],
        [4.1, 1.65],
      ];
      for (let i = 0; i < stakePos.length; i++) {
        scratch.position.set(stakePos[i][0], 0.36, stakePos[i][1]);
        scratch.rotation.set(0, 0, 0);
        scratch.scale.set(1, 1, 1);
        scratch.updateMatrix();
        stakeInst.setMatrixAt(i, scratch.matrix);
      }
      stakeInst.instanceMatrix.needsUpdate = true;
      lockedGroup.add(stakeInst);

      // Tali/palang tipis antar patok
      const railN = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.05, 0.05), woodMat);
      railN.position.set(0, 0.56, -1.65);
      const railS = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.05, 0.05), woodMat);
      railS.position.set(0, 0.56, 1.65);
      const railW = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 3.3), woodMat);
      railW.position.set(-4.1, 0.56, 0);
      const railE = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 3.3), woodMat);
      railE.position.set(4.1, 0.56, 0);
      lockedGroup.add(railN, railS, railW, railE);

      // Papan kayu "TANAH DIJUAL" besar & kontras tinggi tepat di tepi jalan (langsung terlihat jelas)
      const signTex = makeCanvasTexture(384, 192, (ctx, w, h) => {
        ctx.fillStyle = '#fffbeb';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#dc2626';
        ctx.fillRect(10, 10, w - 20, 62);
        ctx.strokeStyle = '#92400e';
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, w - 10, h - 10);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 38px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('TANAH DIJUAL', w / 2, 54);
        ctx.fillStyle = '#1e293b';
        ctx.font = 'bold 25px sans-serif';
        ctx.fillText(spec.name.slice(0, 24), w / 2, 114);
        ctx.fillStyle = '#047857';
        ctx.font = 'bold 29px sans-serif';
        ctx.fillText(`Rp ${(spec.price / 1_000_000).toFixed(1)} jt`, w / 2, 158);
      });
      this.signTextures.push(signTex);
      const signPostL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), woodMat);
      signPostL.position.set(-0.75, 0.92, -1.22);
      const signPostR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), woodMat);
      signPostR.position.set(0.75, 0.92, -1.22);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 1.1, 0.09),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 })
      );
      signBoard.position.set(0, 1.65, -1.22);
      lockedGroup.add(signPostL, signPostR, signBoard);
      plotRoot.add(lockedGroup);

      // --- B. Tampilan sesudah dibeli (sesuai tipe petak) ---
      const unlockedGroup = new THREE.Group();
      unlockedGroup.visible = false;

      if (place.id === 'extra_veggie') {
        // Petak Kanan: Full Lahan Tanah luas (8,4 m × 3,4 m) dengan 3 bedeng tanah subur panjang & 36 tanaman InstancedMesh
        const soilPad = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.08, 3.3), soilMat);
        soilPad.position.set(0, 0.04, 0);
        unlockedGroup.add(soilPad);
        for (const bz of [-1.02, 0, 1.02]) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(7.7, 0.16, 0.84), woodMat);
          frame.position.set(0, 0.12, bz);
          const soil = new THREE.Mesh(new THREE.BoxGeometry(7.5, 0.08, 0.72), soilMat);
          soil.position.set(0, 0.21, bz);
          unlockedGroup.add(frame, soil);
        }
        const crops = new THREE.InstancedMesh(cropGeo, leafMat, 36);
        let idx = 0;
        for (const bz of [-1.02, 0, 1.02]) {
          for (let c = 0; c < 12; c++) {
            scratch.position.set(-3.3 + c * 0.6, 0.41, bz);
            scratch.rotation.set(0, c * 0.55, 0);
            scratch.scale.set(1.05, 1.1, 1.05);
            scratch.updateMatrix();
            crops.setMatrixAt(idx++, scratch.matrix);
          }
        }
        crops.instanceMatrix.needsUpdate = true;
        unlockedGroup.add(crops);
      } else {
        // Petak Kiri: Rumah Kaca (Greenhouse) luas (8,2 m × 3,4 m), tahan hujan & salju + 24 tanaman hijau abadi
        const base = new THREE.Mesh(new THREE.BoxGeometry(8.2, 0.12, 3.4), woodMat);
        base.position.set(0, 0.06, 0);
        unlockedGroup.add(base);

        for (const bz of [-0.72, 0.72]) {
          const innerBed = new THREE.Mesh(new THREE.BoxGeometry(7.1, 0.2, 1.05), soilMat);
          innerBed.position.set(0, 0.21, bz);
          unlockedGroup.add(innerBed);
        }

        const ghCrops = new THREE.InstancedMesh(cropGeo, ghLeafMat, 24);
        let idx = 0;
        for (const bz of [-0.72, 0.72]) {
          for (let c = 0; c < 12; c++) {
            scratch.position.set(-3.15 + c * 0.57, 0.46, bz);
            scratch.rotation.set(0, c * 0.5, 0);
            scratch.scale.set(1.15, 1.25, 1.15);
            scratch.updateMatrix();
            ghCrops.setMatrixAt(idx++, scratch.matrix);
          }
        }
        ghCrops.instanceMatrix.needsUpdate = true;
        unlockedGroup.add(ghCrops);

        // 6 tiang rangka + kaca transparan tunggal yang lega
        for (const [cx, cz] of [
          [-3.95, -1.6],
          [0, -1.6],
          [3.95, -1.6],
          [-3.95, 1.6],
          [0, 1.6],
          [3.95, 1.6],
        ]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.11, 2.05, 0.11), woodMat);
          post.position.set(cx, 1.08, cz);
          unlockedGroup.add(post);
        }
        const glassBox = new THREE.Mesh(new THREE.BoxGeometry(7.96, 1.95, 3.24), glassMat);
        glassBox.position.set(0, 1.1, 0);
        const glassRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.75, 1.75, 8.0, 4), glassMat);
        glassRoof.rotation.z = Math.PI / 2;
        glassRoof.rotation.x = Math.PI / 4;
        glassRoof.scale.set(1, 1, 0.52);
        glassRoof.position.set(0, 2.42, 0);
        unlockedGroup.add(glassBox, glassRoof);

        const ghSnow = new THREE.Mesh(new THREE.BoxGeometry(7.9, 0.12, 3.1), snowCapMat);
        ghSnow.position.set(place.x, 2.52, place.z);
        this.snowCapsGroup.add(ghSnow);
      }

      // Penanda kuning kecil melayang saat panen siap diambil
      const readyBeacon = new THREE.Mesh(beaconGeo, beaconMat);
      readyBeacon.position.set(0, 2.85, -0.6);
      readyBeacon.visible = false;
      unlockedGroup.add(readyBeacon);

      plotRoot.add(unlockedGroup);
      this.group.add(plotRoot);

      // Trigger interaktif di sisi utara (dekat jalan setapak kerikil)
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(8.4, 2.4, 3.8),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(place.x, 1.2, place.z - 0.3);
      tagInteractable(trigger, {
        id: `left_lot_exp_${place.id}`,
        kind: 'left_lot_expansion_plot',
        label: `${spec.emoji} ${spec.name}`,
        expansionPlotId: place.id,
      });
      this.group.add(trigger);
      this.interactables.push(trigger);

      // Collider petak besar agar pemain berjalan di jalan setapak tanpa menembus bangunan/bedeng
      this.colliders.push({
        minX: place.x - 4.18,
        maxX: place.x + 4.18,
        minZ: place.z - 1.68,
        maxZ: place.z + 1.68,
        floor: 1,
      });

      this.handles.push({
        id: place.id,
        lockedGroup,
        unlockedGroup,
        readyBeacon,
      });
    }

    this.snowCapsGroup.visible = false;
    this.group.add(this.snowCapsGroup);
  }

  /** Sinkronkan tampilan 4 petak dengan state ekspansi (nol alokasi). */
  public syncState(expansion?: LeftLotExpansionState | null): void {
    for (let i = 0; i < this.handles.length; i++) {
      const h = this.handles[i];
      const plot = expansion?.plots?.[h.id];
      const unlocked = Boolean(plot?.unlocked);
      h.lockedGroup.visible = !unlocked;
      h.unlockedGroup.visible = unlocked;
      const legacyReady =
        h.id === 'extra_veggie'
          ? (expansion?.plots?.fruit_orchard?.readyBatches ?? 0)
          : h.id === 'greenhouse'
            ? (expansion?.plots?.fish_smokehouse?.readyBatches ?? 0)
            : 0;
      h.readyBeacon.visible = unlocked && ((plot?.readyBatches ?? 0) > 0 || legacyReady > 0);
    }
  }

  /** Sinkronkan nuansa cuaca pada daun, tambak, & atap gubuk (nol alokasi). */
  public syncWeather(weather: ExpansionWeatherMode): void {
    const isSnow = weather === 'snow';
    const isRain = weather === 'rain';
    this.snowCapsGroup.visible = isSnow;

    for (let i = 0; i < this.foliageMats.length; i++) {
      this.foliageMats[i].color.setHex(isSnow ? 0x8bb0a6 : isRain ? 0x267336 : 0x358c44);
    }
    for (let i = 0; i < this.roofMats.length; i++) {
      this.roofMats[i].roughness = isRain ? 0.34 : 0.82;
      this.roofMats[i].metalness = isRain ? 0.14 : 0;
    }
    this.pondWaterMat.color.setHex(isSnow ? 0xdbeafe : isRain ? 0x0284c7 : 0x0ea5e9);
    this.pondWaterMat.roughness = isSnow ? 0.08 : 0.18;
  }

  public dispose(): void {
    disposeObject3D(this.group);
    for (let i = 0; i < this.signTextures.length; i++) {
      this.signTextures[i].dispose();
    }
  }
}
