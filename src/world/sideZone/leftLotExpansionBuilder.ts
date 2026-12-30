// Lahan kosong memanjang ke belakang. Save lama mempertahankan lebar bedeng asli.
import { makeLotFence, makeLockedSign } from '../tropicalLot.ts';
import { SALE_LOT } from '../../game/sideZone/lakeMapLayout.ts';
import { EXPANSION_SALE_OPEN } from '../../game/sideZone/leftLotExpansionRules.ts';
import { makeGateSignTexture } from './gateSignBoard.ts';
import * as THREE from 'three';
import { Kit } from './gardenKit.ts';
import { expansionRows, expansionFence } from './expansionGarden.ts';
import type { AABB } from '../KosWorld';
import type { LeftLotExpansionPlotId, LeftLotExpansionState } from '../../types';
import { tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';
import {
  EXPANSION_LAND_MAX_LEVEL,
  MAIN_EXPANSION_PLOT_ID,
  getExpansionLandLevel,
  getExpansionLandLevelSpec,
} from '../../game/sideZone/leftLotExpansionRules.ts';

export type ExpansionWeatherMode = 'sunny' | 'rain' | 'cloudy';

export interface ExpansionLotPlacement {
  readonly id: LeftLotExpansionPlotId;
  readonly x: number;
  readonly z: number;
  readonly halfWidth: number;
  readonly halfDepth: number;
}

const SIGN_OFFSET = 0.87;
const SIGN_WIDTH = 2.35;
const OWNED_HALF_WIDTH = (SALE_LOT.maxX - SALE_LOT.minX) / 2;
export const EXPANSION_PLOT_PLACEMENTS: readonly ExpansionLotPlacement[] = [
  { id: MAIN_EXPANSION_PLOT_ID, x: (SALE_LOT.minX + SALE_LOT.maxX) / 2, z: (SALE_LOT.minZ + SALE_LOT.maxZ) / 2, halfWidth: OWNED_HALF_WIDTH, halfDepth: (SALE_LOT.maxZ - SALE_LOT.minZ) / 2 },
];

const BED_ROW_MARGIN = 0.68;
const BED_ROW_FALLBACK_SPACING = 1.02;

interface PlotVisualHandle {
  readonly id: LeftLotExpansionPlotId;
  readonly lockedGroup: THREE.Group;
  readonly permanent: THREE.Group;
  readonly unlockedLevelGroups: readonly THREE.Group[];
  readonly readyBeacon: THREE.Mesh;
  readonly trigger: THREE.Mesh;
  readonly collider: AABB;
  readonly frontWorldZ: number;
  lastAppliedLevel: number;
}

export class LeftLotExpansionBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly handles: PlotVisualHandle[] = [];
  private readonly foliageMats: THREE.MeshStandardMaterial[] = [];

  constructor() {
    this.group.name = 'left_lot_expansion';

    const {beds,leaves,mat} = expansionRows();
    const leafMat = new THREE.MeshStandardMaterial({vertexColors:true,side:THREE.DoubleSide,roughness:.9});
    this.foliageMats.push(leafMat);
    const beaconGeo = new THREE.OctahedronGeometry(0.18, 0);
    const beaconMat = new THREE.MeshBasicMaterial({ color: 0xfacc15 });

    const scratch = new THREE.Object3D();

    for (let pIdx = 0; pIdx < EXPANSION_PLOT_PLACEMENTS.length; pIdx++) {
      const place = EXPANSION_PLOT_PLACEMENTS[pIdx];
      const hw = place.halfWidth;
      const hd = place.halfDepth;
      const plotRoot = new THREE.Group();
      plotRoot.position.set(place.x, 0, place.z);

      const lockedGroup = new THREE.Group();
      makeLotFence()(lockedGroup, 0, 0, hw * 2, hd * 2, true);
      const saleSign = makeLockedSign()(0, -hd + SIGN_OFFSET, Math.PI);
      const label = saleSign.children.find(child => child instanceof THREE.Mesh && !(child instanceof THREE.InstancedMesh));
      if (label instanceof THREE.Mesh && label.material instanceof THREE.MeshStandardMaterial) {
        label.material.map?.dispose();
        label.material.map = makeGateSignTexture(2.26, 1.22, EXPANSION_SALE_OPEN
          ? { title: 'TANAH DIJUAL', subtitle: 'Lahan Usaha' }
          : { title: 'LAHAN USAHA', subtitle: 'Segera Hadir' });
        const faces = new THREE.InstancedMesh(label.geometry, label.material, 2);
        faces.setMatrixAt(0, new THREE.Matrix4().makeTranslation(0, 0, label.position.z));
        faces.setMatrixAt(1, new THREE.Matrix4().makeRotationY(Math.PI).setPosition(0, 0, -label.position.z));
        faces.position.y = label.position.y;
        saleSign.remove(label);
        saleSign.add(faces);
        label.material.needsUpdate = true;
      }
      lockedGroup.add(saleSign);
      // Permanent lot perimeter also separates the main field after purchase.
      const permanent = new THREE.Group();
      const lotBoundary = new Kit(permanent, mat);
      expansionFence(lotBoundary, hw, -hd, hd);
      for (const y of [.32,.61]) lotBoundary.box(0xd89a57,0,y,-hd,hw*2,.094,.08);
      lotBoundary.finish();
      plotRoot.add(permanent);
      permanent.visible = false;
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
        field.box(0xba8959,0,.04,frontZ+depth/2,OWNED_HALF_WIDTH*2-.2,.08,depth-.1);

        field.finish();
        const rowSpacing = rows > 1 ? (depth - BED_ROW_MARGIN * 2) / (rows - 1) : BED_ROW_FALLBACK_SPACING;
        const frames = new THREE.InstancedMesh(beds,mat,rows);
        const crops = new THREE.InstancedMesh(leaves,leafMat,rows);
        for (let r=0;r<rows;r++) {
          scratch.position.set(0,0,frontZ+BED_ROW_MARGIN+r*rowSpacing);
          scratch.rotation.y = r%2 ? Math.PI : 0;
          scratch.scale.set(OWNED_HALF_WIDTH / 11.2,1,1);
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
      readyBeacon.position.set(0, 2.85, frontZ + 1.1);
      readyBeacon.visible = false;
      plotRoot.add(readyBeacon);

      this.group.add(plotRoot);

      // Trigger interaktif di sisi utara (dekat jalan setapak kerikil); ikut memanjang saat lahan diperluas
      const trigger = new THREE.Mesh(
        new THREE.BoxGeometry(SIGN_WIDTH, 3, 1),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      trigger.position.set(place.x, 1.5, place.z - hd + SIGN_OFFSET);
      tagInteractable(trigger, {
        id: `left_lot_exp_${place.id}`,
        kind: 'future_lot_sale',
        label: 'Lahan',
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
        permanent,
        unlockedLevelGroups,
        readyBeacon,
        trigger,
        collider,
        frontWorldZ: place.z + frontZ,
        lastAppliedLevel: 0,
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
      h.permanent.visible = unlocked;
      const level = unlocked ? getExpansionLandLevel(plot) : 0;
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
        const place = EXPANSION_PLOT_PLACEMENTS[i];
        const width = unlocked ? OWNED_HALF_WIDTH : place.halfWidth;
        h.trigger.userData.interactable.kind = unlocked ? 'left_lot_expansion_plot' : 'future_lot_sale';
        h.trigger.position.z = h.frontWorldZ + SIGN_OFFSET;
        h.trigger.scale.x = unlocked ? Math.min(4, width * 2 / SIGN_WIDTH) : 1;
        h.trigger.scale.z = 1;
        h.collider.minX = place.x - width - 0.04;
        h.collider.maxX = place.x + width + 0.04;
        h.collider.maxZ = SALE_LOT.maxZ + 0.02;
      }
    }
  }

  /** Sinkronkan nuansa cuaca pada daun tanaman (nol alokasi). */
  public syncWeather(weather: ExpansionWeatherMode): void {
    const isRain = weather === 'rain';
    for (let i = 0; i < this.foliageMats.length; i++) {
      this.foliageMats[i].color.setHex(isRain ? 0xabc6b9 : 0xffffff);
    }
  }

  public dispose(): void {
    this.group.traverse(o => { if (o instanceof THREE.InstancedMesh) o.dispose(); });
    disposeObject3D(this.group);
  }
}
