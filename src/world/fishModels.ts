// Pembangun mesh ikan realistis: badan loft halus, sirip kipas/pita berjari-jari,
// mata berlapis, kumis lele, & benang sirip gurame. Material/tekstur di-cache dan
// dipakai bersama semua ikan; geometri per ikan dibuang lewat disposeObject3D.

import * as THREE from 'three';
import {
  buildFanFinGeometry,
  buildFishBodyGeometry,
  sampleFishBody,
} from './fishGeometry';
import {
  BASE_STATIONS,
  GAME_FORMS,
  KOI_FIN_COLORS,
  KOI_FORM,
  buildRibbonFinOnBody,
  buildStations,
  makePectoralOutline,
  makeTailOutline,
  type FishForm,
  type GameFishKind,
  type KoiPattern,
} from './fishForms';
import {
  disposeFishTextures,
  getFishFinTexture,
  getFishSkinTexture,
  type FishSkinKind,
} from './fishSkins';

export type { GameFishKind, KoiPattern } from './fishForms';

export interface FishModelRefs {
  readonly group: THREE.Group;
  readonly tailPivot: THREE.Group;
  readonly pectorals: readonly THREE.Group[];
  readonly mouthX: number;
}

export interface KoiFishModelRefs {
  readonly group: THREE.Group;
  readonly tailPivot: THREE.Group;
}

/** Sudut sirip dada menunduk saat diam; animasi menambah kibasan di sekitar nilai ini. */
export const PECTORAL_DROOP_RAD = 0.3;
export const PECTORAL_FLUTTER_RAD = 0.06;

const KOI_GLOBAL_SCALE = 0.46;

const bodyMatCache = new Map<FishSkinKind, THREE.MeshStandardMaterial>();
const finMatCache = new Map<number, THREE.MeshStandardMaterial>();
let irisMat: THREE.MeshStandardMaterial | null = null;
let pupilMat: THREE.MeshStandardMaterial | null = null;
let glintMat: THREE.MeshBasicMaterial | null = null;
let barbelMat: THREE.MeshStandardMaterial | null = null;

const sharedUnitSphere = new THREE.SphereGeometry(1, 8, 6);
sharedUnitSphere.userData.shared = true;
const sharedBarbelGeo = new THREE.ConeGeometry(1, 1, 5);
sharedBarbelGeo.translate(0, 0.5, 0);
sharedBarbelGeo.userData.shared = true;

function getBodyMaterial(skin: FishSkinKind): THREE.MeshStandardMaterial {
  const cached = bodyMatCache.get(skin);
  if (cached) return cached;
  const isOgon = skin === 'koi_ogon';
  const mat = new THREE.MeshStandardMaterial({
    map: getFishSkinTexture(skin),
    color: 0xffffff,
    roughness: isOgon ? 0.24 : 0.3,
    metalness: isOgon ? 0.55 : 0.14,
  });
  mat.userData.shared = true;
  bodyMatCache.set(skin, mat);
  return mat;
}

function getFinMaterial(color: number): THREE.MeshStandardMaterial {
  const cached = finMatCache.get(color);
  if (cached) return cached;
  const mat = new THREE.MeshStandardMaterial({
    map: getFishFinTexture(),
    color,
    roughness: 0.42,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94,
    depthWrite: false,
    side: THREE.DoubleSide,
  });
  mat.userData.shared = true;
  finMatCache.set(color, mat);
  return mat;
}

function getIrisMaterial(): THREE.MeshStandardMaterial {
  if (!irisMat) {
    irisMat = new THREE.MeshStandardMaterial({ color: 0xb7a46e, roughness: 0.24, metalness: 0.35 });
    irisMat.userData.shared = true;
  }
  return irisMat;
}

function getPupilMaterial(): THREE.MeshStandardMaterial {
  if (!pupilMat) {
    pupilMat = new THREE.MeshStandardMaterial({ color: 0x090b0f, roughness: 0.1, metalness: 0.05 });
    pupilMat.userData.shared = true;
  }
  return pupilMat;
}

function getGlintMaterial(): THREE.MeshBasicMaterial {
  if (!glintMat) {
    glintMat = new THREE.MeshBasicMaterial({ color: 0xffffff });
    glintMat.userData.shared = true;
  }
  return glintMat;
}

function getBarbelMaterial(): THREE.MeshStandardMaterial {
  if (!barbelMat) {
    barbelMat = new THREE.MeshStandardMaterial({ color: 0x3c3124, roughness: 0.55 });
    barbelMat.userData.shared = true;
  }
  return barbelMat;
}

