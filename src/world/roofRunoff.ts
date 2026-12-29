import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import * as THREE from 'three';

/**
 * Cucuran air hujan dari tepi atap Blok A: lapisan air tipis yang mengalir di talang depan,
 * sambungan pendek dari talang ke mulut talang tegak (downspout) di kedua ujung, dan cucuran
 * keluar di bawah talang tegak.
 *
 * Semua mesh dibuat sekali saat atap dibangun dan memakai satu tekstur garis air bersama.
 * Saat hujan, hanya `offset` tekstur yang digeser (tanpa shader, tanpa alokasi per frame).
 * Grupnya anak `roofGroup`, jadi ikut naik saat Lantai 2 dibuka dan ikut tersembunyi saat
 * atap dipotong kamera.
 */
export interface RoofRunoffRefs {
  readonly group: THREE.Group;
  readonly material: THREE.MeshBasicMaterial;
}

export interface NeighborRoofRunoffRefs {
  readonly groups: THREE.Group[];
  readonly material: THREE.MeshBasicMaterial;
  lastRaining: boolean;
}

const STREAK_SIZE = 64;
/** Lapisan air di talang depan (talang membentang 13.9 m). */
const GUTTER_SHEET_WIDTH = 13.4;
const GUTTER_SHEET_DEPTH = 0.5;
/** Talang tegak yang sudah ada berada di x = ±6.08, z = -1.16, dari tanah sampai talang. */
const DOWNSPOUT_X = 6.08;
const DOWNSPOUT_Z = -1.16;
const DOWNSPOUT_RADIUS = 0.048;
/** Sambungan dari talang depan (z = -0.34) ke mulut talang tegak. */
const CONNECTOR_LENGTH = 0.86;
const CONNECTOR_Y = 3.05;
const POUR_HEIGHT = 0.3;
const POUR_Y = 0.16;

let streakTexture: THREE.CanvasTexture | null = null;

/** Garis-garis air searah aliran; dibuat sekali lalu dibagi semua cucuran (hemat memori GPU). */
function getStreakTexture(): THREE.CanvasTexture {
  if (streakTexture) return streakTexture;
  const canvas = document.createElement('canvas');
  canvas.width = STREAK_SIZE;
  canvas.height = STREAK_SIZE;
  const ctx = canvas.getContext('2d');
  if (ctx) {
    ctx.fillStyle = 'rgba(226, 240, 252, 0.5)';
    ctx.fillRect(0, 0, STREAK_SIZE, STREAK_SIZE);
    let seed = 9271;
    const rand = (): number => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    for (let i = 0; i < 26; i++) {
      const x = rand() * STREAK_SIZE;
      const w = 1 + rand() * 3;
      ctx.fillStyle = i % 3 === 0 ? 'rgba(255, 255, 255, 0.5)' : 'rgba(148, 180, 208, 0.3)';
      // Broken streaks make the vertical texture scroll visible.
      ctx.fillRect(x, 0, w, STREAK_SIZE);
      ctx.fillStyle = 'rgba(255,255,255,0.48)';
      ctx.fillRect(x, rand() * STREAK_SIZE, w, 5 + rand() * STREAK_SIZE * 0.32);
    }
  }
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(6, 1);
  tex.userData.shared = true;
  streakTexture = tex;
  return tex;
}

/**
 * Bangun cucuran air hujan di atap Blok A (dipanggil sekali dari builder atap).
 * Posisi mengikuti talang & talang tegak yang sudah ada, tanpa menggandakan geometrinya.
 */
