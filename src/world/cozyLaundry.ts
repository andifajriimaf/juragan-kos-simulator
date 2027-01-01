import { waitingBench } from './laundryTierProps.ts';
import * as THREE from 'three';
import { ColoredParts } from './coloredParts.ts';
import { makeRoofTexture } from './stylized.ts';
import { buildTropicalPot, YardPalette } from './tropicalYard.ts';
import { OCCLUDER_MIN_DIM } from './occlusion.ts';

const timber = 0x854321, golden = 0xc57a39, ivory = 0xffe5b8;

function paint(parts: ColoredParts) {
  return new THREE.Mesh(parts.finish(), new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.8 }));
}

// The whole roof, sign and overhang follow the existing indoor cutaway.
export function laundryRoof(premium: boolean) {
  const roof = new THREE.Group();
  const half = premium ? 5.23 : 2.78;
  const depth = premium ? 8.25 : 4.04;
  const center = premium ? 0.05 : 0.42;
  const front = center + depth / 2;
  const base = premium ? 3.46 : 2.66;
  const rise = premium ? 1.78 : 1.08;
  const slope = Math.atan2(rise, half);
  const length = Math.hypot(half, rise);
  const trim = new ColoredParts();
  const tile = new THREE.MeshStandardMaterial({ map: makeRoofTexture(premium ? 5 : 3, premium ? 2 : 1) });
  const sheet = new THREE.PlaneGeometry(depth, length);
  for (const side of [-1, 1]) {
    const panel = new THREE.Mesh(sheet, tile);
    // The long axis of a tile sheet runs parallel to the ridge.
    panel.rotation.z = -side * slope;
    panel.rotateX(-Math.PI / 2);
    panel.rotateZ(side * Math.PI / 2);
    panel.position.set(side * half / 2, base + rise / 2, center);
    panel.castShadow = panel.receiveShadow = true;
    roof.add(panel);
    trim.box(timber, 0.145, 0.16, depth, side * half, base - 0.055, center);
    const z = center + side * depth / 2;
    const face = new THREE.BufferGeometry();
    face.setAttribute('position', new THREE.Float32BufferAttribute([
      -half,base,0, half,base,0, 0,base+rise,0,
    ], 3));
    face.setAttribute('uv', new THREE.Float32BufferAttribute([0,0,1,0,0.5,1], 2));
    face.setIndex(side > 0 ? [0,1,2] : [2,1,0]);
    face.computeVertexNormals();
    trim.add(face, ivory, 0, 0, z);
    for (const dir of [-1, 1]) {
      trim.add(new THREE.BoxGeometry(length + 0.1, 0.15, 0.16).rotateZ(-dir * slope),
        timber, dir * half / 2, base + rise / 2, z);
    }
    trim.box(0x995025, 2 * half, 0.16, 0.17, 0, base, z);
    trim.box(timber, 0.13, rise, 0.12, 0, base + rise / 2, z);
  }
  trim.box(0xb4512a, 0.21, 0.15, depth + 0.16, 0, base + rise, center);
  trim.box(timber, half * 1.88, 0.09, depth - 0.15, 0, base - 0.04, center);
  if (!premium) {
    for (let i = -5; i <= 5; i++) {
      const color = i % 2 ? 0x76bad3 : 0xffedc6;
      trim.add(new THREE.BoxGeometry(0.48, 0.055, 0.94).rotateX(0.29), color, i * 0.48, 2.49, 2.57);
      trim.add(new THREE.CircleGeometry(0.24, 8, Math.PI, Math.PI).scale(1, 0.55, 1),
        color, i * 0.48, 2.36, 3.02);
    }
  }
  roof.add(paint(trim));
  return roof;
}

