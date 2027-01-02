import { attachActorLod } from './characters/actorLod.ts';
import * as THREE from 'three';
import { createPetAnimation } from './petAnimation.ts';
import { makeBadgeSprite } from './kosUtils.ts';
import { createGltfLoader } from './gltfLoader.ts';
import { removeAndDispose } from './disposeObject.ts';

/**
 * Articulated low-poly pets built from sculpted organic GLBs (`public/models/pets/*.glb`)
 * with procedural motion while loading or when clips are unavailable.
 * Legs order: [frontLeft, frontRight, backLeft, backRight]; models face +Z.
 */

export interface PetParts {
  animation?: ReturnType<typeof createPetAnimation>;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
  head: THREE.Object3D | null;
  headBaseY: number;
}

const isMobileGpu = (): boolean =>
  typeof window !== 'undefined' &&
  (Boolean(window.matchMedia?.('(pointer: coarse)').matches) ||
    /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent));

// Each pet owns its skin. The shared avatar cleanup skips skinned meshes.
function disposePetSkin(model: THREE.Group): void {
  model.traverse(mesh => {
    if (!(mesh instanceof THREE.SkinnedMesh)) return;
    mesh.skeleton.dispose();
    mesh.geometry.dispose();
    for (const material of Array.isArray(mesh.material) ? mesh.material : [mesh.material]) {
      if (material instanceof THREE.MeshStandardMaterial) material.map?.dispose();
      material.dispose();
    }
  });
}

function mountPetGlb(
  root: THREE.Group,
  fallbackGroup: THREE.Group,
  url: string,
  targetScale: number,
  legsOut?: THREE.Object3D[]
): void {
  if (typeof window === 'undefined' || typeof fetch === 'undefined') return;
  const loader = createGltfLoader();
  loader
    .loadAsync(url)
    .then((gltf) => {
      // Guard: skip if pet was already removed/disposed before load finished
      if (!root.parent) return disposePetSkin(gltf.scene);
      const model = gltf.scene;
      model.scale.setScalar(targetScale);
      const cast = !isMobileGpu();
      const interactableTag = root.userData.interactable;
      const skins: THREE.SkinnedMesh[] = [];
      model.traverse((obj) => {
        if (obj instanceof THREE.SkinnedMesh) skins.push(obj);
        const mesh = obj as THREE.Mesh;
        if (mesh.isMesh) {
          mesh.castShadow = cast;
          mesh.receiveShadow = true;
          if (interactableTag) {
            mesh.userData.interactable = interactableTag;
          }
        }
      });

      const legNames = ['leg_fl', 'leg_fr', 'leg_bl', 'leg_br'];
      const glbLegs: THREE.Object3D[] = [];
      for (const name of legNames) {
        const node = model.getObjectByName(name);
        if (node) glbLegs.push(node);
      }
      const glbTail = model.getObjectByName('tail') ?? null;

      const animation = createPetAnimation(model, gltf.animations);
      const lod = attachActorLod(root, model, url, skins);
      const release = () => {
        root.removeEventListener('removed', release);
        animation?.dispose();
        lod?.restore();
        disposePetSkin(model);
      };
      root.addEventListener('removed', release);
      removeAndDispose(root, fallbackGroup);
      root.add(model);

      const parts: PetParts = {
        animation,
        legs: glbLegs,
        tail: glbTail,
        head: null,
        headBaseY: 0,
      };
      root.userData.petParts = parts;
      if (legsOut) {
        legsOut.length = 0;
        legsOut.push(...glbLegs);
      }
    })
    .catch(() => {
      // Keep procedural fallback silently if offline/unloaded
    });
}

function std(color: number, roughness = 0.85): THREE.MeshStandardMaterial {
  return new THREE.MeshStandardMaterial({ color, roughness, metalness: 0.0 });
}

function ball(mat: THREE.Material, sx: number, sy: number, sz: number): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.SphereGeometry(0.5, 18, 14), mat);
  m.scale.set(sx, sy, sz);
  m.castShadow = true;
  m.receiveShadow = true;
  return m;
}

function makeLeg(
  hipX: number,
  hipY: number,
  hipZ: number,
  upperR: number,
  len: number,
  mat: THREE.Material,
  pawMat: THREE.Material
): THREE.Group {
  const leg = new THREE.Group();
  leg.position.set(hipX, hipY, hipZ);
  const limb = new THREE.Mesh(new THREE.CylinderGeometry(upperR, upperR * 0.78, len, 10), mat);
  limb.position.y = -len / 2;
  limb.castShadow = true;
  leg.add(limb);
  const paw = ball(pawMat, upperR * 2.5, upperR * 1.5, upperR * 3.1);
  paw.position.set(0, -len + upperR * 0.5, upperR * 0.9);
  leg.add(paw);
  return leg;
}