function assembleFish(
  skin: FishSkinKind,
  form: FishForm,
  scale: number,
  detail: 'caught' | 'koi'
): FishModelRefs {
  const group = new THREE.Group();
  const stations = buildStations(form);
  const xAt = (t: number): number => form.frontX - (1 - t) * form.length;
  const body = new THREE.Mesh(
    buildFishBodyGeometry(
      form.frontX,
      form.length,
      form.maxHeight,
      form.maxWidth,
      stations,
      form.radialSegments
    ),
    getBodyMaterial(skin)
  );
  body.castShadow = detail === 'caught';
  group.add(body);

  const finMat = getFinMaterial(form.finColor);

  // Sirip ekor pada pivot tersendiri agar bisa dikibaskan saat berenang/melompat
  const tailPivot = new THREE.Group();
  tailPivot.position.set(xAt(0) + 0.006, 0, 0);
  const tailMesh = new THREE.Mesh(buildFanFinGeometry(makeTailOutline(form)), finMat);
  tailPivot.add(tailMesh);
  group.add(tailPivot);

  // Sirip punggung & sirip anal
  const dorsalGeo = buildRibbonFinOnBody(form, stations, form.dorsal, true);
  if (dorsalGeo) group.add(new THREE.Mesh(dorsalGeo, finMat));
  const analGeo = buildRibbonFinOnBody(form, stations, form.anal, false);
  if (analGeo) group.add(new THREE.Mesh(analGeo, finMat));

  // Sirip dada berpasangan
  const pectorals: THREE.Group[] = [];
  const tPec = 0.63;
  const sPec = sampleFishBody(stations, tPec);
  const pecLen = form.maxHeight * form.pectoralLen;
  const pecGeo = buildFanFinGeometry(makePectoralOutline(pecLen, pecLen * form.pectoralSpread));
  for (const side of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(
      xAt(tPec),
      ((sPec.top - sPec.bottom) * form.maxHeight) * 0.5 - form.maxHeight * 0.12,
      side * sPec.width * form.maxWidth * 0.88
    );
    pivot.rotation.set(0, side * 0.95, PECTORAL_DROOP_RAD);
    pivot.add(new THREE.Mesh(pecGeo, finMat));
    group.add(pivot);
    pectorals.push(pivot);
  }

  // Sirip perut kecil & benang sirip khas gurame (ikan tangkapan saja)
  if (detail === 'caught') {
    const tPel = 0.36;
    const sPel = sampleFishBody(stations, tPel);
    const pelY = -sPel.bottom * form.maxHeight + form.maxHeight * 0.02;
    if (form.threadPelvic) {
      const len = form.maxHeight * 2.4;
      for (const side of [-1, 1] as const) {
        const holder = new THREE.Group();
        holder.position.set(xAt(tPel), pelY, side * sPel.width * form.maxWidth * 0.35);
        holder.rotation.y = -side * 0.22;
        const filament = new THREE.Mesh(sharedBarbelGeo, finMat);
        filament.scale.set(0.0032, len, 0.0032);
        filament.rotation.z = 2.35;
        holder.add(filament);
        group.add(holder);
      }
    } else {
      const pelLen = form.maxHeight * 0.52;
      const pelGeo = buildFanFinGeometry(makePectoralOutline(pelLen, pelLen * 0.72));
      for (const side of [-1, 1] as const) {
        const pivot = new THREE.Group();
        pivot.position.set(xAt(tPel), pelY, side * sPel.width * form.maxWidth * 0.25);
        pivot.rotation.set(0, side * 0.35, 0.95);
        pivot.add(new THREE.Mesh(pelGeo, finMat));
        group.add(pivot);
      }
    }
  }

  // Kumis lele: dua panjang di sudut mulut + dua pendek mengarah ke bawah
  if (form.barbels && detail === 'caught') {
    const sSnout = sampleFishBody(stations, 0.96);
    const mouthX = xAt(0.965);
    const mouthY = ((sSnout.top - sSnout.bottom) * form.maxHeight) * 0.5 - form.maxHeight * 0.02;
    const zCorner = sSnout.width * form.maxWidth * 0.7;
    const dark = getBarbelMaterial();
    const longLen = form.maxHeight * 1.95;
    const thick = 0.0034 * (form.maxHeight / 0.064);
    for (const side of [-1, 1] as const) {
      const longHolder = new THREE.Group();
      longHolder.position.set(mouthX, mouthY, side * zCorner);
      longHolder.rotation.y = -side * 0.55;
      const longWhisker = new THREE.Mesh(sharedBarbelGeo, dark);
      longWhisker.scale.set(thick, longLen, thick);
      longWhisker.rotation.z = -1.92;
      longHolder.add(longWhisker);
      group.add(longHolder);

      const shortHolder = new THREE.Group();
      shortHolder.position.set(mouthX + 0.004, mouthY - form.maxHeight * 0.06, side * zCorner * 0.55);
      const shortWhisker = new THREE.Mesh(sharedBarbelGeo, dark);
      shortWhisker.scale.set(0.0028, form.maxHeight * 0.85, 0.0028);
      shortWhisker.rotation.z = -2.45;
      shortHolder.add(shortWhisker);
      group.add(shortHolder);
    }
  }

  // Mata: ikan tangkapan memakai bola mata berlapis; koi cukup mata gelap kecil
  const tEye = detail === 'koi' ? 0.84 : 0.86;
  const sEye = sampleFishBody(stations, tEye);
  const eyeR = Math.max(detail === 'caught' ? 0.014 : 0.01, form.maxHeight * (detail === 'caught' ? 0.18 : 0.15));
  const eyeX = xAt(tEye);
  const eyeY =
    ((sEye.top - sEye.bottom) * form.maxHeight) * 0.5 +
    (sEye.top + sEye.bottom) * form.maxHeight * 0.16;
  const eyeZ = sEye.width * form.maxWidth * 0.88;
  for (const side of [-1, 1] as const) {
    if (detail === 'koi') {
      const eye = new THREE.Mesh(sharedUnitSphere, getPupilMaterial());
      eye.scale.setScalar(eyeR * 0.9);
      eye.position.set(eyeX, eyeY, side * (eyeZ + eyeR * 0.15));
      group.add(eye);
      continue;
    }
    const sclera = new THREE.Mesh(sharedUnitSphere, getIrisMaterial());
    sclera.scale.setScalar(eyeR);
    sclera.position.set(eyeX, eyeY, side * eyeZ);
    group.add(sclera);
    const pupil = new THREE.Mesh(sharedUnitSphere, getPupilMaterial());
    pupil.scale.setScalar(eyeR * 0.62);
    pupil.position.set(eyeX + eyeR * 0.12, eyeY, side * (eyeZ + eyeR * 0.45));
    group.add(pupil);
    const glint = new THREE.Mesh(sharedUnitSphere, getGlintMaterial());
    glint.scale.setScalar(eyeR * 0.2);
    glint.position.set(eyeX + eyeR * 0.38, eyeY + eyeR * 0.32, side * (eyeZ + eyeR * 0.78));
    group.add(glint);
  }

  group.scale.setScalar(scale);
  return { group, tailPivot, pectorals, mouthX: form.frontX * scale };
}

