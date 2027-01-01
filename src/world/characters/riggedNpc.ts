import { cacheRigTransforms } from '../kosTransforms.ts';
import { advanceSeatPhase, hipDrop, kneeWeight, lapWeight, seatLean } from './seatMotion.ts';
import { attachActorLod } from './actorLod.ts';
import { boundedPoseDelta } from '../../game/core/simulationTiming';
import { GardenPose } from './gardenPose.ts';
import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimatedFbxCharacter, CarryStyle, CharacterGesture, FishingPose, RiggedGlbBundle } from './types';
import { applySocialGesture, gestureEnvelope } from './socialGesturePose';
import { collectSkeleton, getRigTemplate } from './rigTemplate';
import { createPalmUmbrellaMesh } from '../handPropMeshes';
import {
  FISHING_CAST_DURATION_SEC,
  fishingCastRaise,
  fishingCastSwing,
} from '../../game/sideZone/fishingCastAnim';
import {
  WAVE_FOREARM_DIR_X,
  WAVE_FOREARM_DIR_Y,
  WAVE_FOREARM_DIR_Z,
  WAVE_SHOULDER_FOLLOW_X,
  WAVE_SWAY_AMPLITUDE_X,
  WAVE_UPPER_ARM_DIR_X,
  WAVE_UPPER_ARM_DIR_Y,
  WAVE_UPPER_ARM_DIR_Z,
  waveRaiseWeight,
  waveSway,
} from './waveGestureAnim';

const PALM_REACH_FOREARM_RATIO = 0.34;
const RIGHT_PALM_INSET = 0.022;

// Invisible low-poly click/aim hitbox shared by every rigged NPC
let sharedNpcHitboxGeo: THREE.CylinderGeometry | null = null;
let sharedNpcHitboxMat: THREE.MeshBasicMaterial | null = null;

function getSharedNpcHitbox(): { geo: THREE.CylinderGeometry; mat: THREE.MeshBasicMaterial } {
  if (!sharedNpcHitboxGeo) {
    sharedNpcHitboxGeo = new THREE.CylinderGeometry(0.38, 0.38, 1.75, 6);
    sharedNpcHitboxGeo.userData.shared = true;
  }
  if (!sharedNpcHitboxMat) {
    sharedNpcHitboxMat = new THREE.MeshBasicMaterial({
      // Mesh.raycast still tests the cylinder. Skip its transparent GPU draw.
      visible: false,
      colorWrite: false,
      depthWrite: false,
      transparent: true,
      opacity: 0,
    });
    sharedNpcHitboxMat.userData.shared = true;
  }
  return { geo: sharedNpcHitboxGeo, mat: sharedNpcHitboxMat };
}

function prepareRiggedClone(bundle: RiggedGlbBundle, targetHeight: number) {
  const root = new THREE.Group();
  const cloned = SkeletonUtils.clone(bundle.scene) as THREE.Group;
  const skins: THREE.SkinnedMesh[] = [];
  const skeletons = new Set<THREE.Skeleton>();
  cloned.traverse((obj) => {
    if (obj instanceof THREE.SkinnedMesh) {
      skins.push(obj);
      collectSkeleton(obj, skeletons);
    }
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = true;
      m.receiveShadow = true;
      // Prevent SkinnedMesh bind-pose bounding spheres from falsely culling walking/carrying NPCs (e.g. Ojol)
      m.frustumCulled = false;
      // Skip CPU-skinning 70k-vertex SkinnedMeshes during raycasting; the 12-triangle hitbox below handles clicks/aiming!
      m.raycast = () => {};
    }
  });
  const { geo: hitGeo, mat: hitMat } = getSharedNpcHitbox();
  const hitMesh = new THREE.Mesh(hitGeo, hitMat);
  hitMesh.position.y = targetHeight * 0.5;
  hitMesh.castShadow = false;
  hitMesh.receiveShadow = false;
  root.add(hitMesh);

  const { box } = getRigTemplate(bundle, cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const sc = size.y > 0.01 ? targetHeight / size.y : 1;
  let baseClonedY = -box.min.y * sc;
  cloned.scale.setScalar(sc);
  cloned.position.set(-center.x * sc, baseClonedY, -center.z * sc);
  attachActorLod(root, cloned, bundle.modelUrl, skins);
  root.add(cloned);
  return { root, cloned, baseClonedY, sc, skeletons };
}

function findRigBones(cloned: THREE.Group) {
  const findBone = (...names: string[]) => {
    for (const n of names) {
      const found = cloned.getObjectByName(n);
      if (found) return found;
    }
    return null;
  };

  const bThighL = findBone('thigh.L', 'LeftUpLeg', 'LeftLeg', 'mixamorigLeftUpLeg', 'mixamorig:LeftUpLeg');
  const bThighR = findBone('thigh.R', 'RightUpLeg', 'RightLeg', 'mixamorigRightUpLeg', 'mixamorig:RightUpLeg');
  const bShinL = findBone('shin.L', 'LeftLowerLeg', 'LeftLeg', 'mixamorigLeftLeg', 'mixamorig:LeftLeg');
  const bShinR = findBone('shin.R', 'RightLowerLeg', 'RightLeg', 'mixamorigRightLeg', 'mixamorig:RightLeg');
  const bArmL = findBone('upper_arm.L', 'LeftArm', 'mixamorigLeftArm', 'mixamorig:LeftArm');
  const bArmR = findBone('upper_arm.R', 'RightArm', 'mixamorigRightArm', 'mixamorig:RightArm');
  const bForeL = findBone('forearm.L', 'LeftForearm', 'LeftForeArm', 'mixamorigLeftForeArm', 'mixamorig:LeftForeArm');
  const bForeR = findBone('forearm.R', 'RightForearm', 'RightForeArm', 'mixamorigRightForeArm', 'mixamorig:RightForeArm');
  const bHandL = findBone('hand.L', 'LeftHand', 'mixamorigLeftHand', 'mixamorig:LeftHand');
  const bHandR = findBone('hand.R', 'RightHand', 'mixamorigRightHand', 'mixamorig:RightHand');
  const bFootL = findBone('foot.L', 'LeftFoot', 'mixamorigLeftFoot', 'mixamorig:LeftFoot', 'mixamorig:LeftToeBase');
  const bFootR = findBone('foot.R', 'RightFoot', 'mixamorigRightFoot', 'mixamorig:RightFoot', 'mixamorig:RightToeBase');
  const bSpine = findBone('spine', 'Spine', 'Spine1', 'mixamorigSpine', 'mixamorig:Spine', 'chest', 'Chest');
  const bHead = findBone('head', 'Head', 'mixamorigHead', 'mixamorig:Head');
  // Bone naming differs between rigs: fall back to any left/right foot or toe bone.
  let footLBone = bFootL;
  let footRBone = bFootR;
  if (!footLBone || !footRBone) {
    cloned.traverse((o) => {
      if (!(o as THREE.Bone).isBone) return;
      if (!footLBone && /left.*(foot|toe)|foot.*l$/i.test(o.name)) footLBone = o;
      if (!footRBone && /right.*(foot|toe)|foot.*r$/i.test(o.name)) footRBone = o;
    });
  }
  const isMixamoRig = Boolean(bArmL?.name.includes('mixamorig') || bThighL?.name.includes('mixamorig'));
  return { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, bHandL, bHandR, bFootL, bFootR, bSpine, bHead, footLBone, footRBone, isMixamoRig };
}

