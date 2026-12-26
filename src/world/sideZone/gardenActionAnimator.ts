// Animator 3D Kebun Lahan Kiri (Tanam Bibit, Siram Gembor Air, & Panen Melompat):
// - Semua mesh, partikel tanah/benih, gembor air, tetesan air, hasil panen & sparkle
//   di-preallocate di constructor (ZERO allocation di update(dt)).
// - Tanpa shadow caster partikel kecil (ringan di Safari iOS Metal & Android WebView).
// - .dispose() membersihkan seluruh geometry & material dengan rapi.

import * as THREE from 'three';
import {
  computeGardenCrouchOffset,
  computeSproutPopScale,
  computeWateringSweep,
  createGardenAnimState,
  startGardenAnim,
  stepGardenAnim,
  type GardenActionKind,
  type GardenAnimState,
} from '../../game/sideZone/gardenAnimState.ts';
import { disposeObject3D } from '../disposeObject.ts';

const DIRT_PARTICLE_COUNT = 14;
const WATER_DROP_COUNT = 16;
const WATER_RIPPLE_COUNT = 6;
const HARVEST_ITEM_COUNT = 6;
const SPARKLE_COUNT = 8;

export interface GardenAnimTargetCallbacks {
  onWaterWetness?: (plotIndex: number, wetness: number) => void;
  onSproutPopScale?: (plotIndex: number, scale: number) => void;
  onFinish?: (plotIndex: number, kind: GardenActionKind | null) => void;
}

export class GardenActionAnimator {
  public readonly group = new THREE.Group();
  public readonly state: GardenAnimState = createGardenAnimState();

  private readonly pouchGroup = new THREE.Group();
  private readonly hoeGroup = new THREE.Group();
  private readonly canGroup = new THREE.Group();
  private readonly dirtMeshes: THREE.Mesh[] = [];
  private readonly waterDrops: THREE.Mesh[] = [];
  private readonly waterRipples: THREE.Mesh[] = [];
  private readonly harvestItems: THREE.Mesh[] = [];
  private readonly harvestItemMat: THREE.MeshStandardMaterial;
  private readonly sparkles: THREE.Mesh[] = [];

  private hadActiveLastFrame = false;
  private lastPlotIndex = -1;
  private lastKind: GardenActionKind | null = null;

