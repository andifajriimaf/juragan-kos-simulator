import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import type { AnimatedFbxCharacter, CharacterGesture } from './QuaterniusCharacterLoader';

const gltfLoader = new GLTFLoader();
let cachedIbuKosGlbPromise: Promise<THREE.Group> | null = null;

function loadIbuKosGlb(): Promise<THREE.Group> {
  if (!cachedIbuKosGlbPromise) {
    cachedIbuKosGlbPromise = new Promise((resolve, reject) => {
      gltfLoader.load(
        './models/ibu_kos_daster.glb',
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => reject(err)
      );
    });
  }
  return cachedIbuKosGlbPromise;
}

/**
 * Loads the user's real 3D Ibu Kos (.glb) model (`public/models/ibu_kos_daster.glb`)
 * with proper Z-up -> Y-up orientation, +Z forward facing, exact human height scaling,
 * grounded feet at y=0, smooth walk/idle/sit/gesture animation, & rain umbrella support.
 */
export function createIbuKosCharacter(_bodyBuild = 68, heightRatio = 0.96): AnimatedFbxCharacter {
  const root = new THREE.Group();
  const body = new THREE.Group();
  root.add(body);

  // Soft ground contact shadow
  const shadow = new THREE.Mesh(
    new THREE.CircleGeometry(0.36, 20),
    new THREE.MeshBasicMaterial({
      color: 0x0f172a,
      transparent: true,
      opacity: 0.24,
      depthWrite: false,
    })
  );
  shadow.rotation.x = -Math.PI / 2;
  shadow.position.y = 0.014;
  root.add(shadow);

  const modelHolder = new THREE.Group();
  body.add(modelHolder);

  const targetHeight = 1.66 * Math.max(0.88, Math.min(1.12, heightRatio));

  loadIbuKosGlb()
    .then((scene) => {
      const clone = scene.clone(true);
      // GLB is authored Z-up with front facing -Y: rotating -90 deg around X makes it Y-up facing +Z!
      clone.rotation.x = -Math.PI / 2;
      clone.traverse((obj) => {
        if ((obj as THREE.Mesh).isMesh) {
          const mesh = obj as THREE.Mesh;
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
          for (const m of mats) {
            if (m && 'side' in m) {
              (m as THREE.Material).side = THREE.DoubleSide;
            }
          }
        }
      });

      const wrapper = new THREE.Group();
      wrapper.add(clone);
      wrapper.updateMatrixWorld(true);

      const box = new THREE.Box3().setFromObject(wrapper);
      const size = new THREE.Vector3();
      const center = new THREE.Vector3();
      box.getSize(size);
      box.getCenter(center);

      if (size.y > 0.01) {
        const s = targetHeight / size.y;
        clone.scale.setScalar(s);
        wrapper.updateMatrixWorld(true);
        const scaledBox = new THREE.Box3().setFromObject(wrapper);
        const scaledCenter = new THREE.Vector3();
        scaledBox.getCenter(scaledCenter);
        clone.position.set(-scaledCenter.x, -scaledBox.min.y, -scaledCenter.z);
      }

      modelHolder.add(wrapper);
    })
    .catch((err) => {
      console.error('Gagal memuat model 3D /models/ibu_kos_daster.glb:', err);
    });

  // ===== RAIN UMBRELLA ATTACHMENT =====
  let umbrellaVisible = false;
  let umbrellaGroup: THREE.Group | null = null;
  let umbrellaCanopyMat: THREE.MeshStandardMaterial | null = null;

  const ensureUmbrella = () => {
    if (umbrellaGroup) return umbrellaGroup;
    const ug = new THREE.Group();
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x334155, roughness: 0.4, metalness: 0.5 });
    umbrellaCanopyMat = new THREE.MeshStandardMaterial({
      color: 0xdb2777,
      roughness: 0.45,
      side: THREE.DoubleSide,
    });
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 1.05, 8), poleMat);
    pole.position.y = 0.52;
    ug.add(pole);

    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(0.68, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.44),
      umbrellaCanopyMat
    );
    canopy.position.y = 0.88;
    canopy.castShadow = true;
    ug.add(canopy);

    ug.position.set(0.32, 1.02, 0.14);
    ug.rotation.set(0.08, 0, -0.06);
    ug.visible = false;
    body.add(ug);
    umbrellaGroup = ug;
    return ug;
  };

  // ===== ANIMATION STATE MACHINE =====
  let walking = false;
  let sitting = false;
  let cycle = 0;
  let idleTime = 0;
  let activeGesture: CharacterGesture | null = null;
  let gestureTimer = 0;
  let gestureDuration = 0.8;

  return {
    group: root,
    get isWalking() {
      return walking;
    },
    get isSitting() {
      return sitting;
    },
    setWalking(w: boolean) {
      walking = w;
    },
    setSitting(s: boolean) {
      sitting = s;
    },
    setCarrying(_c: boolean) {
      // Static mesh GLB — gentle carry handled by props attached to group
    },
    setBuildAndHeight(_build: number, _height: number) {
      // Preserve authentic GLB proportions
    },
    setUmbrella(visible: boolean, colorHex?: number) {
      umbrellaVisible = visible;
      if (visible) {
        const ug = ensureUmbrella();
        ug.visible = true;
        if (colorHex !== undefined && umbrellaCanopyMat) {
          umbrellaCanopyMat.color.setHex(colorHex);
        }
      } else if (umbrellaGroup) {
        umbrellaGroup.visible = false;
      }
    },
    playGesture(gesture: CharacterGesture, duration = 0.9) {
      activeGesture = gesture;
      gestureTimer = 0;
      gestureDuration = duration;
    },
    update(dt: number) {
      idleTime += dt;
      if (activeGesture) {
        gestureTimer += dt;
        if (gestureTimer >= gestureDuration) {
          activeGesture = null;
        }
      }

      if (sitting) {
        body.position.y += (-0.28 - body.position.y) * Math.min(1, dt * 10);
        body.rotation.x += (-0.08 - body.rotation.x) * Math.min(1, dt * 10);
        body.rotation.z += (0 - body.rotation.z) * Math.min(1, dt * 10);
        body.scale.set(1, 1 + Math.sin(idleTime * 2.1) * 0.008, 1);
      } else if (walking) {
        cycle += dt * 9.5;
        const bob = Math.abs(Math.sin(cycle)) * 0.055;
        const sway = Math.sin(cycle) * 0.055;
        body.position.y += (bob - body.position.y) * Math.min(1, dt * 16);
        body.rotation.z += (sway - body.rotation.z) * Math.min(1, dt * 14);
        body.rotation.x += (0.045 - body.rotation.x) * Math.min(1, dt * 10);
        body.scale.set(1, 1, 1);
      } else {
        const breath = Math.sin(idleTime * 2.3) * 0.01;
        body.position.y += (0 - body.position.y) * Math.min(1, dt * 10);
        body.rotation.z += (0 - body.rotation.z) * Math.min(1, dt * 10);
        body.rotation.x += (0 - body.rotation.x) * Math.min(1, dt * 10);
        body.scale.set(1 - breath * 0.35, 1 + breath, 1 - breath * 0.35);
      }

      if (activeGesture === 'celebrate' || activeGesture === 'wave') {
        const p = gestureTimer / Math.max(0.01, gestureDuration);
        body.position.y += Math.abs(Math.sin(p * Math.PI * 3)) * 0.14;
        body.rotation.z = Math.sin(p * Math.PI * 4) * 0.08;
      } else if (activeGesture === 'nod') {
        const p = gestureTimer / Math.max(0.01, gestureDuration);
        body.rotation.x = Math.sin(p * Math.PI * 2) * 0.12;
      } else if (activeGesture === 'shake') {
        const p = gestureTimer / Math.max(0.01, gestureDuration);
        body.rotation.z = Math.sin(p * Math.PI * 4) * 0.1;
      }

      if (umbrellaGroup) {
        umbrellaGroup.visible = umbrellaVisible;
      }
    },
  };
}
