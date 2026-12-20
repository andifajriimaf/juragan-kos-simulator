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

// 4 petak rapi tepat di seberang selatan jalan kerikil (Z = 11.4..14.6, langsung terlihat jelas dari jalan utama!)
export const EXPANSION_PLOT_PLACEMENTS: readonly PlotPlacement[] = [
  { id: 'extra_veggie', x: -8.6, z: 13.0 },
  { id: 'fruit_orchard', x: -3.0, z: 13.0 },
  { id: 'greenhouse', x: 2.8, z: 13.0 },
  { id: 'fish_smokehouse', x: 8.4, z: 13.0 },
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

      // --- A. Tampilan terkunci: pagar patok ringan + papan "TANAH DIJUAL" ---
      const lockedGroup = new THREE.Group();
      const stakeInst = new THREE.InstancedMesh(stakeGeo, woodMat, 8);
      const stakePos: readonly [number, number][] = [
        [-2.1, -1.5],
        [0, -1.5],
        [2.1, -1.5],
        [-2.1, 0],
        [2.1, 0],
        [-2.1, 1.5],
        [0, 1.5],
        [2.1, 1.5],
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
      const railN = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 0.05), woodMat);
      railN.position.set(0, 0.56, -1.5);
      const railS = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.05, 0.05), woodMat);
      railS.position.set(0, 0.56, 1.5);
      lockedGroup.add(railN, railS);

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
        // 2 bedeng panjang + 16 tanaman sayur InstancedMesh
        for (const bz of [-0.72, 0.72]) {
          const frame = new THREE.Mesh(new THREE.BoxGeometry(4.1, 0.18, 1.15), woodMat);
          frame.position.set(0, 0.09, bz);
          const soil = new THREE.Mesh(new THREE.BoxGeometry(3.9, 0.08, 0.98), soilMat);
          soil.position.set(0, 0.19, bz);
          unlockedGroup.add(frame, soil);
        }
        const crops = new THREE.InstancedMesh(cropGeo, leafMat, 16);
        let idx = 0;
        for (const bz of [-0.72, 0.72]) {
          for (let c = 0; c < 8; c++) {
            scratch.position.set(-1.65 + c * 0.47, 0.39, bz);
            scratch.rotation.set(0, c * 0.6, 0);
            scratch.scale.set(1, 1, 1);
            scratch.updateMatrix();
            crops.setMatrixAt(idx++, scratch.matrix);
          }
        }
        crops.instanceMatrix.needsUpdate = true;
        unlockedGroup.add(crops);
      } else if (place.id === 'fruit_orchard') {
        // 4 pohon buah InstancedMesh + 12 buah stroberi/jeruk
        const pad = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.06, 3.0), soilMat);
        pad.position.set(0, 0.03, 0);
        unlockedGroup.add(pad);

        const treePos: readonly [number, number][] = [
          [-1.25, -0.75],
          [1.25, -0.75],
          [-1.25, 0.75],
          [1.25, 0.75],
        ];
        const trunks = new THREE.InstancedMesh(trunkGeo, woodMat, 4);
        const crowns = new THREE.InstancedMesh(crownGeo, orchardLeafMat, 4);
        const berries = new THREE.InstancedMesh(fruitGeo, berryMat, 6);
        const oranges = new THREE.InstancedMesh(fruitGeo, orangeMat, 6);
        let bIdx = 0;
        let oIdx = 0;
        for (let t = 0; t < treePos.length; t++) {
          const [tx, tz] = treePos[t];
          scratch.position.set(tx, 0.46, tz);
          scratch.rotation.set(0, 0, 0);
          scratch.scale.set(1, 1, 1);
          scratch.updateMatrix();
          trunks.setMatrixAt(t, scratch.matrix);

          scratch.position.set(tx, 1.15, tz);
          scratch.scale.set(1.15, 0.95, 1.15);
          scratch.updateMatrix();
          crowns.setMatrixAt(t, scratch.matrix);

          for (let f = 0; f < 3; f++) {
            const ang = (f * Math.PI * 2) / 3 + t * 0.5;
            scratch.position.set(tx + Math.cos(ang) * 0.42, 1.08 + (f % 2) * 0.16, tz + Math.sin(ang) * 0.42);
            scratch.scale.set(1, 1, 1);
            scratch.updateMatrix();
            if (t < 2) berries.setMatrixAt(bIdx++, scratch.matrix);
            else oranges.setMatrixAt(oIdx++, scratch.matrix);
          }
        }
        trunks.instanceMatrix.needsUpdate = true;
        crowns.instanceMatrix.needsUpdate = true;
        berries.instanceMatrix.needsUpdate = true;
        oranges.instanceMatrix.needsUpdate = true;
        unlockedGroup.add(trunks, crowns, berries, oranges);
      } else if (place.id === 'greenhouse') {
        // Rumah Kaca ringan: lantai kayu + bedeng hijau abadi + rangka + 1 cangkang kaca transparan
        const base = new THREE.Mesh(new THREE.BoxGeometry(4.2, 0.12, 3.0), woodMat);
        base.position.set(0, 0.06, 0);
        unlockedGroup.add(base);

        const innerBed = new THREE.Mesh(new THREE.BoxGeometry(3.4, 0.18, 2.1), soilMat);
        innerBed.position.set(0, 0.21, 0);
        unlockedGroup.add(innerBed);

        const ghCrops = new THREE.InstancedMesh(cropGeo, ghLeafMat, 12);
        let idx = 0;
        for (const bz of [-0.52, 0.52]) {
          for (let c = 0; c < 6; c++) {
            scratch.position.set(-1.35 + c * 0.54, 0.44, bz);
            scratch.rotation.set(0, c * 0.5, 0);
            scratch.scale.set(1.1, 1.2, 1.1);
            scratch.updateMatrix();
            ghCrops.setMatrixAt(idx++, scratch.matrix);
          }
        }
        ghCrops.instanceMatrix.needsUpdate = true;
        unlockedGroup.add(ghCrops);

        // 4 tiang sudut + kaca transparan tunggal
        for (const [cx, cz] of [
          [-2.0, -1.4],
          [2.0, -1.4],
          [-2.0, 1.4],
          [2.0, 1.4],
        ]) {
          const post = new THREE.Mesh(new THREE.BoxGeometry(0.1, 1.85, 0.1), woodMat);
          post.position.set(cx, 0.98, cz);
          unlockedGroup.add(post);
        }
        const glassBox = new THREE.Mesh(new THREE.BoxGeometry(4.06, 1.75, 2.86), glassMat);
        glassBox.position.set(0, 1.0, 0);
        const glassRoof = new THREE.Mesh(new THREE.CylinderGeometry(1.5, 1.5, 4.08, 4), glassMat);
        glassRoof.rotation.z = Math.PI / 2;
        glassRoof.rotation.x = Math.PI / 4;
        glassRoof.scale.set(1, 1, 0.52);
        glassRoof.position.set(0, 2.18, 0);
        unlockedGroup.add(glassBox, glassRoof);
      } else {
        // Tambak Ikan (kiri) + Gubuk Olahan Asap & Selai (kanan)
        const pondRim = new THREE.Mesh(new THREE.BoxGeometry(2.15, 0.24, 2.7), woodMat);
        pondRim.position.set(-0.98, 0.12, 0);
        const pondWater = new THREE.Mesh(new THREE.BoxGeometry(1.92, 0.08, 2.46), this.pondWaterMat);
        pondWater.position.set(-0.98, 0.23, 0);
        unlockedGroup.add(pondRim, pondWater);

        const hutBody = new THREE.Mesh(new THREE.BoxGeometry(1.75, 1.45, 2.2), hutWallMat);
        hutBody.position.set(1.08, 0.78, 0);
        const hutRoof = new THREE.Mesh(new THREE.ConeGeometry(1.55, 0.72, 4), hutRoofMat);
        hutRoof.rotation.y = Math.PI / 4;
        hutRoof.position.set(1.08, 1.84, 0);
        const chimney = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.14, 0.65, 6), woodMat);
        chimney.position.set(1.52, 2.12, -0.45);
        unlockedGroup.add(hutBody, hutRoof, chimney);

        const hutSnow = new THREE.Mesh(new THREE.ConeGeometry(1.58, 0.18, 4), snowCapMat);
        hutSnow.rotation.y = Math.PI / 4;
        hutSnow.position.set(place.x + 1.08, 2.12, place.z);
        this.snowCapsGroup.add(hutSnow);
      }

      // Penanda kuning kecil melayang saat panen siap diambil
      const readyBeacon = new THREE.Mesh(beaconGeo, beaconMat);
      readyBeacon.position.set(0, 2.35, -0.6);
      readyBeacon.visible = false;
      unlockedGroup.add(readyBeacon);

      plotRoot.add(unlockedGroup);
      this.group.add(plotRoot);

      // Trigger interaktif di sisi utara (dekat jalan setapak kerikil)
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(4.4, 2.2, 3.6),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(place.x, 1.1, place.z - 0.3);
      tagInteractable(trigger, {
        id: `left_lot_exp_${place.id}`,
        kind: 'left_lot_expansion_plot',
        label: `${spec.emoji} ${spec.name}`,
        expansionPlotId: place.id,
      });
      this.group.add(trigger);
      this.interactables.push(trigger);

      // Collider petak agar pemain berjalan di jalan setapak tanpa menembus bangunan/pohon
      this.colliders.push({
        minX: place.x - 2.15,
        maxX: place.x + 2.15,
        minZ: place.z - 1.5,
        maxZ: place.z + 1.55,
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
      h.readyBeacon.visible = unlocked && (plot?.readyBatches ?? 0) > 0;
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
