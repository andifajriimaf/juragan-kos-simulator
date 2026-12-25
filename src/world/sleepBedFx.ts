// Efek visual Juragan tidur di kasur Rumah Juragan: selimut yang menutupi badan
// (naik-turun mengikuti napas) & balon "Zzz" yang melayang di atas bantal.
// Semua mesh/material dibuat sekali di constructor; update() hanya mengubah
// angka (zero-allocation di render loop).

import * as THREE from 'three';
import { disposeSprite, makeBadgeSprite } from './kosUtils';
import { OWNER_ROOM_BED_LOCAL } from '../game/core/ownerRoom.ts';

// Selimut tidur memakai koordinat lokal kasur (lihat `ownerRoomFurniture.buildOwnerBed`).
const DUVET_WIDTH = 1.14;
const DUVET_HEIGHT = 0.34;
const DUVET_DEPTH = 1.05;
/** Dasar selimut menutup selimut kasur yang sudah ada (puncaknya y 0,655). */
const DUVET_BASE_Y = 0.62;
/** Tengah selimut digeser ke arah kaki kasur supaya dada & kepala tetap terlihat. */
const DUVET_CENTER_Z = 0.28;
const DUVET_COLOR = 0x4c8aa3; // senada dengan selimut kasur Rumah Juragan
const DUVET_ROUGHNESS = 0.92;
/** Seberapa banyak selimut mengembang saat Juragan menarik napas (rasio tinggi). */
const DUVET_BREATH_SCALE = 0.09;
/** Rentang `lieBlend` saat selimut mulai menutupi kaki sampai menutup penuh. */
const DUVET_COVER_START = 0.5;
const DUVET_COVER_END = 0.98;

// Balon "Zzz" melayang naik di atas bantal.
const ZZZ_COUNT = 2;
const ZZZ_PERIOD_SEC = 1.9;
const ZZZ_RISE = 0.5;
const ZZZ_DRIFT_X = 0.22;
const ZZZ_BASE_Y = 1.06;
const ZZZ_BASE_SCALE = 0.5;
const ZZZ_SCALE_GROW = 0.22;
/** Rasio tinggi/lebar sprite badge "Zzz" (mengikuti `makeBadgeSprite`). */
const ZZZ_BADGE_ASPECT = 0.9;
/** Z lokal bantal di kasur Rumah Juragan (lihat `ownerRoomFurniture`). */
const BED_PILLOW_LOCAL_Z = -0.74;

function smooth01(v: number): number {
  const t = v < 0 ? 0 : v > 1 ? 1 : v;
  return t * t * (3 - 2 * t);
}

export class SleepBedFx {
  public readonly group = new THREE.Group();
  private readonly duvet: THREE.Mesh;
  private readonly duvetMat: THREE.MeshStandardMaterial;
  private readonly zzz: THREE.Sprite[] = [];
  private readonly zzzMats: THREE.SpriteMaterial[] = [];
  private clock = 0;

  constructor() {
    this.group.name = 'ownerBedSleepFx';
    this.group.visible = false;
    this.group.userData.noOcclusion = true;

    const duvetGeo = new THREE.BoxGeometry(DUVET_WIDTH, DUVET_HEIGHT, DUVET_DEPTH);
    // Origin di dasar kotak supaya animasi napas mengembang ke atas dari kasur.
    duvetGeo.translate(0, DUVET_HEIGHT / 2, 0);
    this.duvetMat = new THREE.MeshStandardMaterial({ color: DUVET_COLOR, roughness: DUVET_ROUGHNESS });
    this.duvet = new THREE.Mesh(duvetGeo, this.duvetMat);
    this.duvet.position.set(
      OWNER_ROOM_BED_LOCAL.x,
      DUVET_BASE_Y,
      OWNER_ROOM_BED_LOCAL.z + DUVET_CENTER_Z
    );
    // Tanpa castShadow: peta bayangan tidak di-refresh saat pemain diam berbaring.
    this.duvet.castShadow = false;
    this.duvet.receiveShadow = true;
    this.group.add(this.duvet);

    for (let i = 0; i < ZZZ_COUNT; i++) {
      const sprite = makeBadgeSprite('Zzz', '#4f46e5');
      sprite.visible = false;
      this.group.add(sprite);
      this.zzz.push(sprite);
      this.zzzMats.push(sprite.material as THREE.SpriteMaterial);
    }
  }

  /** Tampilkan/sembunyikan efek; saat disembunyikan selimut kembali datar & "Zzz" hilang. */
  public setVisible(visible: boolean): void {
    if (this.group.visible === visible) return;
    this.group.visible = visible;
    if (visible) return;
    this.clock = 0;
    this.duvet.visible = false;
    this.duvet.scale.y = 1;
    for (let i = 0; i < this.zzz.length; i++) {
      this.zzz[i].visible = false;
      this.zzzMats[i].opacity = 0;
    }
  }

  /**
   * Animasi per frame: selimut menutupi kaki perlahan saat Juragan rebah lalu
   * mengembang-mengempis mengikuti `breath` (-1..1), & balon "Zzz" naik
   * bergantian selama Juragan sudah berbaring penuh (`lieBlend` = 1).
   */
  public update(dt: number, lieBlend: number, breath: number): void {
    if (!this.group.visible) return;
    const safeDt = dt > 0 && dt < 0.2 ? dt : 0.016;
    this.clock += safeDt;
    const cover = smooth01((lieBlend - DUVET_COVER_START) / (DUVET_COVER_END - DUVET_COVER_START));
    this.duvet.visible = cover > 0.01;
    this.duvet.scale.y = Math.max(0.02, cover) * (1 + breath * lieBlend * DUVET_BREATH_SCALE);
    const showZzz = lieBlend > 0.995;
    for (let i = 0; i < this.zzz.length; i++) {
      const sprite = this.zzz[i];
      const mat = this.zzzMats[i];
      if (!showZzz) {
        sprite.visible = false;
        mat.opacity = 0;
        continue;
      }
      const phase = (this.clock / ZZZ_PERIOD_SEC + i / this.zzz.length) % 1;
      sprite.visible = true;
      sprite.position.set(
        OWNER_ROOM_BED_LOCAL.x + ZZZ_DRIFT_X * phase,
        ZZZ_BASE_Y + phase * ZZZ_RISE,
        OWNER_ROOM_BED_LOCAL.z + BED_PILLOW_LOCAL_Z
      );
      const scale = ZZZ_BASE_SCALE + phase * ZZZ_SCALE_GROW;
      sprite.scale.set(scale, scale * ZZZ_BADGE_ASPECT, 1);
      mat.opacity = Math.sin(phase * Math.PI);
    }
  }

  /** Lepas geometry, material, & sprite dari GPU (dipanggil saat game di-dispose). */
  public dispose(): void {
    this.group.removeFromParent();
    this.duvet.geometry.dispose();
    this.duvetMat.dispose();
    for (let i = 0; i < this.zzz.length; i++) disposeSprite(this.zzz[i]);
    this.zzz.length = 0;
    this.zzzMats.length = 0;
    this.group.clear();
  }
}
