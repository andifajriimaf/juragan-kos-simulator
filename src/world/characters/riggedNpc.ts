import * as THREE from 'three';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { AnimatedFbxCharacter, CharacterGesture, QuaterniusCharOptions, RiggedGlbBundle } from './types';
import { computeSkinnedBox3, normalizeCharacterPaletteMaterials } from './modelUtils';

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
  const isMobileDevice =
    (typeof window !== 'undefined' && window.matchMedia?.('(pointer: coarse)').matches) ||
    (typeof navigator !== 'undefined' && /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));
  normalizeCharacterPaletteMaterials(cloned);
  cloned.traverse((obj) => {
    const m = obj as THREE.Mesh;
    if (m.isMesh) {
      m.castShadow = !isMobileDevice;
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

  const box = computeSkinnedBox3(cloned);
  const size = new THREE.Vector3();
  const center = new THREE.Vector3();
  box.getSize(size);
  box.getCenter(center);
  const sc = size.y > 0.01 ? targetHeight / size.y : 1;
  let baseClonedY = -box.min.y * sc;
  cloned.scale.setScalar(sc);
  cloned.position.set(-center.x * sc, baseClonedY, -center.z * sc);
  // Hemmed outfits (Ibu Kos' daster, Pak Budi's sarong) hang BELOW the feet, so mesh-box
  // grounding leaves the soles floating in the air. When the foot bones clearly sit above
  // the box floor, drop the rig until the soles (ankle bone minus ~9cm) rest at y=0.
  // Pants/shorts models have feet at the box floor, so their grounding is untouched.
  const footBones = findRigBones(cloned);
  const soleProbe = new THREE.Vector3();
  let soleY = Infinity;
  for (const fb of [footBones.footLBone, footBones.footRBone]) {
    if (!fb) continue;
    fb.getWorldPosition(soleProbe);
    soleY = Math.min(soleY, soleProbe.y - 0.09 * sc);
  }
  if (Number.isFinite(soleY) && soleY > 0.015) {
    cloned.position.y -= soleY;
    baseClonedY = cloned.position.y;
  }
  root.add(cloned);
  return { root, cloned, baseClonedY, sc };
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
  return { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, bHandL, bHandR, bFootL, bFootR, bHead, footLBone, footRBone, isMixamoRig };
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
    // Only update the local arm chain (avoid full 65-bone skeleton traversal per frame for cool mobile CPU!)
    bone.parent.updateWorldMatrix(true, false);
    bone.updateWorldMatrix(false, true);
    bone.getWorldPosition(_vA);
    child.getWorldPosition(_vB);
    _vCur.subVectors(_vB, _vA);
    if (_vCur.lengthSq() < 1e-6) return;
    _vCur.normalize();
    root.getWorldQuaternion(_qRootInv);
    _vDes.set(dx, dy, dz).normalize().applyQuaternion(_qRootInv);
    _qDelta.setFromUnitVectors(_vCur, _vDes);
    bone.parent.getWorldQuaternion(_qParWorld);
    _qLocalDelta.copy(_qParWorld).invert().multiply(_qDelta).multiply(_qParWorld);
    if (weight < 0.995) {
      _qLocalDelta.slerp(_qIdent, 1 - weight);
    }
    bone.quaternion.premultiply(_qLocalDelta);
  };
  return { aimBoneToward, _vA };
}

function setupRigAnimations(cloned: THREE.Group, bundle: RiggedGlbBundle, bones: ReturnType<typeof findRigBones>, root: THREE.Group, baseClonedY: number) {
  const { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, footLBone, footRBone } = bones;
  const mixer = new THREE.AnimationMixer(cloned);
  // Keep only tracks whose target bone exists on this skeleton: unmatched tracks spam
  // "No target node found" and leave parts of the body unanimated.
  const boneNames = new Set<string>();
  cloned.traverse((o) => boneNames.add(o.name));
  const clips = bundle.clips.map((clip) => {
    const copy = clip.clone();
    copy.tracks = copy.tracks.filter((t) => {
      const dot = t.name.lastIndexOf('.');
      const node = dot > 0 ? t.name.slice(0, dot) : t.name;
      return boneNames.has(node);
    });
    return copy;
  });
  const explicitIdle = clips.find((c) => /^idle/i.test(c.name)) ?? null;
  const clipWalk = clips.find((c) => /walk/i.test(c.name)) ?? null;
  const explicitSpecial =
    clips.find((c) => /wave|lookphone|lookaround|talk|greet/i.test(c.name)) ?? null;

  const actIdle = explicitIdle ? mixer.clipAction(explicitIdle) : null;
  const actWalk = clipWalk ? mixer.clipAction(clipWalk) : null;
  const actSpecial = explicitSpecial ? mixer.clipAction(explicitSpecial) : null;
  // Gestures are one-shots: play once and hold the final pose instead of looping the wave/talk clip.
  if (actSpecial) {
    actSpecial.setLoop(THREE.LoopOnce, 1);
    actSpecial.clampWhenFinished = true;
  }

  // Measure this clip's authored ground speed (foot excursion / duration, in world units
  // after the clone's scale) so every character's walk cycle is timeScaled to the SAME
  // real-world speed. Different GLBs author their strides very differently; a fixed
  // divisor makes some skate and others strut. Falls back to 1.48 m/s when unmeasurable.
  let walkAuthoredSpeed = 1.48;
  const measureFoot = footLBone ?? footRBone;
  if (actWalk && clipWalk && measureFoot && clipWalk.duration > 0.05) {
    const dur = clipWalk.duration;
    const probe = new THREE.Vector3();
    let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
    actWalk.play();
    for (let i = 0; i < 16; i++) {
      mixer.setTime((i / 16) * dur);
      measureFoot.getWorldPosition(probe);
      if (probe.x < minX) minX = probe.x;
      if (probe.x > maxX) maxX = probe.x;
      if (probe.z < minZ) minZ = probe.z;
      if (probe.z > maxZ) maxZ = probe.z;
    }
    actWalk.stop();
    mixer.setTime(0);
    const range = Math.max(maxX - minX, maxZ - minZ);
    if (range > 0.05) walkAuthoredSpeed = range / dur;
  }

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
    next.reset().setEffectiveWeight(1).play();
    next.paused = false;
    if (animState.current) animState.current.crossFadeTo(next, fade, false);
    animState.current = next;
  };
  const resetToStandPose = () => {
    cloned.traverse((obj) => {
      if (obj instanceof THREE.SkinnedMesh && obj.skeleton) {
        obj.skeleton.pose();
      }
    });
  };

  if (actIdle) {
    switchAction(actIdle, 0.01);
    // Evaluate 1 frame of Idle so hip-bone Y shift (e.g. Mixamo ibu_kos.glb) is measured accurately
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
      const desiredAnkleY = 0.095;
      if (minFootY < desiredAnkleY - 0.015 || minFootY > desiredAnkleY + 0.14) {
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
  return { mixer, actIdle, actWalk, actSpecial, switchAction, resetToStandPose, explicitIdle, animState, walkAuthoredSpeed, restThighLX, restThighRX, restShinLX, restShinRX, restArmLX, restArmRX, restForeLX, restForeRX };
}

export function createRiggedGlbNpc(
  bundle: RiggedGlbBundle,
  targetHeight = 1.7,
  opts?: QuaterniusCharOptions
): AnimatedFbxCharacter {
  const dynamicGrounding = Boolean(opts?.dynamicGrounding);
  const { root, cloned, baseClonedY, sc } = prepareRiggedClone(bundle, targetHeight);
  const bones = findRigBones(cloned);
  const { bThighL, bThighR, bShinL, bShinR, bArmL, bArmR, bForeL, bForeR, bHandL, bHandR, bFootL, bFootR, bHead, footLBone, footRBone, isMixamoRig } = bones;
  const { aimBoneToward, _vA } = createAimBoneToward(root);
  const { mixer, actIdle, actWalk, actSpecial, switchAction, resetToStandPose, explicitIdle, animState, walkAuthoredSpeed, restThighLX, restThighRX, restShinLX, restShinRX, restArmLX, restArmRX, restForeLX, restForeRX } = setupRigAnimations(cloned, bundle, bones, root, baseClonedY);
  let walking = false;
  let sitting = false;
  let carrying = false;
  let hasUmbrella = false;
  let sitBlend = 0;
  let carryBlend = 0;
  let umbrellaBlend = 0;
  let wasSitting = false;
  let wasCarrying = false;
  let gestureTimer = 0;
  let idleClock = Math.random() * Math.PI * 2;
  let lookTarget: THREE.Vector3 | null = null;
  let headYawCur = 0;
  let prevAppliedHeadYaw = 0;
  let lastPosX = root.position.x;
  let lastPosZ = root.position.z;
  let hasLastPos = false;
  let walkTimeScale = 1;
  let groundAdjY = 0;
  let umbrellaGroup: THREE.Group | null = null;
  let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;
  if (actIdle && explicitIdle && explicitIdle.duration > 0.1) {
    // Randomize idle clip starting phase so nearby NPCs never bob in robotic unison
    actIdle.time = Math.random() * explicitIdle.duration;
  }

  const applyWalkState = (w: boolean) => {
    if (actIdle) {
      // Never fade to nothing when a walk clip is missing: stay in Idle instead of T-pose.
      switchAction(w && actWalk ? actWalk : actIdle, 0.2);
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
    isWalking: false,
    isSitting: false,
    setWalking(w: boolean) {
      if (walking === w) return;
      walking = w;
      character.isWalking = w;
      if (gestureTimer <= 0) applyWalkState(w);
    },
    setSitting(s: boolean) {
      if (sitting === s) return;
      const was = sitting;
      sitting = s;
      character.isSitting = s;
      if (s) {
        applyWalkState(false);
      } else if (was) {
        // Snap immediately back to standing pose when getting up so the character
        // never floats/glides off the bench in a sitting pose before standing.
        sitBlend = 0;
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
    },
    setCarrying(c: boolean) {
      carrying = c;
    },
    setUmbrella(visible: boolean, canopyHex = 0x2563eb) {
      hasUmbrella = visible;
      if (visible && !umbrellaGroup) {
        umbrellaGroup = new THREE.Group();
        // Pivot (0, 0, 0) sits right in the palm so tilting never pulls the shaft out of the hand!
        const pole = new THREE.Mesh(
          new THREE.CylinderGeometry(0.014, 0.014, 0.94, 6),
          new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.5 })
        );
        pole.position.y = 0.41;
        umbrellaGroup.add(pole);
        umbrellaCanopyMat = new THREE.MeshStandardMaterial({
          color: canopyHex,
          roughness: 0.55,
          side: THREE.DoubleSide,
        });
        const canopy = new THREE.Mesh(
          new THREE.SphereGeometry(0.52, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45),
          umbrellaCanopyMat
        );
        canopy.position.y = 0.36;
        umbrellaGroup.add(canopy);
        umbrellaGroup.position.set(-0.18, 0.98, 0.16);
        umbrellaGroup.rotation.set(-0.14, 0, 0.16);
        root.add(umbrellaGroup);
      }
      if (umbrellaGroup) {
        umbrellaGroup.visible = visible;
        if (umbrellaCanopyMat) umbrellaCanopyMat.color.setHex(canopyHex);
      }
    },
    setBuildAndHeight(_bodyBuild: number, _heightRatio: number) {},
    playGesture(_gesture: CharacterGesture, duration = 1.6) {
      // While walking, keep the locomotion clip: swapping it for a gesture makes the feet slide.
      if (walking) return;
      gestureTimer = duration;
      if (actSpecial) {
        // Restart a finished one-shot gesture instead of holding its final pose.
        actSpecial.time = 0;
        switchAction(actSpecial, 0.16);
      }
    },
    setLookTarget(worldPos: THREE.Vector3 | null) {
      lookTarget = worldPos;
    },
    update(dt: number) {
      const safeDt = Math.min(dt, 0.05);
      idleClock += safeDt;
      if (gestureTimer > 0) {
        gestureTimer = Math.max(0, gestureTimer - safeDt);
        if (gestureTimer <= 0) {
          applyWalkState(walking && !sitting);
        }
      }
      // Match walk cycle speed to actual world displacement so feet never slide!
      if (walking && !sitting && actWalk && safeDt > 0.001) {
        if (hasLastPos) {
          const moved = Math.hypot(root.position.x - lastPosX, root.position.z - lastPosZ);
          const speed = moved / safeDt;
          if (speed > 0.12) {
            const targetTs = Math.max(0.5, Math.min(2.6, speed / walkAuthoredSpeed));
            walkTimeScale += (targetTs - walkTimeScale) * Math.min(1, safeDt * 8);
            actWalk.setEffectiveTimeScale(walkTimeScale);
          }
        }
        lastPosX = root.position.x;
        lastPosZ = root.position.z;
        hasLastPos = true;
      } else {
        hasLastPos = false;
      }
      // Undo any previous additive head yaw before mixer/rest evaluation so heads NEVER accumulate & spin 360°!
      if (bHead && prevAppliedHeadYaw !== 0) {
        bHead.rotation.y -= prevAppliedHeadYaw;
        prevAppliedHeadYaw = 0;
      }
      if (walking && !sitting) {
        mixer.update(safeDt);
      } else if (actIdle || (gestureTimer > 0 && actSpecial)) {
        mixer.update(safeDt);
      }

      // Dynamic grounding (player only): keep the lowest sole planted on the root plane
      // while walking so feet neither sink into steps nor float mid-stride.
      if (dynamicGrounding && !sitting) {
        if (walking && (footLBone || footRBone)) {
          let minSoleY = Infinity;
          for (const fb of [footLBone, footRBone]) {
            if (!fb) continue;
            fb.getWorldPosition(_vA);
            root.worldToLocal(_vA);
            const soleY = _vA.y - 0.09 * sc;
            if (soleY < minSoleY) minSoleY = soleY;
          }
          if (Number.isFinite(minSoleY)) {
            const targetAdj = Math.max(-0.08, Math.min(0.08, -minSoleY));
            groundAdjY += (targetAdj - groundAdjY) * Math.min(1, safeDt * 10);
          }
        } else {
          groundAdjY += (0 - groundAdjY) * Math.min(1, safeDt * 6);
        }
        cloned.position.y = baseClonedY + groundAdjY;
      }

      // Subtle natural breathing + gentle weight shift when standing idle (Walk-only GLBs never freeze stiff!)
      if (!walking && !sitting) {
        const breathe = 1 + Math.sin(idleClock * 2.2) * 0.008;
        cloned.scale.set(sc, sc * breathe, sc);
      } else {
        cloned.scale.setScalar(sc);
      }

      // Smooth blends for sitting (~0.38s), carrying, & umbrella so limbs never pop abruptly!
      sitBlend += ((sitting ? 1 : 0) - sitBlend) * Math.min(1, safeDt * 6.5);
      carryBlend += ((!sitting && carrying ? 1 : 0) - carryBlend) * Math.min(1, safeDt * 10);
      umbrellaBlend += ((hasUmbrella ? 1 : 0) - umbrellaBlend) * Math.min(1, safeDt * 10);

      if (sitBlend > 0.01) {
        wasSitting = true;
        cloned.position.y = baseClonedY - 0.34 * sitBlend;
        // Rig-independent sitting pose: works cleanly on ALL tenant GLBs, Ibu Kos, Bapak Kos, & riders!
        // Thighs tilt slightly downward so knees drop and feet reach the floor/footboard
        // instead of dangling in the air under a level thigh + vertical shin.
        aimBoneToward(bThighL, bShinL, 0.04, -0.3, 0.95, sitBlend);
        aimBoneToward(bThighR, bShinR, -0.04, -0.3, 0.95, sitBlend);
        aimBoneToward(bShinL, bFootL, 0.0, -0.98, 0.18, sitBlend);
        aimBoneToward(bShinR, bFootR, 0.0, -0.98, 0.18, sitBlend);
        aimBoneToward(bArmL, bForeL, 0.12, -0.82, 0.55, sitBlend);
        aimBoneToward(bForeL, bHandL, -0.22, -0.35, 0.91, sitBlend);
        if (umbrellaBlend <= 0.01) {
          aimBoneToward(bArmR, bForeR, -0.12, -0.82, 0.55, sitBlend);
          aimBoneToward(bForeR, bHandR, 0.22, -0.35, 0.91, sitBlend);
        } else {
          // Keep right hand holding umbrella handle close to shoulder so canopy centers over head!
          aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
          aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
        }
      } else if (wasSitting) {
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

      // Smooth, rig-independent arm pose with slerp blend:
      // - Dry + carrying: BOTH hands reach forward & slightly inward to hold the package/basket
      // - Rain + carrying: RIGHT hand holds umbrella up, LEFT hand holds package/kresek
      // - Rain only: RIGHT hand holds umbrella up
      if (sitBlend < 0.2 && (carryBlend > 0.01 || umbrellaBlend > 0.01)) {
        wasCarrying = true;
        if (carryBlend > 0.01 && umbrellaBlend > 0.01) {
          aimBoneToward(bArmL, bForeL, 0.12, -0.72, 0.68, carryBlend);
          aimBoneToward(bForeL, bHandL, -0.1, -0.05, 0.99, carryBlend);
          aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
          aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
        } else if (carryBlend > 0.01) {
          aimBoneToward(bArmL, bForeL, 0.08, -0.72, 0.69, carryBlend);
          aimBoneToward(bForeL, bHandL, -0.32, -0.05, 0.94, carryBlend);
          aimBoneToward(bArmR, bForeR, -0.08, -0.72, 0.69, carryBlend);
          aimBoneToward(bForeR, bHandR, 0.32, -0.05, 0.94, carryBlend);
        } else if (umbrellaBlend > 0.01) {
          aimBoneToward(bArmR, bForeR, -0.1, -0.82, 0.56, umbrellaBlend);
          aimBoneToward(bForeR, bHandR, 0.14, 0.72, 0.68, umbrellaBlend);
        }
      } else if (!sitting && gestureTimer > 0 && !actSpecial) {
        wasCarrying = true;
        if (bArmR) bArmR.rotation.x = (isMixamoRig ? 1.25 : restArmRX - 1.35) + Math.sin(idleClock * 11) * 0.22;
        if (bForeR) bForeR.rotation.x = isMixamoRig ? 0.45 : restForeRX - 0.5;
      } else if (wasCarrying && !sitting) {
        wasCarrying = false;
        if (!walking && !actIdle) {
          resetToStandPose();
        }
      }
      // Natural clamped head look-at (±35°) when Juragan is nearby or conversing!
      if (bHead) {
        let desiredYaw = 0;
        if (lookTarget) {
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
        if (Math.abs(headYawCur) > 0.005) {
          bHead.rotation.y += headYawCur;
          prevAppliedHeadYaw = headYawCur;
        }
      }
      if (hasUmbrella && umbrellaGroup && bHandR) {
        bHandR.updateWorldMatrix(true, false);
        bHandR.getWorldPosition(_vA);
        root.worldToLocal(_vA);
        umbrellaGroup.position.set(_vA.x + 0.025, _vA.y + 0.05, _vA.z + 0.045);
      }
    },
    dispose() {
      // Release this clone's mixer bindings; shared GLB geometry/materials belong to the cached template.
      mixer.stopAllAction();
      mixer.uncacheRoot(root);
    },
  };
  return character;
}