export function laundryDetails(g: THREE.Group, premium: boolean) {
  const p = new ColoredParts();
  const x = premium ? 4.72 : 2.44;
  const z = premium ? 3.79 : 2.16;
  const height = premium ? 3.4 : 2.61;
  const lamp = new THREE.MeshStandardMaterial({ color: premium ? 0xffd69a : 0xf5faf9, emissive: premium ? 0xffa552 : 0xe4eff2, emissiveIntensity: 0.8 });
  const glass = new THREE.BoxGeometry(0.16, 0.24, 0.15);
  for (const dir of [-1, 1]) {
    p.box(ivory, 0.29, height, 0.25, dir * x, height / 2, z);
    p.box(0xbc5c36, 0.32, 0.45, 0.28, dir * x, 0.235, z);
    p.box(golden, 0.37, 0.12, 0.34, dir * x, height - 0.14, z);
    for (const dy of [-0.14, 0.14]) p.box(timber, 0.24, 0.05, 0.22, dir * x, 1.94 + dy, z + 0.2);
    const shade = new THREE.Mesh(glass, lamp);
    shade.position.set(dir * x, 1.94, z + 0.2);
    g.add(shade);
  }
  if (!premium) {
    waitingBench(p);
    for (let i = -2; i <= 2; i++) {
      p.box(0x68a4b9, 0.87, 0.56, 0.022, i * 0.91, 0.47, 2.141);
      p.box(0x99cfda, 0.8, 0.48, 0.022, i * 0.91, 0.47, 2.155);
    }
    p.box(timber, 4.86, 0.1, 0.07, 0, 0.15, 2.14);
  }
  g.add(paint(p));
  return lamp;
}

export function laundryPlants(g: THREE.Group, premium: boolean) {
  const palette = new YardPalette();
  const plant = buildTropicalPot(palette);
  palette.sync(true);
  const spots = premium ? [[3.25, 3.1, 1.1], [-3.55, -0.35, 1.15]] : [[2.16, 1.33, 0.88]];
  for (const [x, z, size] of spots) {
    const copy = plant.clone();
    copy.position.set(x, 0.14, z);
    copy.scale.setScalar(size);
    g.add(copy);
  }
}

// Batch only small rigid props inside their own parent. Never flatten pivots,
// wall cutaways, customer groups, displays, steam or separate interaction targets.
export function batchLaundryProps(root: THREE.Group) {
  const buckets = new Map<string, THREE.Mesh[]>();
  for (const child of root.children) {
    if (!(child instanceof THREE.Mesh) || child instanceof THREE.InstancedMesh ||
        child.children.length || !child.visible || child.userData.interactable) continue;
    const m = child.material;
    if (!(m instanceof THREE.MeshStandardMaterial) || m.transparent || m.vertexColors ||
        m.emissive.getHex() || !child.geometry.index) continue;
    if (child.geometry instanceof THREE.BoxGeometry) {
      const {width, height, depth} = child.geometry.parameters;
      if (Math.max(width, height, depth) >= OCCLUDER_MIN_DIM) continue;
    }
    const key = [m.map?.uuid, child.castShadow, child.receiveShadow].join('/');
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key)!.push(child);
  }
  for (const meshes of buckets.values()) {
    if (meshes.length < 2) continue;
    const props = new ColoredParts();
    for (const mesh of meshes) {
      mesh.updateMatrix();
      props.add(mesh.geometry.clone().applyMatrix4(mesh.matrix), (mesh.material as THREE.MeshStandardMaterial).color.getHex(), 0, 0, 0);
      mesh.removeFromParent();
    }
    const combined = paint(props);
    combined.material.map = (meshes[0].material as THREE.MeshStandardMaterial).map;
    combined.castShadow = meshes[0].castShadow;
    combined.receiveShadow = meshes[0].receiveShadow;
    root.add(combined);
  }
}

// Bake the local transform of a non-interactive assembly before batching siblings.
export function addFixedProps(parent: THREE.Group, assembly: THREE.Group) {
  assembly.updateMatrix();
  for (const part of [...assembly.children]) {
    part.applyMatrix4(assembly.matrix);
    parent.add(part);
  }
}
