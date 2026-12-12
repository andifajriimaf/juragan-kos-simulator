import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader.ts';
import { makeBadgeSprite } from './kosUtils.ts';

/** Low-poly pug mesh with a floating name badge. */
export function buildPetDogMesh(petName = 'Pug'): THREE.Group {
  const g = new THREE.Group();

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.65, 0.85),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.32, 0);
  g.add(hitBox);

  const tex = new THREE.TextureLoader().load('./models/pets/pug_albedo.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  const furMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.82,
    metalness: 0.02,
  });

  createGltfLoader().load('./models/pets/pug_dog.glb', (gltf) => {
    const pug = gltf.scene;
    pug.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = furMat;
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    g.add(pug);
  });

  const badge = makeBadgeSprite(petName.slice(0, 8).toUpperCase(), '#d97706');
  badge.position.set(0, 0.92, 0);
  badge.scale.set(0.92, 0.42, 1);
  g.add(badge);

  return g;
}

/** Cat mesh plus the leg/tail handles the animation loop needs. */
export function buildPetCatMesh(petName = 'Kucing'): {
  group: THREE.Group;
  legs: THREE.Object3D[];
  tail: THREE.Object3D | null;
} {
  const g = new THREE.Group();
  const legs: THREE.Object3D[] = [];
  const tail: THREE.Object3D | null = null;

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(0.55, 0.55, 0.78),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  hitBox.position.set(0, 0.28, 0);
  g.add(hitBox);

  const tex = new THREE.TextureLoader().load('./models/pets/cat_albedo.jpg');
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.flipY = false;
  const furMat = new THREE.MeshStandardMaterial({
    map: tex,
    roughness: 0.82,
    metalness: 0.02,
  });

  createGltfLoader().load('./models/pets/cat_oyen.glb', (gltf) => {
    const cat = gltf.scene;
    cat.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.material = furMat;
        child.castShadow = true;
        child.receiveShadow = true;
      }
    });
    g.add(cat);
  });

  const badge = makeBadgeSprite(petName.slice(0, 8).toUpperCase(), '#f97316');
  badge.position.set(0, 0.82, 0);
  badge.scale.set(0.95, 0.42, 1);
  g.add(badge);

  return { group: g, legs, tail };
}