export function resolveGameFishKind(catchId?: string): GameFishKind {
  switch (catchId) {
    case 'lele':
    case 'nila':
    case 'patin':
    case 'gurame':
      return catchId;
    default:
      return 'generic';
  }
}

export function createCaughtFishMesh(kind: GameFishKind): FishModelRefs {
  const form = GAME_FORMS[kind];
  return assembleFish(kind, form, form.catchScale, 'caught');
}

export function createKoiFishMesh(pattern: KoiPattern, sizeScale = 1): KoiFishModelRefs {
  const form: FishForm = { ...KOI_FORM, finColor: KOI_FIN_COLORS[pattern] };
  const inner = assembleFish(pattern, form, KOI_GLOBAL_SCALE * sizeScale, 'koi');
  // Ikan dibangun menghadap +X; koi di kolam memakai acuan +Z (sama seperti sebelumnya).
  inner.group.rotation.y = -Math.PI / 2;
  const outer = new THREE.Group();
  outer.add(inner.group);
  return { group: outer, tailPivot: inner.tailPivot };
}

/** Siluet gelap ikan bawah air (badan + ekor bercabang + sirip dada), 1 material. */
export function createFishSilhouetteMesh(
  material: THREE.Material,
  renderOrder = -1
): { group: THREE.Group; tailPivot: THREE.Group } {
  const group = new THREE.Group();
  const body = new THREE.Mesh(
    buildFishBodyGeometry(0.18, 0.32, 0.062, 0.028, BASE_STATIONS, 8),
    material
  );
  body.renderOrder = renderOrder;
  group.add(body);

  const tailPivot = new THREE.Group();
  tailPivot.position.set(-0.136, 0, 0);
  const tailOutline: [number, number][] = [
    [0.006, 0.02],
    [-0.05, 0.055],
    [-0.1, 0.075],
    [-0.12, 0.078],
    [-0.1, 0.036],
    [-0.066, 0],
    [-0.1, -0.036],
    [-0.12, -0.078],
    [-0.1, -0.075],
    [-0.05, -0.055],
    [0.006, -0.02],
  ];
  const tail = new THREE.Mesh(buildFanFinGeometry(tailOutline), material);
  tail.renderOrder = renderOrder;
  tailPivot.add(tail);
  group.add(tailPivot);

  const pecOutline: [number, number][] = [
    [0.004, 0.004],
    [-0.018, 0.02],
    [-0.052, 0.018],
    [-0.044, 0.002],
    [-0.016, -0.008],
  ];
  const pecGeo = buildFanFinGeometry(pecOutline);
  for (const side of [-1, 1] as const) {
    const pivot = new THREE.Group();
    pivot.position.set(0.035, -0.008, side * 0.018);
    pivot.rotation.y = side * 0.95;
    const pec = new THREE.Mesh(pecGeo, material);
    pec.renderOrder = renderOrder;
    pivot.add(pec);
    group.add(pivot);
  }

  return { group, tailPivot };
}

/** Lepas material & tekstur ikan bersama saat teardown dunia. */
export function disposeFishModels(): void {
  for (const mat of bodyMatCache.values()) mat.dispose();
  bodyMatCache.clear();
  for (const mat of finMatCache.values()) mat.dispose();
  finMatCache.clear();
  irisMat?.dispose();
  irisMat = null;
  pupilMat?.dispose();
  pupilMat = null;
  glintMat?.dispose();
  glintMat = null;
  barbelMat?.dispose();
  barbelMat = null;
  sharedUnitSphere.dispose();
  sharedBarbelGeo.dispose();
  disposeFishTextures();
}