function createAimBoneToward(root: THREE.Group) {
  // Rig-agnostic helper: aims a limb bone cleanly in character-root space with optional slerp blend weight (zero arm pop!)
  const _vA = new THREE.Vector3();
  const _vB = new THREE.Vector3();
  const _vCur = new THREE.Vector3();
  const _vDes = new THREE.Vector3();
  const _qRootInv = new THREE.Quaternion();
  const _qParWorld = new THREE.Quaternion();
  const _qDelta = new THREE.Quaternion();
  const _qLocalDelta = new THREE.Quaternion();
  const _qIdent = new THREE.Quaternion();
  const aimBoneToward = (
    bone: THREE.Object3D | null,
    child: THREE.Object3D | null,
    dx: number,
    dy: number,
    dz: number,
    weight = 1
  ) => {
    if (!bone || !child || !bone.parent || weight <= 0.005) return;
    // Refresh the chain once, without walking fingers or other descendants.
    child.updateWorldMatrix(true, false);
    if (child.parent !== bone) bone.updateWorldMatrix(true, false);
    _vA.setFromMatrixPosition(bone.matrixWorld);
    _vB.setFromMatrixPosition(child.matrixWorld);
    _vCur.subVectors(_vB, _vA);
    if (_vCur.lengthSq() < 1e-6) return;
    _vCur.normalize();
    root.matrixWorld.decompose(_vA, _qRootInv, _vB);
    _vDes.set(dx, dy, dz).normalize().applyQuaternion(_qRootInv);
    _qDelta.setFromUnitVectors(_vCur, _vDes);
    bone.parent.matrixWorld.decompose(_vA, _qParWorld, _vB);
    _qLocalDelta.copy(_qParWorld).invert().multiply(_qDelta).multiply(_qParWorld);
    if (weight < 0.995) {
      _qLocalDelta.slerp(_qIdent, 1 - weight);
    }
    bone.quaternion.premultiply(_qLocalDelta);
  };
  return { aimBoneToward, _vA, _vB };
}

function setupRigAnimations(cloned: THREE.Group, bundle: RiggedGlbBundle, bones: ReturnType<typeof findRigBones>, root: THREE.Group, baseClonedY: number, skeletons: ReadonlySet<THREE.Skeleton>) {
  const { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, footLBone, footRBone } = bones;
  const mixer = new THREE.AnimationMixer(cloned);
  const { explicitIdle, clipWalk, clipRun } = getRigTemplate(bundle, cloned);
  const actIdle = explicitIdle ? mixer.clipAction(explicitIdle) : null;
  const actWalk = clipWalk ? mixer.clipAction(clipWalk) : null;
  const actRun = clipRun ? mixer.clipAction(clipRun) : null;

  const animState: { current: THREE.AnimationAction | null } = { current: null };
  const switchAction = (next: THREE.AnimationAction | null, fade = 0.22) => {
    if (next === animState.current) {
      if (next) next.paused = false;
      return;
    }
    if (!next) {
      if (animState.current) {
        animState.current.fadeOut(fade);
        animState.current = null;
      }
      return;
    }
    const previous = animState.current;
    const phase = previous && (previous === actWalk || previous === actRun) && (next === actWalk || next === actRun) ? previous.time / previous.getClip().duration : 0;
    next.reset().setEffectiveWeight(1).play();
    next.time = (phase % 1) * next.getClip().duration;
    next.paused = false;
    if (animState.current) animState.current.crossFadeTo(next, fade, false);
    animState.current = next;
  };
  const resetToStandPose = () => {
    for (const skeleton of skeletons) skeleton.pose();
  };

  if (actIdle) {
    switchAction(actIdle, 0.01);
    // Evaluate 1 frame of Idle so hip-bone Y shift (e.g. Mixamo rigged models) is measured accurately
    // and shoes ALWAYS stand flush on top of the road/floor instead of sinking below y=0!
    mixer.update(0.016);
    root.updateMatrixWorld(true);
    const footPos = new THREE.Vector3();
    let minFootY = Infinity;
    for (const fb of [footLBone, footRBone]) {
      if (fb) {
        fb.getWorldPosition(footPos);
        if (footPos.y < minFootY) minFootY = footPos.y;
      }
    }
    if (Number.isFinite(minFootY)) {
      const desiredAnkleY = 0.115;
      if (minFootY < desiredAnkleY - 0.01 || minFootY > desiredAnkleY + 0.14) {
        baseClonedY += desiredAnkleY - minFootY;
        cloned.position.y = baseClonedY;
      }
    }
  } else if (actWalk) {
    // Walk-only GLB: stand naturally in bind/rest pose (both feet straight, never frozen mid-step!)
    actWalk.stop();
    resetToStandPose();
    animState.current = null;
  }

  const restThighLX = bThighL?.rotation.x ?? 0;
  const restThighRX = bThighR?.rotation.x ?? 0;
  const restShinLX = bShinL?.rotation.x ?? 0;
  const restShinRX = bShinR?.rotation.x ?? 0;
  const restArmLX = bArmL?.rotation.x ?? 0;
  const restArmRX = bArmR?.rotation.x ?? 0;
  const restForeLX = bForeL?.rotation.x ?? 0;
  const restForeRX = bForeR?.rotation.x ?? 0;
  return { baseClonedY, mixer, actIdle, actWalk, actRun, switchAction, resetToStandPose, explicitIdle, animState, restThighLX, restThighRX, restShinLX, restShinRX, restArmLX, restArmRX, restForeLX, restForeRX };
}

export interface RiggedSitPoseOptions {
  dropY?: number;
  handsOnThighs?: boolean;
}

