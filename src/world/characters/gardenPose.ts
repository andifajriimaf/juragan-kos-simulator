import * as THREE from 'three';
import { gestureEnvelope } from './socialGesturePose.ts';
import type { GardenActionKind } from '../../game/sideZone/gardenAnimState.ts';

type Joint = THREE.Object3D | null;
interface Arms {
  bArmR: Joint; bForeR: Joint; bHandR: Joint;
  bArmL: Joint; bForeL: Joint; bHandL: Joint;
  bSpine: Joint; bHead: Joint;
  bThighR: Joint; bThighL: Joint; bShinR: Joint; bShinL: Joint; bFootR: Joint; bFootL: Joint;
}
type Aim = (joint: Joint, child: Joint, x: number, y: number, z: number, weight?: number) => void;
const rigs = new WeakMap<THREE.Object3D, GardenPose>();

export function ownerPose(player?: THREE.Object3D | null) {
  if (player) for (const child of player.children) {
    const pose = rigs.get(child);
    if (pose) return pose;
  }
  return null;
}

// Applied after locomotion. Restore the previous mixer pose before the next rig tick.
export class GardenPose {
  private saved?: {joint: THREE.Object3D; rotation: THREE.Quaternion}[];
  private active = false;
  private savedHips: THREE.Object3D | null = null;
  private savedHipY = 0;
  private readonly leftFootWorld = new THREE.Quaternion();
  private readonly rightFootWorld = new THREE.Quaternion();
  private readonly parentRotation = new THREE.Quaternion();
  private poseWeight = 0;
  private readonly aimBlended: Aim = (joint, child, x, y, z, weight = 1) =>
    this.aim(joint, child, x, y, z, weight * this.poseWeight);
  private readonly bones: Arms;
  private readonly aim: Aim;
  private readonly scratch = new THREE.Vector3();
  readonly right = new THREE.Vector3();
  readonly left = new THREE.Vector3();

  constructor(root: THREE.Group, bones: Arms, aim: Aim) {
    this.bones = bones;
    this.aim = aim;
    if (bones.bHandR && bones.bForeR && bones.bHandL && bones.bForeL) rigs.set(root,this);
  }

  restore(): void {
    if (!this.active || !this.saved) return;
    for (const {joint,rotation} of this.saved) joint.quaternion.copy(rotation);
    if (this.savedHips) this.savedHips.position.y = this.savedHipY;
    this.savedHips = null;
    this.active = false;
  }

  private palm(hand: THREE.Object3D, fore: THREE.Object3D, result: THREE.Vector3) {
    hand.getWorldPosition(result);
    fore.getWorldPosition(this.scratch);
    result.addScaledVector(this.scratch.subVectors(result,this.scratch),.34);
  }

  private footHeight(): number {
    const { bFootL, bFootR } = this.bones;
    if (!bFootL || !bFootR) return 0;
    return Math.min(bFootL.getWorldPosition(this.scratch).y, bFootR.getWorldPosition(this.scratch).y);
  }

  private preserveFootOrientation(foot: Joint, world: THREE.Quaternion) {
    if (!foot?.parent) return;
    foot.parent.getWorldQuaternion(this.parentRotation);
    foot.quaternion.copy(this.parentRotation.invert().multiply(world));
  }

  apply(kind: GardenActionKind, t: number) {
    this.restore();
    t = Number.isFinite(t) ? Math.max(0, Math.min(1, t)) : 0;
    this.poseWeight = gestureEnvelope(t);
    const b = this.bones, aim = this.aimBlended;
    if (!b.bHandR || !b.bForeR || !b.bHandL || !b.bForeL) return;
    this.saved ??= [b.bArmR,b.bForeR,b.bArmL,b.bForeL,b.bSpine,b.bHead,b.bThighR,b.bThighL,b.bShinR,b.bShinL,b.bFootR,b.bFootL]
      .flatMap(joint => joint ? [{joint,rotation:new THREE.Quaternion()}] : []);
    for (const {joint,rotation} of this.saved) rotation.copy(joint.quaternion);
    this.active = true;
    // The hips, not the whole actor/collider, follow the crouch. Preserve ankle
    // orientation and the original support height without computing skinned bounds.
    const hips = b.bThighL?.parent;
    const ground = Boolean(hips?.parent && hips === b.bThighR?.parent && b.bFootL && b.bFootR);
    const supportHeight = ground ? this.footHeight() : 0;
    if (ground && hips) {
      this.savedHips = hips;
      this.savedHipY = hips.position.y;
      b.bFootL?.getWorldQuaternion(this.leftFootWorld);
      b.bFootR?.getWorldQuaternion(this.rightFootWorld);
    }
    const wave = Math.sin(Math.PI*t);
    const dip = kind==='hoe' ? Math.sin(Math.min(t/.9,1)*Math.PI) : wave;
    const bend = dip*(kind==='water' ? .12 : kind==='harvest' ? .44 : .52);
    aim(b.bSpine,b.bHead,0,1,bend);
    if (b.bHead) b.bHead.rotation.x += .11*wave;
    const knee = Math.sqrt(wave)*(kind==='water' ? .48 : kind==='harvest' ? .79 : 1.02);
    aim(b.bThighL,b.bShinL,.12,-1,knee);
    aim(b.bThighR,b.bShinR,-.12,-1,knee);
    aim(b.bShinL,b.bFootL,0,-1,-knee);
    aim(b.bShinR,b.bFootR,0,-1,-knee);
    if (kind==='hoe') {
      aim(b.bArmR,b.bForeR,-.12,-.35-.55*dip,.85);
      aim(b.bForeR,b.bHandR,.63,.93-1.05*dip,.66);
      aim(b.bArmL,b.bForeL,.06,-.08-.7*dip,.94);
      aim(b.bForeL,b.bHandL,-.65,.4-1.12*dip,.99);
    } else if (kind==='harvest') {
      const lift = Math.sin((t-.48)*Math.PI);
      aim(b.bArmR,b.bForeR,-.14,-.87,.48);
      aim(b.bArmL,b.bForeL,.14,-.87,.48);
      aim(b.bForeR,b.bHandR,.42,lift,.84);
      aim(b.bForeL,b.bHandL,-.42,lift,.84);
    } else {
      const sweep = Math.sin(t*Math.PI*2.5);
      aim(b.bArmR,b.bForeR,-.12,-.79,.68);
      aim(b.bForeR,b.bHandR,.17+.34*sweep,kind==='plant' ? -.52*wave : .16-.19*wave,1);
      aim(b.bArmL,b.bForeL,.31,-.86,.24);
      aim(b.bForeL,b.bHandL,-.12,-.55,.77);
    }
    if (ground && hips?.parent) {
      this.preserveFootOrientation(b.bFootL, this.leftFootWorld);
      this.preserveFootOrientation(b.bFootR, this.rightFootWorld);
      const difference = supportHeight - this.footHeight();
      const scaleY = hips.parent.getWorldScale(this.scratch).y;
      if (scaleY > 0.001) hips.position.y += THREE.MathUtils.clamp(difference / scaleY, -0.35, 0.15);
    }
    this.palm(b.bHandR,b.bForeR,this.right);
    this.palm(b.bHandL,b.bForeL,this.left);
  }
}
