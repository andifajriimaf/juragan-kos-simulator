import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import * as SkeletonUtils from 'three/examples/jsm/utils/SkeletonUtils.js';

export interface RiggedCharacterInstance {
  group: THREE.Group;
  isWalking: boolean;
  setWalking: (walking: boolean) => void;
  update: (dt: number) => void;
}

interface LoadedAssets {
  rpmScene: THREE.Group;
  michelleScene: THREE.Group;
  mixamoIdle: THREE.AnimationClip | null;
  mixamoWalk: THREE.AnimationClip | null;
}

function makeContactShadow(): THREE.Mesh {
  const mat = new THREE.MeshBasicMaterial({
    color: 0x000000,
    transparent: true,
    opacity: 0.24,
    depthWrite: false,
  });
  const shadow = new THREE.Mesh(new THREE.CircleGeometry(0.42, 24), mat);
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.015;
  return shadow;
}

function remapMixamoClip(clip: THREE.AnimationClip): THREE.AnimationClip {
  const tracks: THREE.KeyframeTrack[] = [];
  for (const t of clip.tracks) {
    if (!t.name.endsWith('.quaternion')) continue;
    // Skip Hips root orientation so Michelle stays 100% upright in her native armature space
    if (t.name.toLowerCase().includes('hips')) continue;
    tracks.push(t.clone());
  }
  return new THREE.AnimationClip(clip.name + '_mixamo', clip.duration, tracks);
}

class RealisticCharacterManager {
  private loader = new GLTFLoader();
  private assets: LoadedAssets | null = null;
  private loadingPromise: Promise<LoadedAssets> | null = null;

  public async loadAll(): Promise<LoadedAssets> {
    if (this.assets) return this.assets;
    if (this.loadingPromise) return this.loadingPromise;

    this.loadingPromise = (async () => {
      const [rpmGltf, michelleGltf, soldierGltf] = await Promise.all([
        this.loader.loadAsync('./models/readyplayer.me.glb'),
        this.loader.loadAsync('./models/Michelle.glb'),
        this.loader.loadAsync('./models/Soldier.glb'),
      ]);

      const idleSrc = soldierGltf.animations.find((a) => a.name.toLowerCase().includes('idle')) || null;
      const walkSrc = soldierGltf.animations.find((a) => a.name.toLowerCase().includes('walk')) || null;

      this.assets = {
        rpmScene: rpmGltf.scene,
        michelleScene: michelleGltf.scene,
        mixamoIdle: idleSrc ? remapMixamoClip(idleSrc) : null,
        mixamoWalk: walkSrc ? remapMixamoClip(walkSrc) : null,
      };
      return this.assets;
    })();

    return this.loadingPromise;
  }

  public isReady(): boolean {
    return this.assets !== null;
  }

  public create(
    variant: 'player' | 'male' | 'female',
    tintHex?: number
  ): RiggedCharacterInstance | null {
    if (!this.assets) return null;

    if (variant === 'female') {
      return this.createMichelle(tintHex);
    }
    return this.createRpm(variant === 'player' ? 1.76 : 1.72, tintHex);
  }

