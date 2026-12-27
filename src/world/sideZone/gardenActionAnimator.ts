import { ownerPose, type GardenPose } from '../characters/gardenPose.ts';
import { gardenTools, produceGeometry } from './gardenTools.ts';
import { GardenParticles } from './gardenParticles.ts';
import type { GardenCropId } from '../../types.ts';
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
  private readonly dirtMeshes: THREE.Object3D[];
  private readonly waterDrops: THREE.Object3D[];
  private readonly waterRipples: THREE.Object3D[];
  private readonly harvestItems: THREE.Object3D[];
  private readonly sparkles: THREE.Object3D[];
  private readonly soil: GardenParticles;
  private readonly produce: GardenParticles;
  private readonly effects: GardenParticles[];
  private readonly shapes = new Map<GardenCropId, THREE.BufferGeometry>();
  private readonly harvestItemMat = new THREE.MeshStandardMaterial({vertexColors:true,roughness:.63});

  private grip: GardenPose | null = null;
  private readonly offset = new THREE.Vector3();
  private readonly axis = new THREE.Vector3();
  private readonly yAxis = new THREE.Vector3(0,1,0);
  private readonly align = new THREE.Quaternion();

  private hold(tool: THREE.Group, y: number, z: number) {
    if (!this.grip) return;
    tool.position.copy(this.grip.right).sub(this.offset.set(0,y,z).applyQuaternion(tool.quaternion));
  }

  private hadActiveLastFrame = false;
  private lastPlotIndex = -1;
  private lastKind: GardenActionKind | null = null;

  constructor() {
    this.group.name = 'left_lot_garden_action_animator';
    gardenTools(this.hoeGroup,this.pouchGroup,this.canGroup);
    this.group.add(this.hoeGroup,this.pouchGroup,this.canGroup);
    this.soil = new GardenParticles(this.group,DIRT_PARTICLE_COUNT,new THREE.IcosahedronGeometry(.038),
      new THREE.MeshStandardMaterial({roughness:.93}));
    const drops = new GardenParticles(this.group,WATER_DROP_COUNT,new THREE.SphereGeometry(.023,6,4),
      new THREE.MeshBasicMaterial({color:0x97e2ff,transparent:true,opacity:.85,depthWrite:false}));
    const rings = new GardenParticles(this.group,WATER_RIPPLE_COUNT,new THREE.RingGeometry(.085,.105,12),
      new THREE.MeshBasicMaterial({color:0xbae6fd,transparent:true,opacity:.65,depthWrite:false}));
    const stars = new GardenParticles(this.group,SPARKLE_COUNT,new THREE.OctahedronGeometry(.066),
      new THREE.MeshBasicMaterial({color:0xffe27a}));
    this.produce = new GardenParticles(this.group,HARVEST_ITEM_COUNT,this.shape('sawi'),this.harvestItemMat);
    this.effects=[this.soil,drops,rings,this.produce,stars];
    this.dirtMeshes=this.soil.parts;
    this.waterDrops=drops.parts;
    this.waterRipples=rings.parts;
    this.harvestItems=this.produce.parts;
    this.sparkles=stars.parts;
    for(const ring of this.waterRipples) ring.rotation.x=-Math.PI/2;
    this.hideAllProps();
  }

  private shape(crop: GardenCropId): THREE.BufferGeometry {
    let geo=this.shapes.get(crop);
    if(!geo) {
      geo=produceGeometry(crop,this.harvestItemMat);
      this.shapes.set(crop,geo);
    }
    return geo;
  }

  public trigger(
    kind: GardenActionKind,
    targetX: number,
    targetZ: number,
    plotIndex: number,
    colorHex = 0x4ade80,
    playerRoot?: THREE.Object3D | null,
    crop?: GardenCropId
  ): void {
    const px = playerRoot ? playerRoot.position.x : targetX;
    const pz = playerRoot ? playerRoot.position.z : targetZ + 1.4;
    startGardenAnim(this.state, kind, targetX, targetZ, plotIndex, colorHex, px, pz);
    if(kind==='harvest') this.produce.batch.geometry=this.shape(crop ?? 'sawi');
    if(kind==='plant' || kind==='hoe'){
      const tint=new THREE.Color();
      for(let i=0;i<DIRT_PARTICLE_COUNT;i++){
        this.soil.batch.setColorAt(i,tint.setHex(kind==='plant' && i%3===0 ? 0xfdd273 : i%2 ? 0x965733 : 0x734325));
      }
      if(this.soil.batch.instanceColor) this.soil.batch.instanceColor.needsUpdate=true;
    }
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
    if(!this.state.active && !this.hadActiveLastFrame) return;
    this.animate(dt,playerRoot,callbacks,baseGroundY);
    if (!this.state.active) {
      this.grip?.restore();
      this.grip=null;
    }
    for(const effect of this.effects) effect.sync();
  }

  private animate(dt:number, playerRoot?:THREE.Object3D|null, callbacks?:GardenAnimTargetCallbacks,baseGroundY=0):void {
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
    this.grip = ownerPose(playerRoot);
    this.grip?.apply(kind,t);
    const yaw = Math.atan2(tx - px, tz - pz);
    const dirX = Math.sin(yaw);
    const dirZ = Math.cos(yaw);

    this.hideAllProps();

    if (kind === 'hoe') {
      this.hoeGroup.visible=true;
      const impact=Math.sin(Math.min(1,t/.9)*Math.PI);
      const reach=Math.min(1.05,Math.hypot(tx-px,tz-pz)*.76);
      this.hoeGroup.position.set(px+dirX*reach,1.04-.52*impact,pz+dirZ*reach);
      this.hoeGroup.rotation.set(-1.42+impact*1.19,yaw,0,'YXZ');
      if(this.grip) {
        const axis=this.axis.subVectors(this.grip.right,this.grip.left).normalize();
        this.align.setFromUnitVectors(this.offset.copy(this.yAxis).applyQuaternion(this.hoeGroup.quaternion),axis);
        this.hoeGroup.quaternion.premultiply(this.align);
        // Slide the shaft through the top grip so the cutting edge meets the soil.
        const edge=this.offset.set(0,-.446,.265).applyQuaternion(this.hoeGroup.quaternion);
        const grip=(this.grip.right.y+edge.y-baseGroundY-.055)/Math.max(.1,axis.y);
        this.hold(this.hoeGroup,Math.max(.19,Math.min(.52,grip)),0);
      }
      const strike=this.offset.set(0,-.446,.265).applyQuaternion(this.hoeGroup.quaternion).add(this.hoeGroup.position);
      for(let i=0;i<this.dirtMeshes.length;i++){
        const m=this.dirtMeshes[i],u=Math.max(0,Math.min(1,(t-.4)*1.8)),a=i*2.4;
        m.visible=t>.4&&t<.95;m.position.set(tx+(strike.x-tx)*(1-u)+Math.cos(a)*u*.5,.05+Math.sin(u*Math.PI)*.3,tz+(strike.z-tz)*(1-u)+Math.sin(a)*u*.55);m.scale.setScalar(1-u*.6);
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
      this.pouchGroup.rotation.set(0.45 + swing, yaw, 0.2,'YXZ');

      this.hold(this.pouchGroup,.094,0);
      // Partikel tanah & benih menyembur di atas bedeng
      for (let i = 0; i < this.dirtMeshes.length; i++) {
        const phase = (t * 1.6 + (i / this.dirtMeshes.length) * 0.45) % 1;
        const m = this.dirtMeshes[i];
        m.visible = t < 0.85;
        const ang = i * 1.37;
        const spread = 0.16 + (i % 4) * 0.13;
        m.position.set(
          tx + Math.cos(ang) * spread * phase,
          0.26 + Math.sin(phase * Math.PI) * (0.35 + (i % 3) * 0.12),
          tz + Math.sin(ang) * (spread * 0.65) * phase
        );
        if (i % 3 === 0) {
          const origin = this.pouchGroup.position;
          m.position.set(
            origin.x + (tx - origin.x + Math.cos(ang)*.32)*phase,
            (origin.y+.13)*(1-phase)+.065*phase+Math.sin(phase*Math.PI)*.23,
            origin.z + (tz - origin.z + Math.sin(ang)*.32)*phase
          );
        }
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
      const sideX=Math.cos(yaw), sideZ=-Math.sin(yaw);
      const baseX=tx-dirX*.55+sideX*sweepX*.46;
      const baseY=.91;
      const baseZ=tz-dirZ*.55+sideZ*sweepX*.46;
      this.canGroup.visible=true;
      this.canGroup.position.set(baseX,baseY,baseZ);
      this.canGroup.rotation.set(tiltRad,yaw,0,'YXZ');
      this.hold(this.canGroup,.279,-.023);
      const {x:canX,y:canY,z:canZ}=this.canGroup.position;
      const reach=.509*Math.cos(tiltRad)+.17*Math.sin(tiltRad);
      const spoutY=canY+.17*Math.cos(tiltRad)-.509*Math.sin(tiltRad);

      for (let i = 0; i < this.waterDrops.length; i++) {
        const u = (t * 3.4 + i / this.waterDrops.length) % 1;
        const drop = this.waterDrops[i];
        drop.visible = t > 0.08 && t < 0.92;
        const lateral = ((i % 5) - 2) * 0.07;
        drop.position.set(
          canX + dirX*(reach+u*.21)+sideX*lateral*u,
          spoutY - u * u * (spoutY - 0.06),
          canZ + dirZ*(reach+u*.21)+sideZ*lateral*u
        );
        drop.scale.set(0.85, 1.35, 0.85);
      }

      for (let i = 0; i < this.waterRipples.length; i++) {
        const u = (t * 2.6 + i / this.waterRipples.length) % 1;
        const rip = this.waterRipples[i];
        rip.visible = t > 0.14 && t < 0.95;
        rip.position.set(
          canX + dirX*.66 + sideX*(i-2.5)*.065,
          0.085,
          canZ + dirZ*.66 + sideZ*(i-2.5)*.065
        );
        const s = 0.22 + u * .64;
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
      const startX = tx + ((i % 3) - 1) * 0.46;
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
      const pulse=.55+.45*Math.sin(i+t*14);
      sp.scale.set(pulse,pulse*1.9,pulse);
    }
  }

  public dispose(): void {
    this.grip?.restore();
    for(const effect of this.effects) effect.batch.dispose();
    for(const geo of this.shapes.values()) if(geo!==this.produce.batch.geometry) geo.dispose();
    this.shapes.clear();
    disposeObject3D(this.group);
  }
}
