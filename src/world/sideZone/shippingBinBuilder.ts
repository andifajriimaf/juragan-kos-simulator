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

    const crateWoodMat = new THREE.MeshStandardMaterial({ color: 0xa46634, roughness: 0.86 });
    const darkTrimMat = new THREE.MeshStandardMaterial({ color: 0x693d1d, roughness: 0.88 });
    const ironBandMat = new THREE.MeshStandardMaterial({ color: 0x475569, roughness: 0.55, metalness: 0.45 });
    const crateInsideMat = new THREE.MeshStandardMaterial({ color: 0x452813, roughness: 0.94 });

    // Kaki kotak kayu di 4 sudut (Y = 0.00..0.10, jelas di atas rumput -0.04)
    const footGeo = new THREE.BoxGeometry(0.14, 0.1, 0.14);
    for (const fx of [-0.52, 0.52]) {
      for (const fz of [-0.32, 0.32]) {
        const foot = new THREE.Mesh(footGeo, darkTrimMat);
        foot.position.set(fx, 0.05, fz);
        foot.castShadow = true;
        foot.receiveShadow = true;
        this.group.add(foot);
      }
    }

    // Badan kotak pengiriman utama (Y = 0.10..0.86)
    const body = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.76, 0.84), crateWoodMat);
    body.position.set(0, 0.48, 0);
    body.castShadow = true;
    body.receiveShadow = true;
    this.group.add(body);

    // Bagian dalam kotak gelap tipis di atas badan (Y = 0.87, terpisah dari body 0.86 -> nol z-fighting)
    const innerTop = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.02, 0.72), crateInsideMat);
    innerTop.position.set(0, 0.87, 0);
    this.group.add(innerTop);

    // Bingkai sudut vertikal & sabuk besi horizontal (menonjol 0.025m -> nol z-fighting)
    const cornerGeo = new THREE.BoxGeometry(0.08, 0.78, 0.08);
    for (const cx of [-0.6, 0.6]) {
      for (const cz of [-0.4, 0.4]) {
        const post = new THREE.Mesh(cornerGeo, darkTrimMat);
        post.position.set(cx, 0.48, cz);
        post.castShadow = true;
        this.group.add(post);
      }
    }
    const bandGeo = new THREE.BoxGeometry(1.29, 0.06, 0.89);
    for (const by of [0.28, 0.68]) {
      const band = new THREE.Mesh(bandGeo, ironBandMat);
      band.position.set(0, by, 0);
      this.group.add(band);
    }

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
    const lidBoard = new THREE.Mesh(new THREE.BoxGeometry(1.32, 0.09, 0.9), darkTrimMat);
    lidBoard.position.set(0, 0.045, 0.42);
    lidBoard.castShadow = true;
    lidBoard.receiveShadow = true;
    this.lidPivot.add(lidBoard);

    const handle = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.05, 0.07), ironBandMat);
    handle.position.set(0, 0.095, 0.81);
    this.lidPivot.add(handle);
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
