// Visual 3D Lahan Ekspansi Tunggal yang Dilebarkan di Lahan Kiri (Kebun & Danau):
// - Sebelum dibeli: pagar patok ringan keliling lahan + 1 papan kayu "TANAH DIJUAL" di tengah
// - Sesudah dibeli: Full Lahan Tanah lebar yang bisa diperluas ke belakang (3 tingkat luas:
//   makin tinggi tingkatnya, tanah & bedeng makin panjang ke belakang + tanaman InstancedMesh)
// Penjualan & perluasan lahan diatur dari tab "Lahan Ekspansi" di halaman Kebun KosKita
// (lihat EXPANSION_SALE_OPEN) — papan di dunia tetap jadi penanda lokasi lahannya.
// Zero allocation di syncState() / syncWeather(), 0 shadow caster prop kecil, .dispose() lengkap.

import * as THREE from 'three';
import { Kit } from './gardenKit.ts';
import { expansionRows, expansionFence, saleSignTrim } from './expansionGarden.ts';
import type { AABB } from '../KosWorld';
import type { LeftLotExpansionPlotId, LeftLotExpansionState } from '../../types';
import { makeCanvasTexture, tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';
import {
  EXPANSION_LAND_MAX_LEVEL,
  EXPANSION_PLOT_SPECS,
  EXPANSION_SALE_OPEN,
  MAIN_EXPANSION_PLOT_ID,
  getExpansionLandLevel,
  getExpansionLandLevelSpec,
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

const BED_ROW_MARGIN = 0.68;
const BED_ROW_FALLBACK_SPACING = 1.02;
const TRIGGER_FRONT_OVERHANG = 0.3;
const TRIGGER_DEPTH_PADDING = 0.4;

interface PlotVisualHandle {
  readonly id: LeftLotExpansionPlotId;
  readonly lockedGroup: THREE.Group;
  readonly unlockedLevelGroups: readonly THREE.Group[];
  readonly readyBeacon: THREE.Mesh;
  readonly trigger: THREE.Mesh;
  readonly collider: AABB;
  readonly frontWorldZ: number;
  readonly triggerBaseDepth: number;
  lastAppliedLevel: number;
}

export class LeftLotExpansionBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly handles: PlotVisualHandle[] = [];
  private readonly foliageMats: THREE.MeshStandardMaterial[] = [];

  constructor() {
    this.group.name = 'left_lot_expansion_single_wide';

    const {beds,leaves,mat} = expansionRows();
    const leafMat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9});
    this.foliageMats.push(leafMat);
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
      // Papan kayu "TANAH DIJUAL" besar & kontras tinggi tepat di tepi jalan (langsung terlihat jelas)
      const signZ = -hd + 0.48;
      const signTex = makeCanvasTexture(384, 192, (ctx, w, h) => {
        ctx.fillStyle = '#fff1cc';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#a4452b';
        ctx.fillRect(10, 10, w - 20, 62);
        ctx.strokeStyle = '#a66a37';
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
      const sale = new Kit(lockedGroup,mat);
      expansionFence(sale,hw,-hd+.1,hd-.1,true);
      saleSignTrim(sale,signZ);
      sale.finish();
      const signBoard = new THREE.Mesh(
        new THREE.BoxGeometry(2.2, 1.1, 0.09),
        new THREE.MeshStandardMaterial({ map: signTex, emissiveMap: signTex, emissive: 0x777777, roughness: 0.72 })
      );
      signBoard.position.set(0, 1.65, signZ);
      lockedGroup.add(signBoard);
      plotRoot.add(lockedGroup);

      // --- B. Tampilan sesudah dibeli: Full Lahan Tanah berjenjang (makin luas ke belakang) ---
      const frontZ = -hd;
      const unlockedLevelGroups: THREE.Group[] = [];
      for (let lv = 1; lv <= EXPANSION_LAND_MAX_LEVEL; lv++) {
        const levelSpec = getExpansionLandLevelSpec(lv);
        const depth = levelSpec.depthMeters;
        const rows = levelSpec.bedRows;
        const levelGroup = new THREE.Group();
        levelGroup.visible = false;

        const field = new Kit(levelGroup,mat);
        field.box(0xba8959,0,.04,frontZ+depth/2,hw*2-.2,.08,depth-.1);
        expansionFence(field,hw,frontZ+.1,frontZ+depth-.1,false);
        field.finish();
        const rowSpacing = rows > 1 ? (depth - BED_ROW_MARGIN * 2) / (rows - 1) : BED_ROW_FALLBACK_SPACING;
        const frames = new THREE.InstancedMesh(beds,mat,rows);
        const crops = new THREE.InstancedMesh(leaves,leafMat,rows);
        for (let r=0;r<rows;r++) {
          scratch.position.set(0,0,frontZ+BED_ROW_MARGIN+r*rowSpacing);
          scratch.rotation.y = r%2 ? Math.PI : 0;
          scratch.updateMatrix();
          frames.setMatrixAt(r,scratch.matrix);
          crops.setMatrixAt(r,scratch.matrix);
          crops.setColorAt(r,new THREE.Color([0xf4ffdf,0xe4fbed,0xffefc5][r%3]));
        }
        frames.receiveShadow=true;
        levelGroup.add(frames,crops);
        plotRoot.add(levelGroup);
        unlockedLevelGroups.push(levelGroup);
      }

      // Penanda kuning kecil melayang saat panen siap diambil
      const readyBeacon = new THREE.Mesh(beaconGeo, beaconMat);
      readyBeacon.position.set(0, 2.85, -0.6);
      readyBeacon.visible = false;
      plotRoot.add(readyBeacon);

      this.group.add(plotRoot);

      // Trigger interaktif di sisi utara (dekat jalan setapak kerikil); ikut memanjang saat lahan diperluas
      const triggerBaseDepth = hd * 2 + TRIGGER_DEPTH_PADDING;
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(hw * 2, 2.4, triggerBaseDepth),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(place.x, 1.2, place.z - TRIGGER_FRONT_OVERHANG);
      tagInteractable(trigger, {
        id: `left_lot_exp_${place.id}`,
        kind: 'left_lot_expansion_plot',
        label: '🌿 Lahan Ekspansi — Buka di Halaman Kebun',
        expansionPlotId: place.id,
      });
      this.group.add(trigger);
      this.interactables.push(trigger);

      // Collider lahan lebar agar pemain berjalan di jalan setapak tanpa menembus pagar/bedeng
      const collider: AABB = {
        minX: place.x - hw - 0.04,
        maxX: place.x + hw + 0.04,
        minZ: place.z - hd - 0.02,
        maxZ: place.z + hd + 0.02,
        floor: 1,
      };
      this.colliders.push(collider);

      this.handles.push({
        id: place.id,
        lockedGroup,
        unlockedLevelGroups,
        readyBeacon,
        trigger,
        collider,
        frontWorldZ: place.z + frontZ,
        triggerBaseDepth,
        lastAppliedLevel: 1,
      });
    }
  }

  /** Sinkronkan tampilan lahan ekspansi tunggal & luasnya dengan state ekspansi (nol alokasi). */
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
      const level = getExpansionLandLevel(plot);
      for (let lv = 0; lv < h.unlockedLevelGroups.length; lv++) {
        h.unlockedLevelGroups[lv].visible = unlocked && lv === level - 1;
      }
      const ready =
        (plot?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.greenhouse?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.fruit_orchard?.readyBatches ?? 0) > 0 ||
        (expansion?.plots?.fish_smokehouse?.readyBatches ?? 0) > 0;
      h.readyBeacon.visible = unlocked && ready;

      if (h.lastAppliedLevel !== level) {
        h.lastAppliedLevel = level;
        const depth = getExpansionLandLevelSpec(level).depthMeters;
        h.trigger.position.z = h.frontWorldZ + depth / 2 - TRIGGER_FRONT_OVERHANG;
        h.trigger.scale.z = (depth + TRIGGER_DEPTH_PADDING) / h.triggerBaseDepth;
        h.collider.maxZ = h.frontWorldZ + depth + 0.02;
      }
    }
  }

  /** Sinkronkan nuansa cuaca pada daun tanaman (nol alokasi). */
  public syncWeather(weather: ExpansionWeatherMode): void {
    const isSnow = weather === 'snow';
    const isRain = weather === 'rain';
    for (let i = 0; i < this.foliageMats.length; i++) {
      this.foliageMats[i].color.setHex(isSnow ? 0xb6d5e6 : isRain ? 0xabc6b9 : 0xffffff);
    }
  }

  public dispose(): void {
    this.group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    disposeObject3D(this.group);
  }
}
