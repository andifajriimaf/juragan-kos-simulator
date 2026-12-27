import { buildGateTrim, buildSideTrim, buildTeakBench, YardPalette } from './tropicalYard.ts';
import * as THREE from 'three';
import { makeAbandonedBrickTexture, makeBrickTexture, makeWallTexture } from './stylized';
import { getPropTexture } from './propTextures';
import { tagInteractable } from './kosUtils';
import { addPropContactShadow } from './buildingContactShadows';
import { buildUpgradeLevelEmblem, type UpgradeLevelEmblemRefs } from './upgradeLevelEmblem';
import { buildYardAmbientDetails } from './yardAmbientDetails';
import { makeKosBannerTexture } from './signTextures';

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
  exteriorFenceMat: THREE.MeshStandardMaterial | null;
  gatePillarMat: THREE.MeshStandardMaterial | null;
  gatePillarCleanTex: THREE.Texture | null;
  gatePillarAbandonedTex: THREE.Texture | null;
  rightFenceMesh: THREE.Mesh | null;
  gateSignMesh: THREE.Mesh | null;
  oldGardenBench: THREE.Group | null;
  /** Pot hias di bawah tangga luar (disembunyikan setelah Lantai 2 dibangun). */
  yardUnderStairsPot: THREE.Group | null;
  gateBannerMesh: THREE.Object3D | null;
  gateBannerPlaceholder: THREE.Mesh | null;
  upgradeTierEmblem?: UpgradeLevelEmblemRefs | null;
  mat(color: number, roughness?: number, map?: THREE.Texture, mutable?: boolean): THREE.MeshStandardMaterial;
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
  makeGateSignTexture(name: string, painted?: boolean, themeId?: string | null): THREE.CanvasTexture;
}

export function buildYardPropsAndEarlyPolish(host: YardPropsBuilderHost) {
  const palette = new YardPalette();
  if (!host.exteriorFenceMat) {
    // Pagar plester bertekstur (mutable agar aman diganti warna/tekstur saat upgrade cat/tema)
    host.exteriorFenceMat = host.mat(0xf0dfd0, 0.86, makeWallTexture(), true);
  }
  const wallFenceMat = host.exteriorFenceMat;
  // Tiang gerbang pintu masuk bata: awalnya kusam/berlumut, jadi bata rapi begitu upgrade cat dibeli
  if (!host.gatePillarAbandonedTex) {
    host.gatePillarAbandonedTex = makeAbandonedBrickTexture();
  }
  if (!host.gatePillarCleanTex) {
    host.gatePillarCleanTex = makeBrickTexture();
  }
  if (!host.gatePillarMat) {
    host.gatePillarMat = host.mat(0xb8aea0, 0.94, host.gatePillarAbandonedTex, true);
  }
  const brickMat = host.gatePillarMat;
  const sideTrim = buildSideTrim(palette);
  host.addBox(0.3, 1.25, 13.8, -8.0, 0.62, -0.8, wallFenceMat);
  const leftTrim = sideTrim.clone();
  leftTrim.position.set(-8, 0.62, -0.8);
  host.scene.add(leftTrim);
  host.colliders.push({ minX: -8.3, maxX: -7.7, minZ: -8.0, maxZ: 6.2 });
  host.rightFenceMesh = host.addBox(0.3, 1.25, 13.8, 8.0, 0.62, -0.8, wallFenceMat);
  // Tutup & plinth pagar kanan ikut anak dari rightFenceMesh agar tersembunyi saat Blok B dibangun
  host.rightFenceMesh.add(sideTrim);
  host.colliders.push({ minX: 7.7, maxX: 8.3, minZ: -8.0, maxZ: 6.2, requireNoBlockB: true });
  host.addBox(6.4, 1.15, 0.3, -4.8, 0.58, 5.9, wallFenceMat);
  host.colliders.push({ minX: -8.2, maxX: -1.6, minZ: 5.65, maxZ: 6.15 });
  host.addBox(6.4, 1.15, 0.3, 4.8, 0.58, 5.9, wallFenceMat);
  host.colliders.push({ minX: 1.6, maxX: 8.2, minZ: 5.65, maxZ: 6.15 });

  const pillars = [-1.65, 1.65].map(x =>
    host.addBox(0.48, 2.14, 0.48, x, 1.07, 5.9, brickMat)
  );
  buildGateTrim(host.scene, palette);
  host.colliders.push({ minX: -1.95, maxX: -1.35, minZ: 5.60, maxZ: 6.20 });
  host.colliders.push({ minX: 1.35, maxX: 1.95, minZ: 5.60, maxZ: 6.20 });

  // Plang kosan: papan kayu tua yang mulai lapuk sebelum kos dicat (tekstur pudar),
  // lalu dipasangi papan dicat rapi begitu upgrade cat/tema dibeli (lihat syncGateSignAppearance).
  const signTex = host.makeGateSignTexture(host.currentKosName);
  const signFrameMat = host.mat(0x4a3a2c, 0.82, getPropTexture('wood'));
  const signBoard = new THREE.Mesh(
    new THREE.BoxGeometry(3.6, 0.92, 0.14),
    [
      signFrameMat,
      signFrameMat,
      signFrameMat,
      signFrameMat,
      new THREE.MeshBasicMaterial({ map: signTex }),
      new THREE.MeshBasicMaterial({ map: signTex }),
    ]
  );
  signBoard.geometry.clearGroups();
  signBoard.geometry.addGroup(0, 24, 0);
  signBoard.geometry.addGroup(24, 6, 4);
  signBoard.geometry.addGroup(30, 6, 5);
  signBoard.position.set(0, 2.68, 5.9);
  signBoard.castShadow = true;
  host.gateSignMesh = signBoard;
  host.scene.add(signBoard);
  // Emblem 5 bintang "Tingkat Kos" di atas plang gerbang; menyala bertahap sesuai upgrade.
  host.upgradeTierEmblem = buildUpgradeLevelEmblem(host.scene);

  const bench = new THREE.Group();
  bench.position.set(-4.3, 0, 4.15);
  bench.rotation.y = Math.PI;
  // Bayangan kontak lembut di bawah bangku taman supaya tidak terlihat melayang.
  addPropContactShadow(bench, 0, 0, 1.2);
  bench.add(buildTeakBench(palette));
  tagInteractable(bench, {
    id: 'garden_bench',
    kind: 'garden_bench',
    label: 'Duduk Santai di Kursi Taman',
  });
  host.oldGardenBench = bench;
  host.scene.add(bench);
  host.interactables.push(bench);
  host.colliders.push({ minX: -5.25, maxX: -3.35, minZ: 3.8, maxZ: 4.5, requireNoKolamMewah: true });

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

  // Spanduk "TERIMA KOS": kain krem-terakota senada dinding & genteng kos;
  // teksturnya diganti lagi oleh syncGateBannerAppearance saat tema kos berganti.
  const bannerTex = makeKosBannerTexture();

  const bannerMount = new THREE.Group();
  bannerMount.position.set(-3.6, 1.74, 5.92);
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
  installedMesh.name = 'gateBannerCloth';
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
  // Detail dekorasi lingkungan: kotak surat di tiang gerbang & pot hias di sudut halaman.
  buildYardAmbientDetails(host, palette);
  palette.sync(false);
  return (painted: boolean) => {
    palette.sync(painted);
    for (const pillar of pillars) pillar.material = painted ? wallFenceMat : brickMat;
  };
}
