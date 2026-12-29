import * as THREE from 'three';
import { disposeSprite, makeBadgeSprite } from './kosUtils';
import { OWNER_ROOM_BED_LOCAL } from '../game/core/ownerRoom.ts';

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

export class SleepBedFx {
  public readonly group = new THREE.Group();
  private readonly zzz: THREE.Sprite[] = [];
  private readonly zzzMats: THREE.SpriteMaterial[] = [];
  private clock = 0;

  constructor() {
    this.group.name = 'ownerBedSleepFx';
    this.group.visible = false;
    this.group.userData.noOcclusion = true;

    for (let i = 0; i < ZZZ_COUNT; i++) {
      const sprite = makeBadgeSprite('Zzz', '#4f46e5');
      sprite.visible = false;
      this.group.add(sprite);
      this.zzz.push(sprite);
      this.zzzMats.push(sprite.material as THREE.SpriteMaterial);
    }
  }

  public setVisible(visible: boolean): void {
    if (this.group.visible === visible) return;
    this.group.visible = visible;
    if (visible) return;
    this.clock = 0;
    for (let i = 0; i < this.zzz.length; i++) {
      this.zzz[i].visible = false;
      this.zzzMats[i].opacity = 0;
    }
  }

  public update(dt: number, lieBlend: number): void {
    if (!this.group.visible) return;
    this.clock += dt > 0 && dt < 0.2 ? dt : 0.016;
    // Muncul perlahan saat kepala sudah menyentuh bantal.
    const fade = Math.min(1, Math.max(0, (lieBlend - 0.95) / 0.05));
    for (let i = 0; i < this.zzz.length; i++) {
      const sprite = this.zzz[i];
      const mat = this.zzzMats[i];
      const phase = (this.clock / ZZZ_PERIOD_SEC + i / this.zzz.length) % 1;
      sprite.visible = true;
      sprite.position.set(
        OWNER_ROOM_BED_LOCAL.x + ZZZ_DRIFT_X * phase,
        ZZZ_BASE_Y + phase * ZZZ_RISE,
        OWNER_ROOM_BED_LOCAL.z + BED_PILLOW_LOCAL_Z
      );
      const scale = ZZZ_BASE_SCALE + phase * ZZZ_SCALE_GROW;
      sprite.scale.set(scale, scale * ZZZ_BADGE_ASPECT, 1);
      mat.opacity = fade * Math.sin(phase * Math.PI);
    }
  }

  /** Lepas sprite dan material dari GPU (dipanggil saat game di-dispose). */
  public dispose(): void {
    this.group.removeFromParent();
    for (let i = 0; i < this.zzz.length; i++) disposeSprite(this.zzz[i]);
    this.zzz.length = 0;
    this.zzzMats.length = 0;
    this.group.clear();
  }
}
