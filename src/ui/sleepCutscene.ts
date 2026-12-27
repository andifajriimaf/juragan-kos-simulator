// Animasi tidur Juragan di kasur Rumah Juragan (dipisah dari main.ts):
// Juragan berjalan ke tepi kasur, berputar, duduk, lalu rebah telentang dengan
// selimut menutupi kaki & balon "Zzz", beberapa detik kemudian layar menggelap
// untuk ganti hari. Pose dihitung di `game/core/sleepCutscene.ts` (zero-allocation).

import type * as THREE from 'three';
import { writeSleepCutscenePose, type SleepCutscenePose } from '../game/core/sleepCutscene.ts';
import { OWNER_ROOM_BED_LOCAL as base, OWNER_ROOM_ORIGIN_X as ox, OWNER_ROOM_ORIGIN_Z as oz } from '../game/core/ownerRoom.ts';
import type { Placement } from '../game/core/ownerDecor.ts';
import { SleepBedFx } from '../world/sleepBedFx.ts';

/** Bagian `PlayerControls` yang dipakai animasi tidur di kasur. */
export interface SleepCutsceneControls {
  readonly playerPos: { x: number; y: number; z: number };
  charFacingYaw: number;
  setEnabled(enabled: boolean): void;
  standUp(): void;
}

export interface SleepCutsceneHost {
  readonly playerRoot: THREE.Object3D;
  /** Wadah visual interior Rumah Juragan agar efek tidak ikut tersembunyi saat di rumah. */
  readonly fxRoot: THREE.Object3D;
  readonly controls: SleepCutsceneControls;
  /** Putar/hentikan klip jalan rig saat Juragan berjalan ke tepi kasur. */
  readonly setWalking: (walking: boolean) => void;
  /** Terapkan pose duduk di tepi kasur & pose telentang ke rig karakter. */
  readonly setSleepPose: (sitBlend: number, lieBlend: number) => void;
}

/** Nama mesh bayangan kontak di kaki karakter (lihat `characters/contactShadow`). */
const CONTACT_SHADOW_NAME = '__contactShadow';
/** Ambang `lieBlend` saat selimut & efek kasur mulai ditampilkan. */
const BED_FX_SHOW_BLEND = 0.5;

export class SleepCutscene {
  private readonly host: SleepCutsceneHost;
  private readonly fx = new SleepBedFx();
  private readonly pose: SleepCutscenePose = {
    x: 0,
    y: 0,
    z: 0,
    yaw: 0,
    lieAngle: 0,
    sitBlend: 0,
    lieBlend: 0,
    walking: false,
    breath: 0,
    progress: 0,
    done: false,
  };
  private active = false;
  private poseApplied = false;
  private doneNotified = false;
  private elapsed = 0;
  private bedX = 0;
  private bedZ = 0;
  private angle = 0;
  private sin = 0;
  private cos = 1;
  private startX = 0;
  private startY = 0;
  private startZ = 0;
  private startYaw = 0;
  private rotationOrder: THREE.EulerOrder = 'XYZ';
  private onDone: (() => void) | null = null;
  private contactShadow: THREE.Object3D | null = null;
  private shadowWasVisible = true;

  constructor(host: SleepCutsceneHost) {
    this.host = host;
    host.fxRoot.add(this.fx.group);
  }

  /** Apakah animasi tidur sedang berjalan (dipakai pacing FPS idle di HP). */
  public isActive(): boolean {
    return this.active;
  }