export function buildRoofRunoffStreams(parent: THREE.Object3D): RoofRunoffRefs {
  const material = new THREE.MeshBasicMaterial({
    map: getStreakTexture(),
    color: 0xdbeafe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });

  const group = new THREE.Group();
  group.name = 'kos-roof-runoff';
  group.visible = false;

  // Air mengalir di sepanjang talang depan (tepi atap) menuju kedua ujungnya.
  const gutterSheet = new THREE.Mesh(new THREE.PlaneGeometry(GUTTER_SHEET_WIDTH, GUTTER_SHEET_DEPTH), material);
  gutterSheet.rotation.x = -Math.PI / 2;
  gutterSheet.position.set(0, 3.115, -0.26);
  group.add(gutterSheet);

  // Geometri bersama untuk kedua sisi: sambungan pendek & cucuran keluar.
  const connectorGeo = new THREE.CylinderGeometry(DOWNSPOUT_RADIUS, DOWNSPOUT_RADIUS, CONNECTOR_LENGTH, 8, 1, true);
  const pourGeo = new THREE.CylinderGeometry(DOWNSPOUT_RADIUS, DOWNSPOUT_RADIUS * 0.8, POUR_HEIGHT, 8, 1, true);
  connectorGeo.rotateX(Math.PI / 2).translate(0, CONNECTOR_Y, (DOWNSPOUT_Z - 0.34) / 2);
  pourGeo.translate(0, POUR_Y, DOWNSPOUT_Z);
  const streamGeo = mergeGeometries([connectorGeo, pourGeo]);
  connectorGeo.dispose();
  pourGeo.dispose();
  for (const dir of [-1, 1]) {
    const stream = new THREE.Mesh(streamGeo, material);
    stream.position.x = DOWNSPOUT_X * dir;
    group.add(stream);
  }

  parent.add(group);
  return { group, material };
}

/**
 * Tampilkan cucuran hanya saat hujan, lalu geser teksturnya agar terlihat mengalir.
 * Hanya satu nilai `offset` yang ditulis; tidak ada objek atau vektor baru per frame.
 */
export function updateRoofRunoff(refs: RoofRunoffRefs | null, dt: number, raining: boolean): void {
  if (!refs) return;
  if (refs.group.visible !== raining) {
    refs.group.visible = raining;
    refs.material.opacity = raining ? 0.5 : 0;
  }
  if (!raining) return;
  const map = refs.material.map;
  if (map) map.offset.y = (map.offset.y - dt * 1.9) % 1;
}

/** Material bersama untuk cucuran air hujan tepi atap rumah tetangga seberang kos. */
export function createNeighborRoofRunoffRefs(): NeighborRoofRunoffRefs {
  const material = new THREE.MeshBasicMaterial({
    map: getStreakTexture(),
    color: 0xdbeafe,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    side: THREE.DoubleSide,
    forceSinglePass: true,
  });
  return { groups: [], material, lastRaining: false };
}

/**
 * Pasang tirai cucuran air hujan ringan di tepi kanopi depan & sudut atap rumah seberang kos.
 * Memakai satu tekstur garis air bersama sehingga mengalir serempak dengan cucuran kos utama.
 */
export function attachNeighborHouseRunoff(
  refs: NeighborRoofRunoffRefs,
  houseGroup: THREE.Group,
  width: number,
  height: number,
  depth: number
): THREE.Group {
  const group = new THREE.Group();
  group.name = 'neighbor-roof-runoff';
  group.visible = false;
  group.userData.noOcclusion = true;

  const frontZ = depth / 2;
  // Cucuran tipis di tepi kanopi depan (menghadap jalan) + 2 talang sudut depan atap.
  const eave = new THREE.PlaneGeometry(width * 0.88, 0.34).translate(0, 2.58, frontZ + 1.48);
  const parts: THREE.BufferGeometry[] = [eave];
  for (const side of [-1, 1]) {
    parts.push(new THREE.CylinderGeometry(0.036, 0.03, height * 0.82, 6, 1, true)
      .translate(side * (width * 0.5 + 0.16), height * 0.52, frontZ + 0.16));
  }
  const stream = new THREE.Mesh(mergeGeometries(parts), refs.material);
  for (const part of parts) part.dispose();
  stream.userData.noOcclusion = true;
  group.add(stream);

  houseGroup.add(group);
  refs.groups.push(group);
  return group;
}

/**
 * Tampilkan/sembunyikan cucuran air hujan rumah tetangga tanpa alokasi per frame.
 * Tekstur `streakTexture` sudah digeser bersama oleh `updateRoofRunoff`; bila dipanggil
 * mandiri (mis. unit test), `scrollOffset` tetap menggeser `map.offset.y`.
 */
export function updateNeighborRoofRunoff(
  refs: NeighborRoofRunoffRefs | null,
  dt: number,
  raining: boolean,
  scrollTexture = false
): void {
  if (!refs) return;
  if (refs.lastRaining !== raining) {
    refs.lastRaining = raining;
    refs.material.opacity = raining ? 0.45 : 0;
    const groups = refs.groups;
    for (let i = 0; i < groups.length; i++) {
      groups[i].visible = raining;
    }
  }
  if (!raining || !scrollTexture) return;
  const map = refs.material.map;
  if (map) map.offset.y = (map.offset.y - dt * 1.9) % 1;
}
