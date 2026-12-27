import { Kit } from './gardenKit.ts';
// Visual 3D ringan untuk Kotak Kirim (Shipping Bin ala Harvest Moon) di Lahan Kiri.
// Berdiri di samping pintu masuk kebun, lengkap dengan tutup kotak yang membuka sedikit
// + bungkusan panen/ikan saat terisi, papan tanda kayu "KOTAK KIRIM", nol z-fighting,
// zero-allocation di syncState(), dan dispose() bersih.

import * as THREE from 'three';
import type { AABB } from '../KosWorld';
import type { LeftLotShippingBinState } from '../../types';
import { calculateShippingBinPayout } from '../../game/sideZone/shippingBinRules.ts';
import { makeCanvasTexture, tagInteractable } from '../kosUtils.ts';
import { disposeObject3D } from '../disposeObject.ts';

const BIN_X = -3.45;
const BIN_Z = 3.25;

/** Konstanta tata letak untuk menjamin papan "KOTAK KIRIM" tidak pernah menabrak badan/tutup kotak. */
export const SHIPPING_BIN_LAYOUT = {
  crateHalfWidth: 0.62,
  lidHalfWidth: 0.66,
  signCenterX: 1.56,
  signHalfWidth: 0.45,
} as const;

export class ShippingBinBuilder {
  public readonly group = new THREE.Group();
  public readonly colliders: AABB[] = [];
  public readonly interactables: THREE.Object3D[] = [];

  private readonly lidPivot = new THREE.Group();
  private readonly filledBundleGroup = new THREE.Group();
  private readonly trigger: THREE.Mesh;
  private readonly hotItemCanvas: HTMLCanvasElement | null;
  private readonly hotItemTex: THREE.CanvasTexture | null;
  private lastHotItemKey = '';