export function createRiggedGlbNpc(
  bundle: RiggedGlbBundle,
  targetHeight = 1.7,
  sitPose?: RiggedSitPoseOptions,
  batchUmbrella: boolean | 'street' | ((hex: number) => ReturnType<typeof createPalmUmbrellaMesh>) = false
): AnimatedFbxCharacter {
  let sitDropY = sitPose?.dropY ?? 0.23;
  const sitHandsOnThighs = sitPose?.handsOnThighs === true;
  const { root, cloned, baseClonedY: initialClonedY, sc, skeletons } = prepareRiggedClone(bundle, targetHeight);
  const bones = findRigBones(cloned);
  const { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, bHandL, bHandR, bFootL, bFootR, bSpine, bHead, footLBone, footRBone, isMixamoRig } = bones;
  const { aimBoneToward, _vA, _vB } = createAimBoneToward(root);
  let seatContactY: number | undefined;
  let lapSlope = -0.52;
  if (sitHandsOnThighs && bThighL) {
    root.updateMatrixWorld(true);
    bThighL.getWorldPosition(_vA);
    root.worldToLocal(_vA);
    sitDropY = Math.max(sitDropY, _vA.y - targetHeight * 0.293);
    if (bShinL) {
      // Estimate clothed thigh depth once from the scaled skeleton, without skinning vertices.
      bShinL.getWorldPosition(_vB);
      root.worldToLocal(_vB);
      const thighLength = _vA.distanceTo(_vB);
      seatContactY = _vA.y - sitDropY - 0.37 * thighLength;
      // Match wrist height to the lap even on rigs with longer arms.
      if (bArmL && bForeL && bHandL) {
        const wristY = _vA.y + 0.37 * thighLength;
        bArmL.getWorldPosition(_vA);
        root.worldToLocal(_vA);
        bForeL.getWorldPosition(_vB);
        root.worldToLocal(_vB);
        const elbowY = _vA.y - 0.94 * _vA.distanceTo(_vB);
        bHandL.getWorldPosition(_vA);
        root.worldToLocal(_vA);
        const reach = _vA.distanceTo(_vB);
        if (reach > 0.001) lapSlope = THREE.MathUtils.clamp((wristY - elbowY) / reach, -0.65, -0.12);
      }
    }
  }
  const { baseClonedY, mixer, actIdle, actWalk, actRun, switchAction, resetToStandPose, explicitIdle, animState, restThighLX, restThighRX, restShinLX, restShinRX, restArmLX, restArmRX, restForeLX, restForeRX } = setupRigAnimations(cloned, bundle, bones, root, initialClonedY, skeletons);
  const releaseTransforms = cacheRigTransforms(root);
  const farming = new GardenPose(root,bones,aimBoneToward);
  let walking = false;
  let sprinting = false;
  let holdingPhone = false;
  let sitting = false;
  let riding = false;
  let carrying = false;
  let carryStyle: CarryStyle = 'two_hand';
  let hasUmbrella = false;
  let fishingPose: FishingPose | null = null;
  let fishingWanted = false;
  let fishingTension = 0;
  let fishingClock = 0;
  let fishingBlend = 0;
  let seatPhase = 0;
  let sleepSitBlend = 0;
  let sleepLieBlend = 0;
  let carryBlend = 0;
  let umbrellaBlend = 0;
  let phoneBlend = 0;
  let rideBlend = 0;
  let wasSitting = false;
  let wasCarrying = false;
  let gestureTimer = 0;
  let gestureDuration = 1.6;
  let gestureKind: CharacterGesture | null = null;
  let idleClock = Math.random() * Math.PI * 2;
  let lookTarget: THREE.Vector3 | null = null;
  let headYawCur = 0;
  let prevAppliedHeadYaw = 0;
  let headPitchCur = 0;
  let prevAppliedHeadPitch = 0;
  let spineBendCur = 0;
  let prevAppliedSpineBend = 0;
  let lastPosX = root.position.x;
  let lastPosZ = root.position.z;
  let hasLastPos = false;
  let walkTimeScale = 1;
  let umbrella: ReturnType<typeof createPalmUmbrellaMesh> | null = null;
  let umbrellaHex = -1;
  const palmInverse = new THREE.Matrix4();
  let handPhoneGroup: THREE.Group | null = null;
  if (actIdle && explicitIdle && explicitIdle.duration > 0.1) {
    // Randomize idle clip starting phase so nearby NPCs never bob in robotic unison
    actIdle.time = Math.random() * explicitIdle.duration;
  }

  // Keep the pole beside the face in standing, walking and seated poses.
  const poseUmbrellaArm = () => {
    aimBoneToward(bArmR, bForeR, -0.24, -0.82, 0.56, umbrellaBlend);
    aimBoneToward(bForeR, bHandR, -0.08, 0.76, 0.68, umbrellaBlend);
  };

  const applyWalkState = (w: boolean) => {
    if (actIdle) {
      // Never fade to nothing when a walk clip is missing: stay in Idle instead of T-pose.
      switchAction(w ? (sprinting && actRun ? actRun : actWalk) ?? actIdle : actIdle, 0.2);
    } else if (actWalk) {
      if (w) {
        actWalk.reset().setEffectiveWeight(1).play();
        actWalk.paused = false;
        animState.current = actWalk;
      } else {
        actWalk.stop();
        animState.current = null;
        resetToStandPose();
      }
    }
  };

  const character: AnimatedFbxCharacter = {
    group: root,
    seatContactY,
    isWalking: false,
    isSitting: false,
    setWalking(w: boolean) {
      if (walking === w) return;
      // Movement wins over stand-up blending; never glide away from a bench while seated.
      if (w && !sitting && seatPhase > 0) {
        seatPhase = 0;
        wasSitting = false;
        cloned.position.y = baseClonedY;
      }
      walking = w;
      character.isWalking = w;
      if (w && gestureTimer > 0) {
        // Immediately interrupt standing gestures (e.g. wave after sweeping) when walking starts so feet never float/slide.
        gestureTimer = 0;
        gestureKind = null;
      }
      if (gestureTimer <= 0) applyWalkState(w && !sitting);
    },
    setSprinting(s: boolean) {
      if (sprinting === s) return;
      sprinting = s;
      if (walking && !sitting) applyWalkState(true);
    },
    setHoldingPhone(holding: boolean, instant = false) {
      holdingPhone = holding;
      if (holding && !handPhoneGroup) {
        const phone = new THREE.Group();
        const body = new THREE.Mesh(
          new THREE.BoxGeometry(0.068, 0.132, 0.012),
          new THREE.MeshStandardMaterial({ color: 0x111827, roughness: 0.35, metalness: 0.45 })
        );
        const screen = new THREE.Mesh(
          new THREE.BoxGeometry(0.058, 0.114, 0.004),
          new THREE.MeshStandardMaterial({
            color: 0x60a5fa,
            emissive: 0x3b82f6,
            emissiveIntensity: 0.55,
            roughness: 0.2,
          })
        );
        screen.position.z = -0.006;
        phone.add(body, screen);
        phone.visible = false;
        root.add(phone);
        handPhoneGroup = phone;
      }
      if (instant) {
        phoneBlend = holding && !walking && !sitting && !carrying && gestureTimer <= 0 ? 1 : 0;
      }
    },
    setSitting(s: boolean) {
      if (sitting === s) return;
      const was = sitting;
      sitting = s;
      character.isSitting = s;
      if (s) {
        applyWalkState(false);
      } else if (was && walking) {
        // Snap immediately back to standing pose when getting up so the character
        // never floats/glides off the bench in a sitting pose before standing.
        seatPhase = 0;
        wasSitting = false;
        cloned.position.y = baseClonedY;
        if (!walking && !actIdle) {
          resetToStandPose();
        } else {
          if (bThighL) bThighL.rotation.x = restThighLX;
          if (bThighR) bThighR.rotation.x = restThighRX;
          if (bShinL && bShinL !== bThighL) bShinL.rotation.x = restShinLX;
          if (bShinR && bShinR !== bThighR) bShinR.rotation.x = restShinRX;
          if (bArmL) bArmL.rotation.x = restArmLX;
          if (bArmR) bArmR.rotation.x = restArmRX;
        }
      }
      if (!s && walking) applyWalkState(true);
    },
    setSleepPose(sit: number, lie: number) {
      sleepSitBlend = Number.isFinite(sit) ? Math.max(0, Math.min(1, sit)) : 0;
      sleepLieBlend = Number.isFinite(lie) ? Math.max(0, Math.min(1, lie)) : 0;
    },
    setCarrying(c: boolean, style: CarryStyle = 'two_hand') {
      carrying = c;
      if (c) carryStyle = style;
    },
    /** Nunggang motor/boncengan: saat duduk, kedua tangan menggenggam stang (bukan di paha). */
    setRiding(r: boolean) {
      riding = r;
    },
    setFishingPose(pose: FishingPose | null, tension = 0) {
      if (pose !== null) {
        if (pose !== fishingPose) {
          fishingClock = 0;
        }
        fishingPose = pose;
        fishingWanted = true;
      } else {
        fishingWanted = false;
      }
      if (Number.isFinite(tension)) {
        fishingTension = Math.max(0, Math.min(1, tension));
      }
    },
    setUmbrella(visible: boolean, canopyHex = 0x2563eb) {
      hasUmbrella = visible;
      if (!visible) {
        if (umbrella) umbrella.group.visible = false;
        return;
      }
      if (!umbrella) {
        umbrella = typeof batchUmbrella === 'function'
          ? batchUmbrella(canopyHex)
          : createPalmUmbrellaMesh(canopyHex, batchUmbrella || 'kos');
        umbrella.group.position.set(-0.18, 0.98, 0.16);
        umbrella.setLift(bHandR ? umbrellaBlend : 1);
        root.add(umbrella.group);
        umbrellaHex = canopyHex;
      }
      umbrella.group.visible = true;
      if (umbrellaHex !== canopyHex) {
        umbrella.canopyMat.color.setHex(canopyHex);
        umbrellaHex = canopyHex;
      }
    },
    setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
    get activeGesture() { return gestureTimer > 0 ? gestureKind : null; },
    playGesture(gesture: CharacterGesture, duration = 1.6) {
      // While walking, keep the locomotion clip: swapping it for a gesture makes the feet slide.
      if (walking) return;
      gestureKind = gesture;
      gestureDuration = Number.isFinite(duration) ? Math.max(0.2, duration) : 1.6;
      gestureTimer = gestureDuration;
    },
    getHandPosition(side: 'left' | 'right', out: THREE.Vector3): boolean {
      const handBone = side === 'left' ? bHandL : bHandR;
      const foreBone = side === 'left' ? bForeL : bForeR;
      if (!handBone) return false;
      handBone.getWorldPosition(out);
      root.worldToLocal(out);
      if (foreBone) {
        foreBone.getWorldPosition(_vB);
        root.worldToLocal(_vB);
        _vB.subVectors(out, _vB).normalize();
        out.addScaledVector(_vB, 0.024);
      }
      return true;
    },
    setLookTarget(worldPos: THREE.Vector3 | null) {
      lookTarget = worldPos;
    },
    update(dt: number) {
      farming.restore();
      // Distance-based pose scheduling passes accumulated time (dt*2/4).
      // Clamping to 50ms used to make distant NPCs walk in slow motion.
      const safeDt = boundedPoseDelta(dt);
      idleClock += safeDt;
      fishingClock += safeDt;
      if (gestureTimer > 0) {
        gestureTimer = Math.max(0, gestureTimer - safeDt);
        if (gestureTimer <= 0) {
          applyWalkState(walking && !sitting);
        }
      }
      // The player rig is nested under playerRoot; measure world (not local) motion.
      // Clamp exaggerated arcade-speed steps and ignore teleports.
      if (walking && !sitting && actWalk && safeDt > 0.001) {
        root.getWorldPosition(_vA);
        if (hasLastPos) {
          const moved = Math.hypot(_vA.x - lastPosX, _vA.z - lastPosZ);
          const speed = moved / safeDt;
          if (speed > 0.12 && speed < 12) {
            const running = sprinting && actRun !== null && actIdle !== null;
            const targetTs = Math.max(0.72, Math.min(2.4, speed / (running ? 2.65 : 1.48)));
            walkTimeScale += (targetTs - walkTimeScale) * Math.min(1, safeDt * 8);
            actWalk.setEffectiveTimeScale(walkTimeScale);
            actRun?.setEffectiveTimeScale(walkTimeScale);
          }
        }
        lastPosX = _vA.x;
        lastPosZ = _vA.z;
        hasLastPos = true;
      } else {
        hasLastPos = false;
      }
      // Undo any previous additive head yaw/pitch before mixer/rest evaluation so heads NEVER accumulate!
      if (bHead && (prevAppliedHeadYaw !== 0 || prevAppliedHeadPitch !== 0)) {
        const r = bHead.rotation;
        r.set(r.x - prevAppliedHeadPitch, r.y - prevAppliedHeadYaw, r.z, r.order);
        prevAppliedHeadYaw = prevAppliedHeadPitch = 0;
      }
      if (bSpine && prevAppliedSpineBend !== 0) {
        bSpine.rotation.x -= prevAppliedSpineBend;
        prevAppliedSpineBend = 0;
      }
      const sleepEngaged = sleepSitBlend > 0.01 || sleepLieBlend > 0.01;
      if (!sleepEngaged) {
        if (walking && !sitting) {
          mixer.update(safeDt);
        } else if (actIdle) {
          mixer.update(safeDt);
        }
      }

      // Subtle natural breathing + gentle weight shift when standing idle (Walk-only GLBs never freeze stiff!)
      if (!walking && !sitting && !sleepEngaged) {
        const breathe = 1 + Math.sin(idleClock * 2.2) * 0.008;
        cloned.scale.set(sc, sc * breathe, sc);
      } else {
        cloned.scale.setScalar(sc);
      }

      // Smooth blends for sitting, carrying, umbrella, sprinting, & holding phone so limbs never pop abruptly!
      const chair = !sleepEngaged && !riding && rideBlend <= 0.01;
      if (chair) seatPhase = advanceSeatPhase(seatPhase, sitting, safeDt);
      else seatPhase += ((sitting ? 1 : 0) - seatPhase) * Math.min(1, safeDt * 6.5);
      carryBlend += ((!sitting && carrying ? 1 : 0) - carryBlend) * Math.min(1, safeDt * 10);
      umbrellaBlend += ((hasUmbrella ? 1 : 0) - umbrellaBlend) * Math.min(1, safeDt * 10);
      const wantsPhonePose = holdingPhone && !walking && !sitting && !carrying && gestureTimer <= 0;
      phoneBlend += ((wantsPhonePose ? 1 : 0) - phoneBlend) * Math.min(1, safeDt * 10);
      rideBlend += ((riding && sitting ? 1 : 0) - rideBlend) * Math.min(1, safeDt * 8);
      const wantsFishingPose = fishingWanted && fishingPose !== null && !sitting && !walking && !sleepEngaged;
      fishingBlend += ((wantsFishingPose ? 1 : 0) - fishingBlend) * Math.min(1, safeDt * 10);
      const poseSitWeight = chair ? kneeWeight(seatPhase) : Math.max(seatPhase, sleepSitBlend);
      const lean = chair && seatPhase > 0 ? seatLean(seatPhase, idleClock) : 0;

      if (poseSitWeight > 0.01) {
        wasSitting = true;
        const drop = chair ? hipDrop(poseSitWeight) : poseSitWeight;
        cloned.position.y = baseClonedY - sitDropY * drop;
        // Counter the thigh rotation early so the feet don't kick out.
        const shinWeight = chair ? Math.min(1, poseSitWeight * 5) : poseSitWeight;
        const armWeight = chair ? lapWeight(seatPhase) : poseSitWeight;
        const spread = chair ? 0.09 : 0.04;
        const inward = chair ? 0.28 : 0.12;
        aimBoneToward(bThighL, bShinL, spread, -0.04, 0.99, poseSitWeight);
        aimBoneToward(bThighR, bShinR, -spread, -0.04, 0.99, poseSitWeight);
        aimBoneToward(bShinL, bFootL, 0.0, -0.99, chair ? 0.12 * poseSitWeight : 0.12, shinWeight);
        aimBoneToward(bShinR, bFootR, 0.0, -0.99, chair ? 0.12 * poseSitWeight : 0.12, shinWeight);
        if (sitHandsOnThighs) {
          aimBoneToward(bArmL, bForeL, 0.06, -0.94, 0.34, armWeight);
          aimBoneToward(bForeL, bHandL, -inward, chair ? lapSlope : -0.52, 0.85, armWeight);
          if (umbrellaBlend <= 0.01) {
            aimBoneToward(bArmR, bForeR, -0.06, -0.94, 0.34, armWeight);
            aimBoneToward(bForeR, bHandR, inward, chair ? lapSlope : -0.52, 0.85, armWeight);
          } else {
            poseUmbrellaArm();
          }
        } else {
          aimBoneToward(bArmL, bForeL, 0.12, -0.82, 0.55, armWeight);
          aimBoneToward(bForeL, bHandL, -0.22, -0.35, 0.91, armWeight);
          if (umbrellaBlend <= 0.01) {
            aimBoneToward(bArmR, bForeR, -0.12, -0.82, 0.55, armWeight);
            aimBoneToward(bForeR, bHandR, 0.22, -0.35, 0.91, armWeight);
          } else {
            poseUmbrellaArm();
          }
        }
        if (rideBlend > 0.01) {
          // Condong ke depan sedikit (badan agak menunduk) biar tangan kelihatan memegang stang
          aimBoneToward(bSpine, bHead, 0, 0.9, 0.42, rideBlend * 0.82);
          // Pegangan stang motor: lengan ke depan-bawah & lebih maju, siku menekuk memegang handlebar
          aimBoneToward(bArmL, bForeL, 0.2, -0.34, 0.92, rideBlend);
          aimBoneToward(bForeL, bHandL, -0.08, -0.06, 0.99, rideBlend);
          if (umbrellaBlend <= 0.01) {
            aimBoneToward(bArmR, bForeR, -0.2, -0.34, 0.92, rideBlend);
            aimBoneToward(bForeR, bHandR, 0.08, -0.06, 0.99, rideBlend);
          }
        }
      } else if (wasSitting) {
        wasSitting = false;
        cloned.position.y = baseClonedY;
        if (!walking && !actIdle && !sleepEngaged) {
          resetToStandPose();
        } else {
          if (bThighL) bThighL.rotation.x = restThighLX;
          if (bThighR) bThighR.rotation.x = restThighRX;
          if (bShinL && bShinL !== bThighL) bShinL.rotation.x = restShinLX;
          if (bShinR && bShinR !== bThighR) bShinR.rotation.x = restShinRX;
          if (bArmL) bArmL.rotation.x = restArmLX;
          if (bArmR) bArmR.rotation.x = restArmRX;
        }
      }

      // Smooth, rig-independent arm pose with slerp blend:
      // - Dry + carrying (two_hand): BOTH hands reach forward & slightly inward to hold parcel/basket
      // - Dry + carrying (one_hand): RIGHT arm hangs naturally at side carrying kresek by straps; left arm free
      // - Rain + carrying: RIGHT hand holds umbrella up, LEFT hand holds package or hangs with kresek
      // - Rain only: RIGHT hand holds umbrella up
      // - Procedural prop gestures (sweep, water, sip): natural two-hand/one-hand action poses
      const activePropGesture =
        (!sitting || gestureKind === 'sip' || gestureKind === 'eat') &&
        !sleepEngaged &&
        gestureTimer > 0 &&
        (gestureKind === 'sweep' ||
          gestureKind === 'water' ||
          gestureKind === 'eat' ||
          gestureKind === 'wipe' ||
          gestureKind === 'fry' ||
          gestureKind === 'sip' ||
          gestureKind === 'serve_coffee' ||
          gestureKind === 'pet' ||
          gestureKind === 'router' ||
          gestureKind === 'bulb' ||
          gestureKind === 'drop')
          ? gestureKind
          : null;
      // Postur tetap tegak menapak lantai; membungkuk hanya lewat tulang pinggang (bSpine) agar kaki tidak pernah tenggelam.
      const gestureProgress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
      const propWeight = gestureEnvelope(gestureProgress);
      let desiredSpineBend = 0;
      let desiredHeadPitch = phoneBlend * 0.22;
      const fishingBranchActive =
        fishingPose !== null && fishingBlend > 0.01 && !sitting && !walking && !sleepEngaged;
      if (fishingBranchActive && fishingPose !== null) {
        // Pose memancing: dua tangan menggenggam joran di depan dada, dinamis per fase lempar/tarik.
        wasCarrying = true;
        const w = fishingBlend;
        if (fishingPose === 'casting') {
          // Lempar joran ala Harvest Moon: angkat tinggi ke belakang kepala (ancang-ancang),
          // lalu pecut kuat ke depan sambil badan condong mengikuti lemparan, lalu redam.
          const p = Math.min(1, fishingClock / FISHING_CAST_DURATION_SEC);
          const raise = fishingCastRaise(p);
          const swing = fishingCastSwing(p);
          const hold = Math.max(0, 1 - raise - swing);
          aimBoneToward(
            bArmR,
            bForeR,
            -0.06 * hold - 0.12 * raise - 0.08 * swing,
            -0.58 * hold + 0.66 * raise + 0.18 * swing,
            0.81 * hold - 0.34 * raise + 0.94 * swing,
            w
          );
          aimBoneToward(
            bForeR,
            bHandR,
            0.18 * hold + 0.06 * raise + 0.1 * swing,
            0.22 * hold + 0.86 * raise - 0.02 * swing,
            0.96 * hold - 0.5 * raise + 0.99 * swing,
            w
          );
          aimBoneToward(
            bArmL,
            bForeL,
            0.16 * hold + 0.14 * raise + 0.12 * swing,
            -0.64 * hold + 0.6 * raise + 0.14 * swing,
            0.75 * hold - 0.3 * raise + 0.94 * swing,
            w
          );
          aimBoneToward(
            bForeL,
            bHandL,
            -0.25 * hold - 0.06 * raise - 0.12 * swing,
            0.16 * hold + 0.82 * raise - 0.04 * swing,
            0.95 * hold - 0.46 * raise + 0.99 * swing,
            w
          );
          desiredSpineBend = -0.22 * raise + 0.28 * swing;
          desiredHeadPitch = 0.08 - 0.12 * raise + 0.1 * swing;
        } else {
          let dy = 0;
          let dz = 0;
          let rightCrank = 0;
          let leftHandShift = 0;
          if (fishingPose === 'waiting') {
            const sway = Math.sin(idleClock * 0.9) * 0.02;
            dy = sway;
            dz = -0.02;
            desiredSpineBend = -0.02;
            desiredHeadPitch = 0.1;
          } else if (fishingPose === 'bite') {
            const jerk = Math.sin(idleClock * 24) * 0.03;
            dy = 0.08 + jerk;
            dz = -0.06;
            desiredSpineBend = -0.12;
            desiredHeadPitch = 0.08;
          } else if (fishingPose === 'reeling') {
            const tremor = Math.sin(idleClock * 30) * (0.015 + fishingTension * 0.025);
            dy = 0.1 + fishingTension * 0.16 + tremor;
            dz = -0.05 - fishingTension * 0.1;
            rightCrank = Math.sin(idleClock * 11) * (0.06 + fishingTension * 0.1);
            leftHandShift = Math.sin(idleClock * 5.5) * 0.05;
            desiredSpineBend = -0.05 - fishingTension * 0.14;
            desiredHeadPitch = 0.12;
          } else {
            const lift = Math.min(1, fishingClock / 0.5);
            const easedLift = lift * lift * (3 - 2 * lift);
            dy = 0.14 + easedLift * 0.34;
            dz = -0.08 - easedLift * 0.04;
            desiredSpineBend = -0.08 * easedLift;
            desiredHeadPitch = -0.05 * easedLift;
          }
          aimBoneToward(bArmR, bForeR, -0.06 + rightCrank, -0.58 + dy, 0.81 + dz, w);
          aimBoneToward(bForeR, bHandR, 0.18 + rightCrank * 1.4, 0.22 + dy * 0.5, 0.96 + dz * 0.35, w);
          aimBoneToward(bArmL, bForeL, 0.16 + leftHandShift, -0.64 + dy * 0.85, 0.75 + dz, w);
          aimBoneToward(bForeL, bHandL, -0.25, 0.16 + dy * 0.4, 0.95 + dz * 0.35, w);
        }
      } else if (activePropGesture === 'sweep') {
        wasCarrying = true;
        const sw = Math.sin(idleClock * 8.0);
        // Right hand grips upper broom handle near center-chest, left hand grips lower handle near waist/thigh
        // so the broom stands steeply (~70°) with bristles sweeping right across the floor!
        aimBoneToward(bArmR, bForeR, -0.04 + sw * 0.14, -0.44, 0.88, propWeight);
        aimBoneToward(bForeR, bHandR, 0.48 + sw * 0.14, 0.18, 0.85, propWeight);
        aimBoneToward(bArmL, bForeL, 0.08 + sw * 0.16, -0.86, 0.48, propWeight);
        aimBoneToward(bForeL, bHandL, -0.42 + sw * 0.20, -0.48, 0.76, propWeight);
      } else if (activePropGesture === 'wipe') {
        wasCarrying = true;
        const reach = Math.sin(gestureProgress * Math.PI * 4);
        desiredSpineBend = 0.22 * propWeight;
        desiredHeadPitch = 0.32 * propWeight;
        aimBoneToward(bArmR, bForeR, -0.14 + 0.36 * reach, -0.82, 0.56, propWeight);
        aimBoneToward(bForeR, bHandR, 0.31 + 0.29 * reach, -0.52, 0.83, propWeight);
      } else if (activePropGesture === 'fry') {
        wasCarrying = true;
        const a = gestureProgress * Math.PI * 5;
        desiredSpineBend = .085 * propWeight;
        desiredHeadPitch = .26 * propWeight;
        aimBoneToward(bArmL,bForeL,.14,-.87,.48,propWeight);
        aimBoneToward(bForeL,bHandL,.25,-.26,.94,propWeight);
        aimBoneToward(bArmR,bForeR,-.14+.26*Math.sin(a),-.8,.57,propWeight);
        aimBoneToward(bForeR,bHandR,.34*Math.sin(a),-.21+.21*Math.cos(a),.93,propWeight);
      } else if (activePropGesture === 'eat') {
        wasCarrying = true;
        const lift = Math.sin(Math.PI * gestureProgress) ** 3;
        desiredHeadPitch = (.24 - .13*lift) * propWeight;
        aimBoneToward(bArmR,bForeR,-.16,-.78+.22*lift,.64+.18*lift,propWeight);
        aimBoneToward(bForeR,bHandR,.18+.34*lift,.05+.84*lift,.92-.90*lift,propWeight);
      } else if (activePropGesture === 'sip') {
        wasCarrying = true;
        const progress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
        // Smooth lift-to-mouth curve: rise (0..0.32), hold sip (0.32..0.68), lower (0.68..1.0)
        const sipLift =
          progress < 0.32
            ? progress / 0.32
            : progress < 0.68
              ? 1
              : Math.max(0, (1 - progress) / 0.32);
        const s = sipLift * sipLift * (3 - 2 * sipLift);
        // Keep forearm horizontal-ish near chin/side so fingers grip the C-handle from the side (never dipping into the rim!)
        aimBoneToward(bArmR, bForeR, -0.18 + s * 0.06, -0.78 + s * 0.42, 0.58 + s * 0.30, propWeight);
        aimBoneToward(bForeR, bHandR, 0.28 + s * 0.48, 0.04 + s * 0.36, 0.92 - s * 0.32, propWeight);
      } else if (activePropGesture === 'serve_coffee') {
        // Animasi khusus menyerahkan kopi ke NPC: tangan kanan mengulurkan gelas ke depan setinggi dada,
        // tangan kiri menopang sopan & kepala sedikit mengangguk ramah (berbeda dari minum sendiri / celebrate).
        wasCarrying = true;
        const progress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
        const rawOffer =
          progress < 0.28
            ? progress / 0.28
            : progress < 0.72
              ? 1
              : Math.max(0, (1 - progress) / 0.28);
        const offer = rawOffer * rawOffer * (3 - 2 * rawOffer);
        desiredHeadPitch = 0.14 * offer;
        aimBoneToward(bArmR, bForeR, -0.1 + 0.04 * offer, -0.68 + 0.42 * offer, 0.72 + 0.26 * offer, propWeight);
        aimBoneToward(bForeR, bHandR, 0.16 * offer, -0.06 + 0.14 * offer, 0.98, propWeight);
        aimBoneToward(bArmL, bForeL, 0.12 - 0.04 * offer, -0.76 + 0.3 * offer, 0.62 + 0.28 * offer, propWeight);
        aimBoneToward(bForeL, bHandL, -0.22 * offer, -0.12 + 0.14 * offer, 0.95, propWeight);
      } else if (activePropGesture === 'water') {
        wasCarrying = true;
        const pour = 0.5 + 0.5 * Math.sin(idleClock * 6.0);
        aimBoneToward(bArmR, bForeR, -0.12, -0.62 + pour * 0.12, 0.76, propWeight);
        aimBoneToward(bForeR, bHandR, 0.08, -0.12 + pour * 0.10, 0.98, propWeight);
      } else if (activePropGesture === 'router') {
        // Animasi khusus perbaiki Router WiFi: tangan kiri menopang bodi router setinggi bahu,
        // tangan kanan mengetuk tombol reset & menyetel antena berirama (berbeda dari saklar lampu).
        wasCarrying = true;
        const tap = Math.sin(idleClock * 11.5);
        const antenna = Math.sin(idleClock * 5.2);
        aimBoneToward(bArmL, bForeL, 0.14, -0.22, 0.96, propWeight);
        aimBoneToward(bForeL, bHandL, -0.22, 0.42, 0.88, propWeight);
        aimBoneToward(bArmR, bForeR, -0.12 + antenna * 0.12, -0.06 + tap * 0.12, 0.98, propWeight);
        aimBoneToward(bForeR, bHandR, 0.18 + antenna * 0.18, 0.56 + tap * 0.22, 0.78, propWeight);
      } else if (activePropGesture === 'bulb') {
        // Animasi khusus ganti bohlam: tangan kanan menjangkau tinggi ke atas memutar bohlam, kepala mendongak.
        wasCarrying = true;
        const twist = Math.sin(idleClock * 10.5);
        desiredHeadPitch = -0.26 * propWeight;
        aimBoneToward(bArmR, bForeR, -0.1 + twist * 0.06, 0.74, 0.66, propWeight);
        aimBoneToward(bForeR, bHandR, 0.12 + twist * 0.16, 0.94, 0.28, propWeight);
        aimBoneToward(bArmL, bForeL, 0.14, -0.78, 0.58, propWeight);
        aimBoneToward(bForeL, bHandL, -0.18, -0.12, 0.96, propWeight);
      } else if (activePropGesture === 'drop') {
        // Animasi khusus taruh paket/kresek di depan pintu: membungkuk halus lalu letakkan ke lantai dengan 2 tangan.
        wasCarrying = true;
        const progress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
        const rawDip =
          progress < 0.38
            ? progress / 0.38
            : progress < 0.62
              ? 1
              : Math.max(0, (1 - progress) / 0.38);
        const dip = rawDip * rawDip * (3 - 2 * rawDip);
        desiredSpineBend = 0.34 * dip;
        desiredHeadPitch = 0.24 * dip;
        aimBoneToward(bArmL, bForeL, 0.1, -0.78 - 0.14 * dip, 0.62 - 0.08 * dip, propWeight);
        aimBoneToward(bForeL, bHandL, -0.18, -0.58 - 0.22 * dip, 0.78 - 0.12 * dip, propWeight);
        aimBoneToward(bArmR, bForeR, -0.1, -0.78 - 0.14 * dip, 0.62 - 0.08 * dip, propWeight);
        aimBoneToward(bForeR, bHandR, 0.18, -0.58 - 0.22 * dip, 0.78 - 0.12 * dip, propWeight);
      } else if (activePropGesture === 'pet') {
        // Animasi khusus mengelus peliharaan: pinggang (bSpine) membungkuk ramah, kaki tetap menapak lantai, & tangan kanan mengusap kepala peliharaan.
        wasCarrying = true;
        const progress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
        const rawDip =
          progress < 0.22
            ? progress / 0.22
            : progress < 0.78
              ? 1
              : Math.max(0, (1 - progress) / 0.22);
        const dip = rawDip * rawDip * (3 - 2 * rawDip);
        const stroke = Math.sin(idleClock * 11.5);
        desiredSpineBend = 0.38 * dip;
        desiredHeadPitch = 0.3 * dip;
        aimBoneToward(bArmR, bForeR, -0.06 + stroke * 0.05 * dip, -0.86 - 0.08 * dip, 0.48 + 0.1 * dip, propWeight);
        aimBoneToward(bForeR, bHandR, 0.12 + stroke * 0.18 * dip, -0.72 - 0.12 * dip, 0.64 + stroke * 0.1 * dip, propWeight);
        aimBoneToward(bArmL, bForeL, 0.16, -0.9, 0.32, propWeight);
        aimBoneToward(bForeL, bHandL, -0.1, -0.7, 0.56, propWeight);
      } else if (!sleepEngaged && poseSitWeight < 0.2 && phoneBlend > 0.01 && carryBlend <= 0.01 && umbrellaBlend <= 0.01) {
        // Pose pegang & melihat HP Juragan saat layar HP sedang dibuka.
        wasCarrying = true;
        aimBoneToward(bArmR, bForeR, -0.14, -0.58, 0.78, phoneBlend);
        aimBoneToward(bForeR, bHandR, 0.34, 0.36, 0.86, phoneBlend);
      } else if (!sleepEngaged && poseSitWeight < 0.2 && (carryBlend > 0.01 || umbrellaBlend > 0.01)) {
        wasCarrying = true;
        if (carryBlend > 0.01 && umbrellaBlend > 0.01) {
          if (carryStyle === 'one_hand') {
            aimBoneToward(bArmL, bForeL, 0.18, -0.92, 0.32, carryBlend);
            aimBoneToward(bForeL, bHandL, 0.04, -0.84, 0.52, carryBlend);
          } else {
            aimBoneToward(bArmL, bForeL, 0.1, -0.52, 0.85, carryBlend);
            aimBoneToward(bForeL, bHandL, -0.16, 0.1, 0.98, carryBlend);
          }
          poseUmbrellaArm();
        } else if (carryBlend > 0.01) {
          if (carryStyle === 'one_hand') {
            // Natural relaxed one-hand grocery bag carry on right side
            aimBoneToward(bArmR, bForeR, -0.18, -0.92, 0.32, carryBlend);
            aimBoneToward(bForeR, bHandR, -0.04, -0.84, 0.52, carryBlend);
          } else {
            aimBoneToward(bArmL, bForeL, 0.08, -0.52, 0.85, carryBlend);
            aimBoneToward(bForeL, bHandL, -0.28, 0.1, 0.95, carryBlend);
            aimBoneToward(bArmR, bForeR, -0.08, -0.52, 0.85, carryBlend);
            aimBoneToward(bForeR, bHandR, 0.28, 0.1, 0.95, carryBlend);
          }
        } else if (umbrellaBlend > 0.01) {
          poseUmbrellaArm();
        }
      } else if ((!sitting || gestureKind === 'nod' || gestureKind === 'wave') && !sleepEngaged && gestureTimer > 0 && gestureKind !== null) {
        wasCarrying = true;
        if (gestureKind === 'wave') {
          // Lambaian tangan realistis (prosedural, rig-agnostic): angkat lengan atas ke samping,
          // tekuk siku, telapak terbuka ke depan, lalu ayun lengan bawah kiri-kanan dengan halus.
          const progress = 1 - gestureTimer / Math.max(0.2, gestureDuration);
          const weight = waveRaiseWeight(progress);
          const sway = waveSway(Math.max(0, gestureDuration - gestureTimer));
          aimBoneToward(
            bArmR,
            bForeR,
            WAVE_UPPER_ARM_DIR_X + sway * WAVE_SHOULDER_FOLLOW_X,
            WAVE_UPPER_ARM_DIR_Y,
            WAVE_UPPER_ARM_DIR_Z,
            weight
          );
          aimBoneToward(
            bForeR,
            bHandR,
            WAVE_FOREARM_DIR_X + sway * WAVE_SWAY_AMPLITUDE_X,
            WAVE_FOREARM_DIR_Y,
            WAVE_FOREARM_DIR_Z,
            weight
          );
        } else {
          desiredHeadPitch = applySocialGesture(gestureKind, gestureProgress, bones, aimBoneToward);
          if (gestureKind === 'repair') desiredSpineBend = 0.12 * propWeight;
        }
      } else if (wasCarrying && !sitting && !sleepEngaged) {
        wasCarrying = false;
        if (!walking && !actIdle) {
          resetToStandPose();
        }
      }
      cloned.rotation.x = 0;
      if (poseSitWeight <= 0.01) {
        cloned.position.y = baseClonedY;
      }
      if (sleepLieBlend > 0.01) {
        // Berbaring telentang: kaki lurus sedikit terbuka, satu tangan di perut, tangan
        // lain selonjor di sisi badan. Arah memakai ruang lokal karakter (root sudah
        // diputar -90° oleh cutscene), jadi +z lokal = menghadap langit.
        const w = sleepLieBlend;
        // Kompensasi putaran badan agar lutut terangkat dulu, lalu tumit
        // turun ke kasur. Arah absolut mencegah akumulasi rotasi antarframe.
        const lift = Math.sin(Math.PI * w);
        const tilt = Math.PI / 2 * w;
        const thigh = tilt - 0.48 * lift + 0.04 * (1 - w);
        const shin = tilt + 1.45 * (1 - w) ** 2 + 0.15 * lift;
        const spread = 0.04 + 0.04 * w;
        aimBoneToward(bThighL, bShinL, spread, -Math.sin(thigh), Math.cos(thigh));
        aimBoneToward(bThighR, bShinR, -spread, -Math.sin(thigh), Math.cos(thigh));
        aimBoneToward(bShinL, bFootL, 0.04 * w, -Math.sin(shin), Math.cos(shin));
        aimBoneToward(bShinR, bFootR, -0.04 * w, -Math.sin(shin), Math.cos(shin));
        aimBoneToward(bArmL, bForeL, 0.3, -0.92, 0.16, w);
        aimBoneToward(bForeL, bHandL, -0.86, -0.44, 0.24, w);
        aimBoneToward(bArmR, bForeR, -0.26, -0.95, 0.14, w);
        aimBoneToward(bForeR, bHandR, 0.1, -0.96, 0.24, w);
      }
      if (bSpine) {
        const targetSpine = poseSitWeight <= 0.01 && !sleepEngaged ? desiredSpineBend : 0;
        spineBendCur += (targetSpine - spineBendCur) * Math.min(1, safeDt * 12);
        const bend = spineBendCur + lean;
        if (Math.abs(bend) > 0.005) {
          bSpine.rotation.x += bend;
          prevAppliedSpineBend = bend;
        }
      }
      // Natural clamped head look-at (±35°) & gentle pitch (phone/bulb/drop)
      if (bHead) {
        let desiredYaw = 0.16 * sleepLieBlend ** 3;
        if (lookTarget && !sleepEngaged) {
          root.getWorldPosition(_vA);
          const dx = lookTarget.x - _vA.x;
          const dz = lookTarget.z - _vA.z;
          if (dx * dx + dz * dz > 0.04) {
            let rel = Math.atan2(dx, dz) - root.rotation.y;
            while (rel > Math.PI) rel -= Math.PI * 2;
            while (rel < -Math.PI) rel += Math.PI * 2;
            if (Math.abs(rel) < Math.PI * 0.65) {
              desiredYaw = Math.max(-0.61, Math.min(0.61, rel));
            }
          }
        }
        headYawCur += (desiredYaw - headYawCur) * Math.min(1, safeDt * 7);
        headPitchCur += (desiredHeadPitch - headPitchCur) * Math.min(1, safeDt * 10);
        prevAppliedHeadYaw = Math.abs(headYawCur) > 0.005 ? headYawCur : 0;
        prevAppliedHeadPitch = (Math.abs(headPitchCur) > 0.005 ? headPitchCur : 0) - lean * 0.55;
        if (prevAppliedHeadYaw !== 0 || prevAppliedHeadPitch !== 0) {
          const r = bHead.rotation;
          r.set(r.x + prevAppliedHeadPitch, r.y + prevAppliedHeadYaw, r.z, r.order);
        }
      }
      if (handPhoneGroup) {
        const showPhone =
          phoneBlend > 0.25 &&
          poseSitWeight < 0.2 &&
          !sleepEngaged &&
          !carrying &&
          !hasUmbrella &&
          gestureTimer <= 0 &&
          fishingBlend < 0.25;
        handPhoneGroup.visible = showPhone;
        if (showPhone && bHandR) {
          bHandR.getWorldPosition(_vA);
          root.worldToLocal(_vA);
          handPhoneGroup.position.set(_vA.x - 0.015, _vA.y + 0.04, _vA.z + 0.045);
          handPhoneGroup.rotation.set(-0.42, -0.18, 0.08);
        }
      }
      if (hasUmbrella && umbrella && bHandR) {
        if (fishingBlend > 0.5) {
          umbrella.group.visible = false;
        } else {
          umbrella.group.visible = true;
          bHandR.getWorldPosition(_vA);
          // getWorldPosition refreshed the hand and all its ancestors.
          palmInverse.copy(root.matrixWorld).invert();
          _vA.applyMatrix4(palmInverse);
          if (bForeR) {
            if (bHandR.parent !== bForeR) bForeR.updateWorldMatrix(true, false);
            _vB.setFromMatrixPosition(bForeR.matrixWorld).applyMatrix4(palmInverse);
            // The hand joint is at the wrist. Scale the reach to the character's forearm.
            _vB.subVectors(_vA, _vB);
            _vA.addScaledVector(_vB, PALM_REACH_FOREARM_RATIO);
          }
          umbrella.setLift(umbrellaBlend);
          umbrella.group.position.set(_vA.x + RIGHT_PALM_INSET, _vA.y, _vA.z);
        }
      }
    },
    dispose() {
      releaseTransforms();
      // Release this clone's mixer bindings; shared GLB geometry/materials belong to the cached template.
      mixer.stopAllAction();
      mixer.uncacheRoot(cloned);
      // SkeletonUtils clones own their bone textures, unlike the shared mesh buffers.
      for (const skeleton of skeletons) skeleton.dispose();
    },
  };
  return character;
}