function petBadge(name: string, color: string, y: number): THREE.Sprite {
  const badge = makeBadgeSprite(name.slice(0, 8).toUpperCase(), color);
  badge.name = 'pet-name';
  badge.position.set(0, y, 0);
  badge.material.sizeAttenuation = false;
  badge.material.depthWrite = false;
  badge.scale.set(name.length > 3 ? 0.078 : 0.045, 0.04, 1);
  return badge;
}

/** Keep the animated rig and its location when a guest receives a new name. */
export function updatePetName(group: THREE.Group, name: string): void {
  if (group.userData.petName === name) return;
  const old = group.getObjectByName('pet-name');
  if (!(old instanceof THREE.Sprite)) return;
  const badge = petBadge(name, '#f97316', old.position.y);
  badge.userData.interactable = group.userData.interactable;
  group.remove(old);
  old.material.dispose(); // Sprite geometry and badge textures are shared.
  group.add(badge);
  group.userData.petName = name;
}

function finishPet(
  g: THREE.Group,
  petName: string,
  badgeColor: string,
  badgeY: number,
  parts: PetParts
): THREE.Group {
  const badge = petBadge(petName, badgeColor, badgeY);
  g.userData.petName = petName;
  g.add(badge);
  g.userData.petParts = parts;
  return g;
}

/** Low-poly pug mesh with articulated legs and a wagging curled tail. */
export function buildPetDogMesh(petName = 'Pug'): THREE.Group {
  const g = new THREE.Group();
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.65, 0.85),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.32, 0);
  g.add(hitBox);

  const fallback = new THREE.Group();
  g.add(fallback);

  const cream = std(0xe9dcc3, 0.9);
  const dark = std(0x4a3826, 0.9);
  const pink = std(0xe8a0a0, 0.8);
  const eyeMat = std(0x1c1917, 0.35);

  // Stocky body (faces +Z)
  const body = ball(cream, 0.34, 0.3, 0.46);
  body.position.set(0, 0.26, -0.02);
  fallback.add(body);
  const chest = ball(cream, 0.3, 0.28, 0.26);
  chest.position.set(0, 0.25, 0.14);
  fallback.add(chest);

  // Head group: big pug head, dark mask muzzle, floppy dark ears
  const head = new THREE.Group();
  head.position.set(0, 0.42, 0.26);
  const skull = ball(cream, 0.27, 0.25, 0.25);
  head.add(skull);
  const muzzle = ball(dark, 0.16, 0.12, 0.13);
  muzzle.position.set(0, -0.045, 0.11);
  head.add(muzzle);
  const nose = ball(std(0x1c1917, 0.5), 0.055, 0.04, 0.045);
  nose.position.set(0, -0.02, 0.2);
  head.add(nose);
  const tongue = ball(pink, 0.07, 0.025, 0.09);
  tongue.position.set(0, -0.1, 0.16);
  head.add(tongue);
  for (const side of [-1, 1]) {
    const eye = ball(eyeMat, 0.045, 0.05, 0.03);
    eye.position.set(side * 0.075, 0.035, 0.115);
    head.add(eye);
    const ear = ball(dark, 0.05, 0.13, 0.09);
    ear.position.set(side * 0.135, 0.02, -0.01);
    ear.rotation.z = side * 0.25;
    head.add(ear);
  }
  fallback.add(head);

  // Short articulated legs with dark paws
  const legs: THREE.Object3D[] = [
    makeLeg(-0.1, 0.2, 0.16, 0.035, 0.2, cream, dark),
    makeLeg(0.1, 0.2, 0.16, 0.035, 0.2, cream, dark),
    makeLeg(-0.105, 0.2, -0.2, 0.038, 0.2, cream, dark),
    makeLeg(0.105, 0.2, -0.2, 0.038, 0.2, cream, dark),
  ];
  for (let i = 0; i < legs.length; i++) fallback.add(legs[i]);

  // Curled tail (torus arc) on a wagging pivot
  const tail = new THREE.Group();
  tail.position.set(0, 0.36, -0.24);
  const curl = new THREE.Mesh(
    new THREE.TorusGeometry(0.055, 0.02, 8, 14, Math.PI * 1.35),
    cream
  );
  curl.position.y = 0.045;
  curl.rotation.x = 0.5;
  curl.castShadow = true;
  tail.add(curl);
  fallback.add(tail);

  const collar = new THREE.Mesh(
    new THREE.TorusGeometry(0.115, 0.018, 8, 20),
    std(0xdc2626, 0.6)
  );
  collar.position.set(0, 0.335, 0.2);
  collar.rotation.x = Math.PI / 2 - 0.35;
  fallback.add(collar);

  finishPet(g, petName, '#d97706', 0.72, {
    legs,
    tail,
    head,
    headBaseY: head.position.y,
  });
  mountPetGlb(g, fallback, './models/pets/pug_dog.glb?v=cozy10', 1.05);
  return g;
}

