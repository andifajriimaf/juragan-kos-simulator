import * as THREE from 'three';
import { BU_DEWI_HOURS } from '../game/economy/businessHours.ts';
import { panCover, PAN_X, PAN_Z } from './warungProps.ts';
import type { WarungShift } from './warungShift';
import type { AnimatedFbxCharacter } from './characters/types';

// One hanging sign, four panels on a single atlas. Only the UV offset changes.
function hoursSign() {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 512;
  const ctx = canvas.getContext('2d')!;
  ['TUTUP', 'BERSIAP', 'BUKA', 'TUTUP'].forEach((word, i) => {
    ctx.save();
    ctx.translate(0, i * 128);
    ctx.strokeStyle = '#85582e';
    ctx.lineWidth = 6;
    ctx.beginPath();
    ctx.moveTo(36, 50);
    ctx.lineTo(64, 0);
    ctx.moveTo(220, 50);
    ctx.lineTo(192, 0);
    ctx.stroke();
    ctx.fillStyle = '#f1ca83';
    ctx.beginPath();
    ctx.roundRect(5, 33, 246, 92, 12);
    ctx.fill();
    ctx.fillStyle = ['#873726', '#98521b', '#11654d', '#873726'][i];
    ctx.beginPath();
    ctx.roundRect(11, 39, 234, 80, 8);
    ctx.fill();
    ctx.textAlign = 'center';
    ctx.fillStyle = '#fff3d6';
    ctx.font = 'bold 40px sans-serif';
    ctx.fillText(word, 128, 80);
    ctx.font = 'bold 26px sans-serif';
    ctx.fillText(i === 3 ? 'Besok 17.00' : BU_DEWI_HOURS, 128, 109);
    ctx.restore();
  });
  const map = new THREE.CanvasTexture(canvas);
  map.colorSpace = THREE.SRGBColorSpace;
  map.repeat.y = 0.25;
  const sign = new THREE.Mesh(
    new THREE.PlaneGeometry(0.825, 0.4125),
    new THREE.MeshBasicMaterial({ map, alphaTest: 0.4 }),
  );
  sign.name = 'warung_hours';
  sign.position.set(0.585, 1.615, 1.195);
  return sign;
}

export class WarungLights {
  private sign = hoursSign();
  private cover = panCover();
  private cloth = new THREE.Mesh(
    new THREE.BoxGeometry(0.175, 0.033, 0.14),
    new THREE.MeshStandardMaterial({ color: 0xf0b572 }),
  );
  private lamp = new THREE.Mesh(
    new THREE.SphereGeometry(0.125, 12, 8),
    new THREE.MeshStandardMaterial({ color: 0xc65426, emissive: 0xff9e32 }),
  );
  private palm = new THREE.Vector3();
  private panel = -1;
  private lastLid = -1;
  private kitchenX: number;
  private kitchenZ: number;
  constructor(group: THREE.Group) {
    this.kitchenX = group.position.x - PAN_X;
    this.kitchenZ = group.position.z - PAN_Z;
    this.lamp.name = 'warung_lamp';
    this.lamp.scale.y = 1.36;
    this.lamp.position.set(-0.81, 1.65, 1.13);
    this.cloth.visible = false;
    this.cloth.name = 'warung_cloth';
    group.add(this.lamp, this.cover, this.sign, this.cloth);
  }
  sync(shift: WarungShift, rig: AnimatedFbxCharacter | null) {
    const panel =
      shift.phase === 'open'
        ? 2
        : shift.phase === 'setup'
          ? 1
          : shift.phase === 'packing' || shift.phase === 'last'
            ? 3
            : 0;
    if (panel !== this.panel) {
      this.panel = panel;
      this.sign.material.map!.offset.y = (3 - panel) * 0.25;
    }
    this.lamp.material.emissiveIntensity = shift.lamp * 1.65;
    const u = shift.lid;
    if (this.lastLid !== u) {
      this.lastLid = u;
      // Pivot about the outer rim of the wok instead of sliding through the worktop.
      const angle = u * 1.85;
      this.cover.position.set(
        this.kitchenX + 0.245 * (1 - Math.cos(angle)),
        1.07 + 0.245 * Math.sin(angle),
        this.kitchenZ,
      );
      this.cover.rotation.z = -angle;
    }
    this.cloth.visible = rig?.activeGesture === 'wipe' && (shift.phase === 'setup' || shift.phase === 'packing');
    if (this.cloth.visible && rig?.getHandPosition?.('right', this.palm)) {
      this.palm.applyQuaternion(rig.group.quaternion).add(rig.group.position);
      this.cloth.position.set(
        4.7 - THREE.MathUtils.clamp(this.palm.x, 5.02, 5.44),
        0.826,
        this.kitchenZ + PAN_Z - this.palm.z,
      );
    }
  }
}
