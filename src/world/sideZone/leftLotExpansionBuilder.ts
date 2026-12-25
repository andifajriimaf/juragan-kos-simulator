// Visual 3D Lahan Ekspansi Tunggal yang Dilebarkan di Lahan Kiri (Kebun & Danau):
// - Sebelum dibeli: pagar patok ringan keliling lahan + 1 papan kayu "TANAH DIJUAL" di tengah
// - Sesudah dibeli: Full Lahan Tanah lebar (3 bedeng tanah subur panjang + tanaman InstancedMesh)
// Penjualan lahan ini belum dibuka (lihat EXPANSION_SALE_OPEN) — disiapkan untuk pembaruan berikutnya.
// Zero allocation di syncState() / syncWeather(), 0 shadow caster prop kecil, .dispose() lengkap.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotExpansionPlotId, LeftLotExpansionState } from '../../types';
import { makeCanvasTexture, tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject3D.ts';
import {
  EXPANSION_PLOT_SPECS,
  EXPANSION_SALE_OPEN,
  MAIN_EXPANSION_PLOT_ID,
} from '../../game/sideZone/leftLotExpansionRules.ts';

export type ExpansionWeatherMode = 'sunny' | 'rain' | 'snow';

export interface ExpansionLotPlacement {
  readonly id: LeftLotExpansionPlotId;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
}

// 1 lahan ekspansi lebar di seberang selatan jalan kerikil (Z = 13.0), membentang penuh kiri–kanan.
export const EXPANSION_PLOT_PLACEMENTS: readonly ExpansionLotPlacement[] = [
  { id: MAIN_EXPANSION_PLOT_ID, x: 0, z: 13.0, halfWidth: 11.2, halfDepth: 1.7 },
];

const FENCE_STAKES_PER_ROW = 11;
const CROP_ROW_COUNT = 3;
const CROPS_PER_ROW = 28;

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

  constructor() {
    this.group.name = 'left_lot_expansion_single_wide';

    const woodMat = new THREE.MeshStandardMaterial({ color: 0x8b5a2b, roughness: 0.88 });
    const soilMat = new THREE.MeshStandardMaterial({ color: 0x5c3d24, roughness: 0.95 });
    const leafMat = new THREE.MeshStandardMaterial({ color: 0x2f8541, roughness: 0.85 });
    this.foliageMats.push(leafMat);

    // Geometri bersama (ringan di HP Play Store / App Store)
    const stakeGeo = new THREE.CylinderGeometry(0.05, 0.06, 0.72, 6);
    const cropGeo = new THREE.ConeGeometry(0.2, 0.36, 6);
    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const scratch = new THREE.Object3D();

    for (let pIdx = 0; pIdx < EXPANSION_PLOT_PLACEMENTS.length; pIdx++) {
      const place = EXPANSION_PLOT_PLACEMENTS[pIdx];
      const spec = EXPANSION_PLOT_SPECS[place.id];
      const hw = place.halfWidth;
      const hd = place.halfDepth;
      const plotRoot = new THREE.Group();
      plotRoot.position.set(place.x, 0, place.z);

      // --- A. Tampilan terkunci: pagar patok ringan + 1 papan "TANAH DIJUAL" lebar di tengah ---
      const lockedGroup = new THREE.Group();
      const stakeInst = new THREE.InstancedMesh(
        stakeGeo,
        woodMat,
        FENCE_STAKES_PER_ROW * 2 + 2
      );
      let stakeIdx = 0;
      for (let i = 0; i < FENCE_STAKES_PER_ROW; i++) {
        const sx = -hw + 0.1 + (i * (hw * 2 - 0.2)) / (FENCE_STAKES_PER_ROW - 1);
        for (const sz of [-hd + 0.05, hd - 0.05]) {
          scratch.position.set(sx, 0.36, sz);
          scratch.rotation.set(0, 0, 0);
          scratch.scale.set(1, 1, 1);
          scratch.updateMatrix();
          stakeInst.setMatrixAt(stakeIdx++, scratch.matrix);
        }
      }
      // Patok tengah sisi barat & timur
      for (const sx of [-hw + 0.05, hw - 0.05]) {
        scratch.position.set(sx, 0.36, 0);
        scratch.rotation.set(0, 0, 0);
        scratch.scale.set(1, 1, 1);
        scratch.updateMatrix();
        stakeInst.setMatrixAt(stakeIdx++, scratch.matrix);
      }
      stakeInst.instanceMatrix.needsUpdate = true;
      lockedGroup.add(stakeInst);

      // Tali/palang tipis antar patok keliling lahan lebar
      const railLen = hw * 2 - 0.2;
      const railN = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.05, 0.05), woodMat);
      railN.position.set(0, 0.56, -hd + 0.05);
      const railS = new THREE.Mesh(new THREE.BoxGeometry(railLen, 0.05, 0.05), woodMat);
      railS.position.set(0, 0.56, hd - 0.05);
      const railW = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, hd * 2 - 0.1), woodMat);
      railW.position.set(-hw + 0.05, 0.56, 0);
      const railE = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, hd * 2 - 0.1), woodMat);
      railE.position.set(hw - 0.05, 0.56, 0);
      lockedGroup.add(railN, railS, railW, railE);

      // Papan kayu "TANAH DIJUAL" besar & kontras tinggi tepat di tepi jalan (langsung terlihat jelas)
      const signZ = -hd + 0.48;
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
        if (EXPANSION_SALE_OPEN) {
          ctx.fillStyle = '#1e293b';
          ctx.font = 'bold 25px sans-serif';
          ctx.fillText(spec.name.slice(0, 24), w / 2, 114);
          ctx.fillStyle = '#047857';
          ctx.font = 'bold 29px sans-serif';
          ctx.fillText(`Rp ${(spec.price / 1_000_000).toFixed(1)} jt`, w / 2, 158);
        } else {
          ctx.fillStyle = '#1e293b';
          ctx.font = 'bold 25px sans-serif';
          ctx.fillText('LAHAN EKSPANSI', w / 2, 114);
          ctx.fillStyle = '#b45309';
          ctx.font = 'bold 27px sans-serif';
          ctx.fillText('Segera Hadir', w / 2, 158);
        }
      });
      this.signTextures.push(signTex);
      const signPostL = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), woodMat);
      signPostL.position.set(-0.75, 0.92, signZ + 0.06);
      const signPostR = new THREE.Mesh(new THREE.BoxGeometry(0.12, 1.85, 0.12), woodMat);
      signPostR.position.set(0.75, 0.92, signZ + 0.06);
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 1.1, 0.09),
        new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 })
      );
      signBoard.position.set(0, 1.65, signZ);
      lockedGroup.add(signPostL, signPostR, signBoard);
      plotRoot.add(lockedGroup);

      // --- B. Tampilan sesudah dibeli: Full Lahan Tanah lebar (3 bedeng tanah subur panjang) ---
      const unlockedGroup = new THREE.Group();
      unlockedGroup.visible = false;
      const soilPad = new THREE.Mesh(new THREE.BoxGeometry(hw * 2 - 0.2, 0.08, hd * 2 - 0.1), soilMat);
      soilPad.position.set(0, 0.04, 0);
      unlockedGroup.add(soilPad);
      const bedLen = hw * 2 - 0.7;
      for (const bz of [-1.02, 0, 1.02]) {
        const frame = new THREE.Mesh(new THREE.BoxGeometry(bedLen, 0.16, 0.84), woodMat);
        frame.position.set(0, 0.12, bz);
        const soil = new THREE.Mesh(new THREE.BoxGeometry(bedLen - 0.2, 0.08, 0.72), soilMat);
        soil.position.set(0, 0.21, bz);
        unlockedGroup.add(frame, soil);
      }
      const crops = new THREE.InstancedMesh(cropGeo, leafMat, CROPS_PER_ROW * CROP_ROW_COUNT);
      let idx = 0;
      for (let row = 0; row < CROP_ROW_COUNT; row++) {
        const bz = -1.02 + row * 1.02;
        for (let c = 0; c < CROPS_PER_ROW; c++) {
          scratch.position.set(-9.72 + c * 0.72, 0.41, bz);
          scratch.rotation.set(0, c * 0.55, 0);
          scratch.scale.set(1.05, 1.1, 1.05);
          scratch.updateMatrix();
          crops.setMatrixAt(idx++, scratch.matrix);
        }
      }
      crops.instanceMatrix.needsUpdate = true;
      unlockedGroup.add(crops);

      // Penanda kuning kecil melayang saat panen siap diambil
      const readyBeacon = new THREE.Mesh(beaconGeo, beaconMat);
      readyBeacon.position.set(0, 2.85, -0.6);
      readyBeacon.visible = false;
      unlockedGroup.add(readyBeacon);

      plotRoot.add(unlockedGroup);
      this.group.add(plotRoot);

      // Trigger interaktif di sisi utara (dekat jalan setapak kerikil)
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2, 2.4, hd * 2 + 0.4),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(place.x, 1.2, place.z - 0.3);
      tagInteractable(trigger, {
        id: `left_lot_exp_${place.id}`,
        kind: 'left_lot_expansion_plot',
        label: '🪧 Tanah Dijual — Lahan Ekspansi',
        expansionPlotId: place.id,
      });
      this.group.add(trigger);
      this.interactables.push(trigger);

      // Collider lahan lebar agar pemain berjalan di jalan setapak tanpa menembus pagar/bedeng
      this.colliders.push({
        minX: place.x - hw - 0.04,
        maxX: place.x + hw + 0.04,
        minZ: place.z - hd - 0.02,
        maxZ: place.z + hd + 0.02,
        floor: 1,
      });

      this.handles.push({
        id: place.id,
        lockedGroup,
        unlockedGroup,
        readyBeacon,
      });
    }
  }

  /** Sinkronkan tampilan lahan ekspansi tunggal dengan state ekspansi (nol alokasi). */
  public syncState(expansion?: LeftLotExpansionState | null): void {
    for (let i = 0; i < this.handles.length; i++) {
      const h = this.handles[i];
      const plot = expansion?.plots?.[h.id];
      // Save lama bisa membuka petak lain tanpa lahan utama — tetap tampilkan lahan ini terbuka.
      const unlocked = Boolean(
        plot?.unlocked ||
          expansion?.plots?.greenhouse?.unlocked ||
          expansion?.plots?.fruit_orchard?.unlocked ||
          expansion?.plots?.fish_smokehouse?.unlocked
      );
      h.lockedGroup.visible = !unlocked;
      h.unlockedGroup.visible = unlocked;
      const ready =
        (plot?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.greenhouse?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.fruit_orchard?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.fish_smokehouse?.readyBatches ?? 0) > 0;
      h.readyBeacon.visible = unlocked && ready;
    }
  }

  /** Sinkronkan nuansa cuaca pada daun tanaman (nol alokasi). */
  public syncWeather(weather: ExpansionWeatherMode): void {
    const isSnow = weather === 'snow';
    const isRain = weather === 'rain';
    for (let i = 0; i < this.foliageMats.length; i++) {
      this.foliageMats[i].color.setHex(isSnow ? 0x8bb0a6 : isRain ? 0x267336 : 0x358c44);
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
    for (let i = 0; i < this.signTextures.length; i++) {
      this.signTextures[i].dispose();
    }
  }
}