/** Articulated orange tabby cat: swinging legs, curved tail, alert ears. */
export function buildPetCatMesh(petName = 'Kucing'): {
  group: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
} {
  const g = new THREE.Group();
  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.78),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.28, 0);
  g.add(hitBox);

  const fallback = new THREE.Group();
  g.add(fallback);

  const orange = std(0xe8913a, 0.9);
  const cream = std(0xf7ead7, 0.9);
  const darkStripe = std(0xc46a24, 0.9);
  const pink = std(0xf2a7b8, 0.8);
  const eyeMat = std(0x14532d, 0.35);

  // Slim body with cream belly/chest patch
  const body = ball(orange, 0.24, 0.22, 0.4);
  body.position.set(0, 0.22, -0.02);
  fallback.add(body);
  const belly = ball(cream, 0.17, 0.16, 0.3);
  belly.position.set(0, 0.18, 0.05);
  fallback.add(belly);
  for (let i = 0; i < 3; i++) {
    const stripe = ball(darkStripe, 0.255, 0.06, 0.045);
    stripe.position.set(0, 0.3 - i * 0.012, -0.14 + i * 0.11);
    stripe.rotation.x = 0.35;
    fallback.add(stripe);
  }

  // Head group: round head, cream muzzle, triangle ears with pink inner
  const head = new THREE.Group();
  head.position.set(0, 0.36, 0.22);
  const skull = ball(orange, 0.2, 0.18, 0.18);
  head.add(skull);
  const muzzle = ball(cream, 0.13, 0.09, 0.09);
  muzzle.position.set(0, -0.04, 0.07);
  head.add(muzzle);
  const nose = ball(pink, 0.035, 0.028, 0.03);
  nose.position.set(0, -0.025, 0.135);
  head.add(nose);
  for (const side of [-1, 1]) {
    const eye = ball(eyeMat, 0.035, 0.045, 0.025);
    eye.position.set(side * 0.062, 0.02, 0.085);
    head.add(eye);
    const ear = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.09, 4), orange);
    ear.position.set(side * 0.07, 0.11, -0.01);
    ear.rotation.y = Math.PI / 4;
    ear.rotation.z = side * -0.18;
    ear.castShadow = true;
    head.add(ear);
    const inner = new THREE.Mesh(new THREE.ConeGeometry(0.024, 0.05, 4), pink);
    inner.position.set(side * 0.068, 0.105, 0.018);
    inner.rotation.y = Math.PI / 4;
    inner.rotation.z = side * -0.18;
    head.add(inner);
  }
  fallback.add(head);

  // Slender articulated legs with cream paws
  const legs: THREE.Object3D[] = [
    makeLeg(-0.075, 0.17, 0.13, 0.024, 0.17, orange, cream),
    makeLeg(0.075, 0.17, 0.13, 0.024, 0.17, orange, cream),
    makeLeg(-0.08, 0.17, -0.16, 0.027, 0.17, orange, cream),
    makeLeg(0.08, 0.17, -0.16, 0.027, 0.17, orange, cream),
  ];
  for (let i = 0; i < legs.length; i++) fallback.add(legs[i]);

  // Curved upright tail: three chained segments on one wagging pivot
  const tail = new THREE.Group();
  tail.position.set(0, 0.3, -0.22);
  let parent: THREE.Object3D = tail;
  for (let i = 0; i < 3; i++) {
    const seg = new THREE.Group();
    seg.position.set(0, i === 0 ? 0 : 0.09, i === 0 ? 0 : -0.028);
    seg.rotation.x = -0.38 - i * 0.22;
    const mesh = new THREE.Mesh(
      new THREE.CylinderGeometry(0.021 - i * 0.003, 0.024 - i * 0.003, 0.1, 8),
      i === 2 ? cream : orange
    );
    mesh.position.y = 0.045;
    mesh.castShadow = true;
    seg.add(mesh);
    parent.add(seg);
    parent = seg;
  }
  fallback.add(tail);

  finishPet(g, petName, '#f97316', 0.65, {
    legs,
    tail,
    head,
    headBaseY: head.position.y,
  });
  mountPetGlb(g, fallback, './models/pets/cat_oyen.glb?v=cozy10', 0.96, legs);

  return { group: g, legs, tail };
}
