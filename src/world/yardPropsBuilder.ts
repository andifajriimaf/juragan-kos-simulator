import * as THREE from 'three';
import { makeWoodTexture } from './stylized';
import { tagInteractable } from './kosUtils';

export interface YardPropCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  requireNoBlockB?: boolean;
  requireNoKolamMewah?: boolean;
}

export interface YardPropsBuilderHost {
  readonly scene: THREE.Scene;
  readonly colliders: YardPropCollider[];
  readonly interactables: THREE.Object3D[];
  readonly customPlantsGroup: THREE.Group;
  readonly questMarker: THREE.Group;
  readonly kumuhDecalGroup: THREE.Group;
  readonly currentKosName: string;
  exteriorFenceMat: THREE.Material | null;
  rightFenceMesh: THREE.Mesh | null;
  gateSignMesh: THREE.Mesh | null;
  oldGardenBench: THREE.Group | null;
  gateBannerMesh: THREE.Object3D | null;
  gateBannerPlaceholder: THREE.Mesh | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    castShadow?: boolean,
    receiveShadow?: boolean
  ): THREE.Mesh;
  makeGateSignTexture(name: string): THREE.CanvasTexture;
}

export function buildYardPropsAndEarlyPolish(host: YardPropsBuilderHost): void {
  if (!host.exteriorFenceMat) {
    host.exteriorFenceMat = host.mat(0xf0dfd0, 0.84);
  }
  const wallFenceMat = host.exteriorFenceMat;
  const brickMat = host.mat(0xb85226, 0.8);

  host.addBox(0.3, 1.25, 12.3, -8.0, 0.62, -1.55, wallFenceMat);
  host.colliders.push({ minX: -8.3, maxX: -7.7, minZ: -8.0, maxZ: 4.6 });
  host.rightFenceMesh = host.addBox(0.3, 1.25, 12.3, 8.0, 0.62, -1.55, wallFenceMat);
  host.colliders.push({ minX: 7.7, maxX: 8.3, minZ: -8.0, maxZ: 4.6, requireNoBlockB: true });
  host.addBox(6.4, 1.15, 0.3, -4.8, 0.58, 4.6, wallFenceMat);
  host.colliders.push({ minX: -8.2, maxX: -1.6, minZ: 4.35, maxZ: 4.85 });
  host.addBox(6.4, 1.15, 0.3, 4.8, 0.58, 4.6, wallFenceMat);
  host.colliders.push({ minX: 1.6, maxX: 8.2, minZ: 4.35, maxZ: 4.85 });

  host.addBox(0.48, 2.35, 0.48, -1.65, 1.18, 4.6, brickMat);
  host.addBox(0.48, 2.35, 0.48, 1.65, 1.18, 4.6, brickMat);

  // Wrought-iron gate frame: top bar between the brick pillars, scroll curls at the
  // ends, finial balls, and a wooden plank sign hanging from two short rods.
  const ironMat = new THREE.MeshStandardMaterial({ color: 0x27272a, roughness: 0.45, metalness: 0.75 });
  const goldMat = host.mat(0xf59e0b, 0.35);
  host.addBox(3.94, 0.09, 0.09, 0, 3.32, 4.6, ironMat, host.scene);
  for (const side of [-1, 1]) {
    const finial = new THREE.Mesh(new THREE.SphereGeometry(0.1, 12, 10), goldMat);
    finial.position.set(side * 1.97, 3.32, 5.9);
    finial.castShadow = true;
    host.scene.add(finial);
    const capBall = new THREE.Mesh(new THREE.SphereGeometry(0.17, 12, 10), ironMat);
    capBall.position.set(side * 1.65, 2.48, 5.9);
    capBall.castShadow = true;
    host.scene.add(capBall);
    const scroll = new THREE.Mesh(new THREE.TorusGeometry(0.17, 0.03, 8, 18, Math.PI), ironMat);
    scroll.position.set(side * 1.58, 3.3, 5.9);
    scroll.rotation.z = side > 0 ? Math.PI : 0;
    scroll.castShadow = true;
    host.scene.add(scroll);
    const rod = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 0.42, 8), ironMat);
    rod.position.set(side * 1.25, 3.12, 5.9);
    host.scene.add(rod);
  }
  const crownJewel = new THREE.Mesh(new THREE.OctahedronGeometry(0.11), goldMat);
  crownJewel.position.set(0, 3.48, 5.9);
  crownJewel.castShadow = true;
  host.scene.add(crownJewel);

  const signTex = host.makeGateSignTexture(host.currentKosName);
  const plankWoodMat = host.mat(0xffffff, 0.72, makeWoodTexture('#8a5a33', '#6e4525'));
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.2, 0.85, 0.07),
    [
      plankWoodMat,
      plankWoodMat,
      plankWoodMat,
      plankWoodMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      new THREE.MeshBasicMaterial({ map: signTex }),
    ]
  );
  signBoard.position.set(0, 2.52, 5.9);
  signBoard.castShadow = true;
  host.gateSignMesh = signBoard;
  host.scene.add(signBoard);

  const bench = new THREE.Group();
  bench.position.set(-4.3, 0, 3.25);
  bench.rotation.y = Math.PI;
  const bWood = host.mat(0xffffff, 0.62, makeWoodTexture('#9a5b2c', '#6e3d19'));
  const bIron = new THREE.MeshStandardMaterial({ color: 0x1e293b, roughness: 0.34, metalness: 0.8 });
  const bBrass = new THREE.MeshStandardMaterial({ color: 0xd97706, roughness: 0.28, metalness: 0.85 });

  for (const sz of [-0.18, -0.06, 0.06, 0.18]) {
    host.addBox(1.86, 0.045, 0.095, 0, 0.45, sz, bWood, bench);
  }
  for (let bi = 0; bi < 3; bi++) {
    const slat = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.095, 0.04), bWood);
    slat.position.set(0, 0.62 + bi * 0.125, -0.24 - bi * 0.025);
    slat.rotation.x = -0.18;
    slat.castShadow = true;
    slat.receiveShadow = true;
    bench.add(slat);
  }
  for (const lx of [-0.76, 0.76]) {
    host.addBox(0.055, 0.44, 0.055, lx, 0.22, 0.2, bIron, bench);
    host.addBox(0.055, 0.44, 0.055, lx, 0.22, -0.2, bIron, bench);
    host.addBox(0.045, 0.04, 0.44, lx, 0.16, 0, bIron, bench, false, false);
    host.addBox(0.05, 0.045, 0.48, lx, 0.42, 0, bIron, bench, false, false);
    const backBar = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.54, 0.045), bIron);
    backBar.position.set(lx, 0.7, -0.25);
    backBar.rotation.x = -0.18;
    backBar.castShadow = true;
    bench.add(backBar);
    host.addBox(0.05, 0.2, 0.045, lx, 0.53, 0.18, bIron, bench, false, false);
    host.addBox(0.06, 0.04, 0.44, lx, 0.63, -0.02, bIron, bench);
    host.addBox(0.024, 0.012, 0.024, lx, 0.476, 0.18, bBrass, bench, false, false);
    host.addBox(0.024, 0.012, 0.024, lx, 0.476, -0.18, bBrass, bench, false, false);
  }
  host.addBox(0.04, 0.035, 0.44, 0, 0.415, 0, bIron, bench, false, false);
  host.addBox(1.52, 0.035, 0.035, 0, 0.22, -0.18, bIron, bench, false, false);
  tagInteractable(bench, {
    id: 'garden_bench',
    kind: 'garden_bench',
    label: 'Duduk Santai di Kursi Taman',
  });
  host.oldGardenBench = bench;
  host.scene.add(bench);
  host.interactables.push(bench);
  host.colliders.push({ minX: -5.25, maxX: -3.35, minZ: 2.9, maxZ: 3.6, requireNoKolamMewah: true });

  host.scene.add(host.customPlantsGroup);

  // Early game polish: bobbing quest arrow, banner mount, initial kumuh decals
  const arrowMat = new THREE.MeshStandardMaterial({
    color: 0xfacc15,
    emissive: 0xea580c,
    emissiveIntensity: 0.55,
    roughness: 0.3,
  });
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), arrowMat);
  cone.rotation.x = Math.PI;
  cone.position.y = -0.1;
  const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, 0.24, 6), arrowMat);
  stem.position.y = 0.14;
  host.questMarker.add(cone, stem);
  host.questMarker.visible = false;
  host.scene.add(host.questMarker);

  const bannerCanvas = document.createElement('canvas');
  bannerCanvas.width = 512;
  bannerCanvas.height = 192;
  const bctx = bannerCanvas.getContext('2d')!;
  bctx.fillStyle = '#dc2626';
  bctx.fillRect(0, 0, 512, 192);
  bctx.strokeStyle = '#facc15';
  bctx.lineWidth = 10;
  bctx.strokeRect(8, 8, 496, 176);
  bctx.fillStyle = '#fef08a';
  bctx.font = 'bold 54px system-ui, sans-serif';
  bctx.textAlign = 'center';
  bctx.fillText('TERIMA KOS', 256, 86);
  bctx.fillStyle = '#ffffff';
  bctx.font = 'bold 26px system-ui, sans-serif';
  bctx.fillText('KAMAR BERSIH • WIFI • STRATEGIS', 256, 140);
  const bannerTex = new THREE.CanvasTexture(bannerCanvas);
  bannerTex.colorSpace = THREE.SRGBColorSpace;

  const bannerMount = new THREE.Group();
  bannerMount.position.set(-3.6, 1.74, 4.62);
  const poleMat = host.mat(0x334155, 0.45);
  const poleL = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
  poleL.position.set(-0.92, -0.36, 0);
  const poleR = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.72, 8), poleMat);
  poleR.position.set(0.92, -0.36, 0);
  const installedGroup = new THREE.Group();
  const installedMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(2.15, 0.8),
    new THREE.MeshStandardMaterial({ map: bannerTex, roughness: 0.55, side: THREE.DoubleSide })
  );
  installedGroup.add(installedMesh, poleL, poleR);
  installedGroup.visible = false;
  host.gateBannerMesh = installedGroup;
  bannerMount.add(installedGroup);

  const placeholderMesh = new THREE.Mesh(
    new THREE.BoxGeometry(1.75, 0.62, 0.06),
    new THREE.MeshStandardMaterial({
      color: 0xfde047,
      emissive: 0xd97706,
      emissiveIntensity: 0.35,
      transparent: true,
      opacity: 0.42,
    })
  );
  host.gateBannerPlaceholder = placeholderMesh;
  bannerMount.add(placeholderMesh);

  const hitBox = new THREE.Mesh(
    new THREE.BoxGeometry(2.2, 1.0, 0.55),
    new THREE.MeshBasicMaterial({ visible: false })
  );
  bannerMount.add(hitBox);
  tagInteractable(bannerMount, {
    id: 'banner_kos',
    kind: 'banner_kos',
    label: 'Pasang Spanduk "TERIMA KOS"',
  });
  host.interactables.push(hitBox);
  host.scene.add(bannerMount);

  const mossMat = new THREE.MeshStandardMaterial({
    color: 0x4d5d42,
    roughness: 0.95,
    transparent: true,
    opacity: 0.48,
  });
  const stainMat = new THREE.MeshStandardMaterial({
    color: 0x78716c,
    roughness: 0.98,
    transparent: true,
    opacity: 0.42,
  });
  for (const px of [-7.28, -2.5, 2.5, 7.28]) {
    const moss = new THREE.Mesh(new THREE.PlaneGeometry(0.42, 0.52), mossMat);
    moss.position.set(px, 0.42, -3.41);
    host.kumuhDecalGroup.add(moss);
    const stain = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), stainMat);
    stain.position.set(px, 2.55, -3.41);
    host.kumuhDecalGroup.add(stain);
  }
  host.scene.add(host.kumuhDecalGroup);
}