  private createRpm(targetHeight: number, tintHex?: number): RiggedCharacterInstance {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(this.assets!.rpmScene) as THREE.Group;

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (tintHex !== undefined && mesh.material) {
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (mat && 'color' in mat && typeof mat.name === 'string') {
            const lower = (mesh.name + ' ' + mat.name).toLowerCase();
            if (lower.includes('outfit') || lower.includes('top') || lower.includes('shirt')) {
              const clonedMat = mat.clone() as THREE.MeshStandardMaterial;
              clonedMat.color.lerp(new THREE.Color(tintHex), 0.55);
              mesh.material = clonedMat;
            }
          }
        }
      }
    });

    // Normalize RPM upright on y = 0
    cloned.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(cloned);
    const size = box.getSize(new THREE.Vector3());
    const scale = size.y > 0.01 ? targetHeight / size.y : 1;
    cloned.scale.setScalar(scale);
    cloned.updateMatrixWorld(true);
    const box2 = new THREE.Box3().setFromObject(cloned);
    cloned.position.y -= box2.min.y;

    root.add(cloned);
    root.add(makeContactShadow());

    // Grab humanoid bones for smooth upright idle & walk animation
    const bones: Record<string, THREE.Object3D> = {};
    const restRot: Record<string, THREE.Euler> = {};
    const wanted = [
      'Spine', 'Spine1', 'Head',
      'LeftArm', 'RightArm', 'LeftForeArm', 'RightForeArm',
      'LeftUpLeg', 'RightUpLeg', 'LeftLeg', 'RightLeg',
    ];
    cloned.traverse((o) => {
      if (wanted.includes(o.name)) {
        bones[o.name] = o;
        restRot[o.name] = o.rotation.clone();
      }
    });

    let walkCycle = Math.random() * 6;
    let walkBlend = 0;

    const inst: RiggedCharacterInstance = {
      group: root,
      isWalking: false,
      setWalking(walking: boolean) {
        inst.isWalking = walking;
      },
      update(dt: number) {
        const targetBlend = inst.isWalking ? 1 : 0;
        walkBlend += (targetBlend - walkBlend) * Math.min(1, dt * 10);
        walkCycle += dt * (inst.isWalking ? 8.5 : 2.2);

        const s = Math.sin(walkCycle);
        const c = Math.cos(walkCycle);
        const breathe = Math.sin(walkCycle * 0.9);

        // Relax arms down naturally from A-pose toward torso
        if (bones.LeftArm && restRot.LeftArm) {
          bones.LeftArm.rotation.x = restRot.LeftArm.x + 1.15 - s * 0.45 * walkBlend;
          bones.LeftArm.rotation.z = restRot.LeftArm.z + 0.12;
        }
        if (bones.RightArm && restRot.RightArm) {
          bones.RightArm.rotation.x = restRot.RightArm.x + 1.15 + s * 0.45 * walkBlend;
          bones.RightArm.rotation.z = restRot.RightArm.z - 0.12;
        }
        if (bones.LeftForeArm && restRot.LeftForeArm) {
          bones.LeftForeArm.rotation.z = restRot.LeftForeArm.z - 0.18 - Math.max(0, -s) * 0.35 * walkBlend;
        }
        if (bones.RightForeArm && restRot.RightForeArm) {
          bones.RightForeArm.rotation.z = restRot.RightForeArm.z + 0.18 + Math.max(0, s) * 0.35 * walkBlend;
        }

        // Natural human leg stride
        if (bones.LeftUpLeg && restRot.LeftUpLeg) {
          bones.LeftUpLeg.rotation.x = restRot.LeftUpLeg.x + s * 0.55 * walkBlend;
        }
        if (bones.RightUpLeg && restRot.RightUpLeg) {
          bones.RightUpLeg.rotation.x = restRot.RightUpLeg.x - s * 0.55 * walkBlend;
        }
        if (bones.LeftLeg && restRot.LeftLeg) {
          bones.LeftLeg.rotation.x = restRot.LeftLeg.x - Math.max(0, -c) * 0.55 * walkBlend;
        }
        if (bones.RightLeg && restRot.RightLeg) {
          bones.RightLeg.rotation.x = restRot.RightLeg.x - Math.max(0, c) * 0.55 * walkBlend;
        }

        // Subtle torso breathing & head life
        if (bones.Spine && restRot.Spine) {
          bones.Spine.rotation.x = restRot.Spine.x + 0.03 * walkBlend + breathe * 0.018;
          bones.Spine.rotation.y = restRot.Spine.y + s * 0.06 * walkBlend;
        }
        if (bones.Head && restRot.Head) {
          bones.Head.rotation.y = restRot.Head.y + Math.sin(walkCycle * 0.4) * 0.07 * (1 - walkBlend);
        }

        // Subtle vertical step bounce
        cloned.position.y = Math.abs(s) * 0.045 * walkBlend;
      },
    };

    // Run 1 frame immediately so character starts with relaxed arms
    inst.update(0.016);
    return inst;
  }

  private createMichelle(tintHex?: number): RiggedCharacterInstance {
    const root = new THREE.Group();
    const cloned = SkeletonUtils.clone(this.assets!.michelleScene) as THREE.Group;

    cloned.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        mesh.frustumCulled = false;
        if (tintHex !== undefined && mesh.material) {
          const mat = Array.isArray(mesh.material) ? mesh.material[0] : mesh.material;
          if (mat && 'color' in mat) {
            const clonedMat = mat.clone() as THREE.MeshStandardMaterial;
            clonedMat.color.lerp(new THREE.Color(tintHex), 0.25);
            mesh.material = clonedMat;
          }
        }
      }
    });

    // Michelle.glb is Mixamo standard (~1.68m tall at scale 1.0)
    cloned.scale.setScalar(1.0);
    cloned.position.set(0, 0, 0);
    root.add(cloned);
    root.add(makeContactShadow());

    const mixer = new THREE.AnimationMixer(cloned);
    const idleAction = this.assets!.mixamoIdle ? mixer.clipAction(this.assets!.mixamoIdle) : null;
    const walkAction = this.assets!.mixamoWalk ? mixer.clipAction(this.assets!.mixamoWalk) : null;

    if (idleAction) {
      idleAction.play();
    }

    const inst: RiggedCharacterInstance = {
      group: root,
      isWalking: false,
      setWalking(walking: boolean) {
        if (inst.isWalking === walking) return;
        inst.isWalking = walking;
        if (walking && walkAction) {
          walkAction.reset().setEffectiveWeight(1).play();
          idleAction?.crossFadeTo(walkAction, 0.22, false);
        } else if (!walking && idleAction) {
          idleAction.reset().setEffectiveWeight(1).play();
          walkAction?.crossFadeTo(idleAction, 0.22, false);
        }
      },
      update(dt: number) {
        mixer.update(dt);
      },
    };

    mixer.update(0.016);
    return inst;
  }
}

export const realisticChars = new RealisticCharacterManager();