  constructor() {
    this.group.position.set(BIN_X, 0, BIN_Z);

    const timber = new THREE.MeshStandardMaterial({vertexColors:true, roughness:.86});
    const darkTrimMat = new THREE.MeshStandardMaterial({color:0x744327, roughness:.88});
    const crate = new Kit(this.group,timber);
    const rim = 0x73442a, brass = 0xeab962, strap = 0x355953;
    crate.box(0x502f22,0,.48,0,1.21,.76,.81);
    for (const x of [-.59,.59]) {
      for (const z of [-.4,.4]) {
        crate.box(rim,x,.44,z,.104,.87,.104);
        for (const y of [.22,.73]) crate.ball(brass,x,y,z*1.158,.025,.025,.015);
      }
    }
    for (let i=0;i<5;i++) {
      crate.box([0xb7703a,0xcf8749,0xc47c40][i%3],0,.18+.15*i,0,1.245,.141,.846);
    }
    for (const y of [.22,.73]) crate.box(strap,0,y,0,1.29,.058,.912);
    crate.box(0x48291c,0,.864,0,1.18,.018,.8);
    // Brass inset and a sprout emblem on the front.
    crate.box(rim,0,.48,.432,.43,.33,.03);
    crate.box(0xffdf99,0,.48,.455,.38,.28,.02);
    crate.box(0x376541,0,.447,.47,.021,.13,.018);
    for (const side of [-1,1]) {
      const leaf = new THREE.IcosahedronGeometry(1,0).scale(.088,.043,.021);
      crate.add(leaf,side>0?0x588442:0x387049,side*.066,.523,.474,0,0,side*.53);
    }
    crate.finish(true);

    // Bungkusan sayur & keranjang ikan yang mengintip saat kotak ada isinya
    const vegBundleMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.85 });
    const tomatoBundleMat = new THREE.MeshStandardMaterial({ color: 0xef4444, roughness: 0.7 });
    const fishBasketMat = new THREE.MeshStandardMaterial({ color: 0x38bdf8, roughness: 0.55 });

    const vegMesh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.18, 0), vegBundleMat);
    vegMesh.position.set(-0.28, 0.91, 0.04);
    vegMesh.scale.set(1.2, 0.75, 1.0);
    this.filledBundleGroup.add(vegMesh);

    const tomMesh = new THREE.Mesh(new THREE.SphereGeometry(0.13, 8, 6), tomatoBundleMat);
    tomMesh.position.set(0.02, 0.9, 0.1);
    this.filledBundleGroup.add(tomMesh);

    const fishMesh = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.14, 0.24), fishBasketMat);
    fishMesh.position.set(0.3, 0.92, -0.02);
    fishMesh.rotation.y = 0.22;
    this.filledBundleGroup.add(fishMesh);

    this.filledBundleGroup.visible = false;
    this.group.add(this.filledBundleGroup);

    // Tutup kotak berengsel di sisi belakang (z = -0.42, y = 0.88)
    this.lidPivot.position.set(0, 0.88, -0.42);
    const lid = new Kit(this.lidPivot,timber);
    lid.box(rim,0,.038,.42,1.32,.074,.9);
    for (let i=0;i<6;i++) {
      lid.box(i%2?0xd89553:0xbf743e,0,.09,.052+i*.147,1.29,.034,.139);
    }
    for (const x of [-.49,.49]) lid.box(strap,x,.113,.42,.064,.023,.885);
    for (const x of [-.113,.113]) lid.box(brass,x,.13,.76,.035,.058,.045);
    lid.box(brass,0,.166,.76,.26,.033,.052);
    lid.finish(true);
    this.group.add(this.lidPivot);

    // Papan tanda kayu "KOTAK KIRIM" berdiri terpisah rapi di samping kotak (clearance +0.45 m dari tutup kotak)
    const signX = SHIPPING_BIN_LAYOUT.signCenterX;
    const signPost = new THREE.Mesh(new THREE.BoxGeometry(0.09, 1.15, 0.09), darkTrimMat);
    signPost.position.set(signX, 0.575, -0.05);
    signPost.castShadow = true;
    this.group.add(signPost);

    const signTex = makeCanvasTexture(280, 140, (ctx, w, h) => {
      ctx.fillStyle = '#fef3c7';
      ctx.fillRect(0, 0, w, h);
      ctx.strokeStyle = '#92400e';
      ctx.lineWidth = 8;
      ctx.strokeRect(6, 6, w - 12, h - 12);
      ctx.fillStyle = '#78350f';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText('KOTAK KIRIM', w / 2, 56);
      ctx.fillStyle = '#15803d';
      ctx.font = 'bold 20px sans-serif';
      ctx.fillText('Jemput Pagi · +15–25%', w / 2, 102);
    });
    const signMat = new THREE.MeshStandardMaterial({ map: signTex, roughness: 0.72 });
    const signBoard = new THREE.Mesh(
      new THREE.BoxGeometry(SHIPPING_BIN_LAYOUT.signHalfWidth * 2, 0.48, 0.07),
      signMat
    );
    signBoard.position.set(signX, 1.05, -0.01);
    signBoard.castShadow = true;
    this.group.add(signBoard);

    // Papan kanvas 3D "🔥 Hot Item Hari Ini" (pre-allocated, nol alokasi di sync)
    const hotX = -1.42;
    const hotPost = new THREE.Mesh(new THREE.BoxGeometry(0.08, 1.25, 0.08), darkTrimMat);
    hotPost.position.set(hotX, 0.625, -0.05);
    hotPost.castShadow = true;
    this.group.add(hotPost);

    if (typeof document !== 'undefined') {
      const c = document.createElement('canvas');
      c.width = 320;
      c.height = 160;
      this.hotItemCanvas = c;
      this.hotItemTex = new THREE.CanvasTexture(c);
      this.hotItemTex.colorSpace = THREE.SRGBColorSpace;
      const hotMat = new THREE.MeshStandardMaterial({ map: this.hotItemTex, roughness: 0.68 });
      const hotBoard = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.56, 0.07), hotMat);
      hotBoard.position.set(hotX, 1.16, -0.01);
      hotBoard.castShadow = true;
      this.group.add(hotBoard);
      this.syncHotItem('🔥', 'Cek Kotak Kirim');
    } else {
      this.hotItemCanvas = null;
      this.hotItemTex = null;
    }

    // Collider terpisah & pas badan untuk kotak kayu dan tiang papan (nol penghalang tak terlihat di depan papan)
    this.colliders.push(
      {
        minX: BIN_X - 0.72,
        maxX: BIN_X + 0.72,
        minZ: BIN_Z - 0.52,
        maxZ: BIN_Z + 0.52,
        floor: 1,
      },
      {
        minX: BIN_X + 0.72,
        maxX: BIN_X + signX + SHIPPING_BIN_LAYOUT.signHalfWidth + 0.04,
        minZ: BIN_Z - 0.14,
        maxZ: BIN_Z + 0.14,
        floor: 1,
      }
    );

    // Trigger interaktif kotak kirim
    const triggerMat = new THREE.MeshBasicMaterial({ visible: false });
    this.trigger = new THREE.Mesh(new THREE.BoxGeometry(2.5, 1.7, 1.9), triggerMat);
    this.trigger.position.set(0.25, 0.85, 0.15);
    tagInteractable(this.trigger, {
      id: 'left_lot_shipping_bin',
      kind: 'left_lot_shipping_bin',
      label: 'Kotak Kirim · Kosong',
    });
    this.group.add(this.trigger);
    this.interactables.push(this.trigger);
  }

  /** Sinkronkan tutup kotak, isi bungkusan, dan label interaksi tanpa alokasi GPU. */
  public syncState(bin?: LeftLotShippingBinState | null): void {
    const quote = calculateShippingBinPayout(bin);
    const hasItems = quote.itemCount > 0;
    this.filledBundleGroup.visible = hasItems;
    this.lidPivot.rotation.x = hasItems ? -0.32 : 0;

    const label = hasItems
      ? `Kotak Kirim · ${quote.itemCount} item (+${quote.bonusPercent}%)`
      : 'Kotak Kirim · Jemput Pagi Bang Ucok';
    const info = this.trigger.userData.interactable as { label?: string } | undefined;
    if (info) {
      info.label = label;
    }
  }

  /** Perbarui papan 3D "🔥 Hot Item Hari Ini" tanpa alokasi GPU baru (hanya gambar ulang bila item berganti). */
  public syncHotItem(emoji: string, label: string): void {
    const key = `${emoji}|${label}`;
    if (key === this.lastHotItemKey || !this.hotItemCanvas || !this.hotItemTex) return;
    this.lastHotItemKey = key;
    const ctx = this.hotItemCanvas.getContext('2d');
    if (!ctx) return;
    const w = this.hotItemCanvas.width;
    const h = this.hotItemCanvas.height;
    ctx.fillStyle = '#fff7ed';
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ea580c';
    ctx.fillRect(8, 8, w - 16, 48);
    ctx.strokeStyle = '#9a3412';
    ctx.lineWidth = 8;
    ctx.strokeRect(4, 4, w - 8, h - 8);
    ctx.fillStyle = '#ffffff';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('🔥 HOT ITEM HARI INI', w / 2, 41);
    ctx.fillStyle = '#7c2d12';
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(`${emoji} ${label.slice(0, 18)}`, w / 2, 98);
    ctx.fillStyle = '#15803d';
    ctx.font = 'bold 22px sans-serif';
    ctx.fillText('Bonus +35% Bang Ucok!', w / 2, 136);
    this.hotItemTex.needsUpdate = true;
  }

  public dispose(): void {
    disposeObject3D(this.group);
    this.hotItemTex?.dispose();
  }
}