  constructor() {
    this.group.name = 'left_lot_garden_action_animator';
    const handle = new THREE.Mesh(new THREE.CylinderGeometry(.032,.04,1.05,7),new THREE.MeshStandardMaterial({color:0xb78852,roughness:.92}));
    handle.position.y=.18;
    const blade = new THREE.Mesh(new THREE.BoxGeometry(.26,.075,.23),new THREE.MeshStandardMaterial({color:0x657368,roughness:.7}));
    blade.position.set(0,-.36,.095);
    this.hoeGroup.add(handle,blade);this.hoeGroup.visible=false;this.group.add(this.hoeGroup);

    // 1. Kantong bibit 3D (muncul saat animasi Tanam)
    const pouchMat = new THREE.MeshStandardMaterial({ color: 0xc29563, roughness: 0.9 });
    const pouchTagMat = new THREE.MeshStandardMaterial({ color: 0x22c55e, roughness: 0.75 });
    const pouchBody = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.28, 0.12), pouchMat);
    const pouchTop = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.06, 0.13), pouchTagMat);
    pouchTop.position.y = 0.14;
    this.pouchGroup.add(pouchBody, pouchTop);
    this.pouchGroup.visible = false;
    this.group.add(this.pouchGroup);

    // 2. Gembor air (watering can) 3D (muncul saat animasi Siram)
    const canMat = new THREE.MeshStandardMaterial({ color: 0x10b981, roughness: 0.42, metalness: 0.15 });
    const nozzleMat = new THREE.MeshStandardMaterial({ color: 0xfbbf24, roughness: 0.45, metalness: 0.25 });
    const canBody = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.3, 10), canMat);
    const canSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.055, 0.36, 7), canMat);
    canSpout.position.set(0, 0.05, 0.26);
    canSpout.rotation.x = Math.PI * 0.34;
    const canRose = new THREE.Mesh(new THREE.CylinderGeometry(0.075, 0.04, 0.06, 8), nozzleMat);
    canRose.position.set(0, 0.15, 0.43);
    canRose.rotation.x = Math.PI * 0.34;
    const canHandle = new THREE.Mesh(new THREE.TorusGeometry(0.13, 0.022, 6, 12, Math.PI), canMat);
    canHandle.position.set(0, 0.12, -0.04);
    canHandle.rotation.y = Math.PI / 2;
    this.canGroup.add(canBody, canSpout, canRose, canHandle);
    this.canGroup.visible = false;
    this.group.add(this.canGroup);

    // 3. Pool partikel serpihan tanah & benih (Tanam)
    const dirtGeo = new THREE.DodecahedronGeometry(0.048, 0);
    const dirtMat = new THREE.MeshStandardMaterial({ color: 0x5c3a21, roughness: 0.95 });
    const seedMat = new THREE.MeshStandardMaterial({ color: 0xfde047, roughness: 0.65 });
    for (let i = 0; i < DIRT_PARTICLE_COUNT; i++) {
      const m = new THREE.Mesh(dirtGeo, i % 3 === 0 ? seedMat : dirtMat);
      m.visible = false;
      this.group.add(m);
      this.dirtMeshes.push(m);
    }

    // 4. Pool pancuran tetesan air & percikan permukaan tanah (Siram)
    const dropGeo = new THREE.SphereGeometry(0.036, 6, 6);
    const dropMat = new THREE.MeshBasicMaterial({
      color: 0x7dd3fc,
      transparent: true,
      opacity: 0.85,
    });
    for (let i = 0; i < WATER_DROP_COUNT; i++) {
      const d = new THREE.Mesh(dropGeo, dropMat);
      d.visible = false;
      this.group.add(d);
      this.waterDrops.push(d);
    }

    const rippleGeo = new THREE.RingGeometry(0.06, 0.12, 12);
    const rippleMat = new THREE.MeshBasicMaterial({
      color: 0xbae6fd,
      transparent: true,
      opacity: 0.65,
      side: THREE.DoubleSide,
    });
    for (let i = 0; i < WATER_RIPPLE_COUNT; i++) {
      const r = new THREE.Mesh(rippleGeo, rippleMat);
      r.rotation.x = -Math.PI / 2;
      r.visible = false;
      this.group.add(r);
      this.waterRipples.push(r);
    }

    // 5. Pool hasil panen melompat & kilau sparkle (Panen)
    const produceGeo = new THREE.SphereGeometry(0.11, 8, 6);
    this.harvestItemMat = new THREE.MeshStandardMaterial({ color: 0x4ade80, roughness: 0.45 });
    for (let i = 0; i < HARVEST_ITEM_COUNT; i++) {
      const item = new THREE.Mesh(produceGeo, this.harvestItemMat);
      item.visible = false;
      this.group.add(item);
      this.harvestItems.push(item);
    }

    const sparkleGeo = new THREE.OctahedronGeometry(0.055, 0);
    const sparkleMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });
    for (let i = 0; i < SPARKLE_COUNT; i++) {
      const sp = new THREE.Mesh(sparkleGeo, sparkleMat);
      sp.visible = false;
      this.group.add(sp);
      this.sparkles.push(sp);
    }
  }

  public trigger(
    kind: GardenActionKind,
    targetX: number,
    targetZ: number,
    plotIndex: number,
    colorHex = 0x4ade80,
    playerRoot?: THREE.Object3D | null
  ): void {
    const px = playerRoot ? playerRoot.position.x : targetX;
    const pz = playerRoot ? playerRoot.position.z : targetZ + 1.4;
    startGardenAnim(this.state, kind, targetX, targetZ, plotIndex, colorHex, px, pz);
    this.harvestItemMat.color.setHex(colorHex);
    this.lastPlotIndex = plotIndex;
    this.lastKind = kind;
    this.hadActiveLastFrame = true;

    // Hadapkan karakter ke arah bedeng kebun secara halus
    if (playerRoot) {
      const dx = targetX - px;
      const dz = targetZ - pz;
      if (dx * dx + dz * dz > 0.001) {
        playerRoot.rotation.y = Math.atan2(dx, dz);
      }
    }
  }

  private hideAllProps(): void {
    this.pouchGroup.visible = false;
    this.hoeGroup.visible = false;
    this.canGroup.visible = false;
    for (let i = 0; i < this.dirtMeshes.length; i++) this.dirtMeshes[i].visible = false;
    for (let i = 0; i < this.waterDrops.length; i++) this.waterDrops[i].visible = false;
    for (let i = 0; i < this.waterRipples.length; i++) this.waterRipples[i].visible = false;
    for (let i = 0; i < this.harvestItems.length; i++) this.harvestItems[i].visible = false;
    for (let i = 0; i < this.sparkles.length; i++) this.sparkles[i].visible = false;
  }

  /** Update animasi per-frame tanpa satupun alokasi objek baru. */
  public update(
    dt: number,
    playerRoot?: THREE.Object3D | null,
    callbacks?: GardenAnimTargetCallbacks,
    baseGroundY = 0
  ): void {
    if (!this.state.active) {
      if (this.hadActiveLastFrame) {
        this.hideAllProps();
        if (playerRoot) playerRoot.position.y = baseGroundY;
        if (this.lastPlotIndex >= 0) {
          callbacks?.onFinish?.(this.lastPlotIndex, this.lastKind);
          this.lastPlotIndex = -1;
          this.lastKind = null;
        }
        this.hadActiveLastFrame = false;
      }
      return;
    }

    const kind = this.state.kind;
    const plotIndex = this.state.plotIndex;
    const tx = this.state.targetX;
    const tz = this.state.targetZ;
    const t = stepGardenAnim(
      this.state,
      dt,
      playerRoot ? playerRoot.position.x : undefined,
      playerRoot ? playerRoot.position.z : undefined
    );

    if (t < 0 || !kind) {
      this.hideAllProps();
      if (playerRoot) playerRoot.position.y = baseGroundY;
      if (plotIndex >= 0) callbacks?.onFinish?.(plotIndex, kind);
      this.lastPlotIndex = -1;
      this.lastKind = null;
      this.hadActiveLastFrame = false;
      return;
    }

    // 1. Pose membungkuk/jongkok halus karakter (relatif terhadap ketinggian tanah/dermaga)
    if (playerRoot) {
      playerRoot.position.y = baseGroundY + computeGardenCrouchOffset(kind, t);
    }

    const px = playerRoot ? playerRoot.position.x : tx;
    const pz = playerRoot ? playerRoot.position.z : tz + 1.4;
    const yaw = Math.atan2(tx - px, tz - pz);
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);

    this.hideAllProps();

    if (kind === 'hoe') {
      this.hoeGroup.visible=true;
      const swing=Math.sin(t*Math.PI*2);
      this.hoeGroup.position.set(px+dirX*.64,.75+.14*swing,pz+dirZ*.64);
      this.hoeGroup.rotation.set(.65+swing*.8,yaw,0);
      for(let i=0;i<this.dirtMeshes.length;i++){
        const m=this.dirtMeshes[i],u=Math.max(0,Math.min(1,(t-.25)*1.5)),a=i*2.4;
        m.visible=t>.25&&t<.9;m.position.set(tx+Math.cos(a)*u*.5,.05+Math.sin(u*Math.PI)*.3,tz+Math.sin(a)*u*.55);m.scale.setScalar(1-u*.6);
      }
      return;
    }
    if (kind === 'plant') {
      // Kantong bibit diayun ke arah bedeng
      this.pouchGroup.visible = true;
      const swing = Math.sin(t * Math.PI * 3) * 0.16;
      this.pouchGroup.position.set(
        px + dirX * 0.58 + Math.cos(yaw) * 0.18,
        0.72 - Math.sin(t * Math.PI) * 0.28 + swing * 0.35,
        pz + dirZ * 0.58 - Math.sin(yaw) * 0.18
      );
      this.pouchGroup.rotation.set(0.45 + swing, yaw, 0.2);

      // Partikel tanah & benih menyembur di atas bedeng
      for (let i = 0; i < this.dirtMeshes.length; i++) {
        const phase = (t * 1.6 + (i / this.dirtMeshes.length) * 0.45) % 1;
        const m = this.dirtMeshes[i];
        m.visible = t < 0.85;
        const ang = i * 1.37;
        const spread = 0.25 + (i % 4) * 0.28;
        m.position.set(
          tx + Math.cos(ang) * spread * phase,
          0.26 + Math.sin(phase * Math.PI) * (0.35 + (i % 3) * 0.12),
          tz + Math.sin(ang) * (spread * 0.65) * phase
        );
        m.rotation.x += dt * 4;
        m.rotation.y += dt * 5;
        const sc = Math.max(0.1, 1 - phase * 0.75);
        m.scale.setScalar(sc);
      }

      if (plotIndex >= 0) {
        callbacks?.onSproutPopScale?.(plotIndex, computeSproutPopScale(t));
      }
      return;
    }

    if (kind === 'water') {
      const { sweepX, tiltRad } = computeWateringSweep(t);
      const canX = tx + sweepX;
      const canY = 1.05;
      const canZ = tz + (pz >= tz ? 0.55 : -0.55);

      this.canGroup.visible = true;
      this.canGroup.position.set(canX, canY, canZ);
      this.canGroup.rotation.set(tiltRad, pz >= tz ? Math.PI : 0, 0);

      // Moncong gembor mengarah ke tengah bedeng
      const spoutZ = canZ + (pz >= tz ? -0.42 : 0.42);
      const spoutY = canY - 0.12;

      for (let i = 0; i < this.waterDrops.length; i++) {
        const u = (t * 3.4 + i / this.waterDrops.length) % 1;
        const drop = this.waterDrops[i];
        drop.visible = t > 0.08 && t < 0.92;
        const lateral = ((i % 5) - 2) * 0.07;
        drop.position.set(
          canX + lateral * (0.6 + u * 0.9),
          spoutY - u * u * (spoutY - 0.24),
          spoutZ + (pz >= tz ? -1 : 1) * (u * 0.52)
        );
        drop.scale.set(0.85, 1.35, 0.85);
      }

      for (let i = 0; i < this.waterRipples.length; i++) {
        const u = (t * 2.6 + i / this.waterRipples.length) % 1;
        const rip = this.waterRipples[i];
        rip.visible = t > 0.14 && t < 0.95;
        rip.position.set(
          tx + ((i - 2.5) * 0.46),
          0.235,
          tz + (i % 2 === 0 ? -0.28 : 0.28)
        );
        const s = 0.4 + u * 1.4;
        rip.scale.set(s, s, 1);
      }

      if (plotIndex >= 0) {
        callbacks?.onWaterWetness?.(plotIndex, Math.min(1, t * 1.15));
      }
      return;
    }

    // kind === 'harvest': hasil sayur/buah melompat naik menuju Tas Juragan + kilau sparkle
    for (let i = 0; i < this.harvestItems.length; i++) {
      const u = Math.max(0, Math.min(1, t * 1.25 - i * 0.06));
      const item = this.harvestItems[i];
      item.visible = u > 0 && u < 0.98;
      const startX = tx + ((i % 3) - 1) * 0.78;
      const startZ = tz + (i < 3 ? -0.35 : 0.35);
      item.position.set(
        startX + (px - startX) * u,
        0.38 + Math.sin(u * Math.PI) * 1.15 + u * 0.45,
        startZ + (pz - startZ) * u
      );
      item.rotation.y += dt * 6;
      const sc = 0.85 + Math.sin(u * Math.PI) * 0.35;
      item.scale.setScalar(sc);
    }

    for (let i = 0; i < this.sparkles.length; i++) {
      const sp = this.sparkles[i];
      sp.visible = t < 0.92;
      const ang = t * 5.2 + (i * Math.PI * 2) / this.sparkles.length;
      const rad = 0.4 + t * 0.85;
      sp.position.set(
        tx + Math.cos(ang) * rad,
        0.55 + t * 1.1 + (i % 2) * 0.22,
        tz + Math.sin(ang) * rad * 0.65
      );
      sp.rotation.y += dt * 8;
      sp.scale.setScalar(Math.max(0.1, 1 - t * 0.85));
    }
  }

  public dispose(): void {
    disposeObject3D(this.group);
  }
}