  /** Mulai animasi: Juragan menuju kasur, duduk, rebah, lalu `onDone` dipanggil sekali. */
  public start(onDone: () => void, bed: Placement = { ...base, turn: 0 }): void {
    if (this.active) return;
    const c = this.host.controls;
    c.setEnabled(false);
    c.standUp();
    // Jalankan lintasan lama di ruang lokal kasur, lalu putar seluruh pose dan efek.
    this.rotationOrder = this.host.playerRoot.rotation.order;
    this.angle = bed.turn * Math.PI / 2;
    this.cos = Math.cos(this.angle);
    this.sin = Math.sin(this.angle);
    this.bedX = ox + bed.x;
    this.bedZ = oz + bed.z;
    const dx = c.playerPos.x - this.bedX, dz = c.playerPos.z - this.bedZ;
    this.startX = ox + base.x + dx * this.cos - dz * this.sin;
    this.startZ = oz + base.z + dx * this.sin + dz * this.cos;
    this.startY = c.playerPos.y;
    this.startYaw = c.charFacingYaw - this.angle;
    this.fx.group.rotation.y = this.angle;
    this.fx.group.position.set(bed.x - base.x * this.cos - base.z * this.sin, 0,
      bed.z + base.x * this.sin - base.z * this.cos);
    this.elapsed = 0;
    this.doneNotified = false;
    this.onDone = onDone;
    this.active = true;
    this.poseApplied = true;
    // Bayangan kontak ikut miring saat badan rebah → sembunyikan hanya selama terangkat.
    const shadow = this.host.playerRoot.getObjectByName(CONTACT_SHADOW_NAME) ?? null;
    this.contactShadow = shadow;
    this.shadowWasVisible = shadow ? shadow.visible : true;
    this.fx.setVisible(false);
    writeSleepCutscenePose(this.pose, 0, this.startX, this.startY, this.startZ, this.startYaw);
    this.applyPose();
    this.syncContactShadow(true);
  }

  /** Dipanggil tiap frame setelah kontrol pemain diperbarui (sebelum world di-update). */
  public update(dt: number): void {
    if (!this.active) return;
    this.elapsed += dt;
    const pose = this.pose;
    writeSleepCutscenePose(pose, this.elapsed, this.startX, this.startY, this.startZ, this.startYaw);
    this.applyPose();
    this.syncContactShadow(
      pose.sitBlend <= 0.001 && pose.lieBlend <= 0.001 && pose.lieAngle === 0
    );
    this.fx.setVisible(pose.lieBlend > BED_FX_SHOW_BLEND);
    this.fx.update(dt, pose.lieBlend, pose.breath);
    if (pose.done && !this.doneNotified) {
      this.doneNotified = true;
      const done = this.onDone;
      this.onDone = null;
      done?.();
    }
  }

  /** Lepas pose berbaring & efek kasur (panggil saat layar sudah gelap, sebelum bangun pagi). */
  public stop(): void {
    if (!this.poseApplied) return;
    this.poseApplied = false;
    this.active = false;
    this.onDone = null;
    this.host.setWalking(false);
    this.host.setSleepPose(0, 0);
    this.host.playerRoot.rotation.set(0, this.pose.yaw, 0, this.rotationOrder);
    this.fx.setVisible(false);
    if (this.contactShadow) {
      this.contactShadow.visible = this.shadowWasVisible;
      this.contactShadow = null;
    }
  }

  /** Bersihkan efek kasur dari scene (dipanggil saat game di-dispose). */
  public dispose(): void {
    this.stop();
    this.fx.dispose();
  }

  private applyPose(): void {
    const c = this.host.controls;
    const pose = this.pose;
    // Kamera tetap mengikuti `playerPos` di lantai (y 0) supaya bidikannya tidak naik
    // ke langit-langit; tinggi berbaring hanya dibawa oleh `playerRoot`.
    const dx = pose.x - ox - base.x, dz = pose.z - oz - base.z;
    pose.x = this.bedX + dx * this.cos + dz * this.sin;
    pose.z = this.bedZ - dx * this.sin + dz * this.cos;
    pose.yaw += this.angle;
    c.playerPos.x = pose.x;
    c.playerPos.z = pose.z;
    c.charFacingYaw = pose.yaw;
    this.host.playerRoot.position.set(pose.x, pose.y, pose.z);
    this.host.playerRoot.rotation.set(pose.lieAngle, pose.yaw, 0, 'YXZ');
    this.host.setWalking(pose.walking);
    this.host.setSleepPose(pose.sitBlend, pose.lieBlend);
  }

  /** Tampilkan bayangan kontak hanya saat telapak kaki menapak lantai & badan tegak. */
  private syncContactShadow(visible: boolean): void {
    if (!this.contactShadow) return;
    const next = visible && this.shadowWasVisible;
    if (this.contactShadow.visible !== next) this.contactShadow.visible = next;
  }
}
