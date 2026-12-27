import { ColoredParts } from './coloredParts.ts';
import { addPropShadowBatch } from './buildingContactShadows.ts';
import { ROAD_CENTER_Z, NEAR_WALK_Z, FAR_WALK_Z, southZ } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import type { NightLampHalos } from './nightLampHalos.ts';
import { makeGroundGlowTexture } from './stylized.ts';

/**
 * Tiang lampu jalan di sepanjang jalan depan kos: tiap tiang (kos & seberang)
 * punya lengan + bola lampu yang menyala bersama lampu teras saat senja/malam/hujan.
 * Titik cahaya jalan diletakkan di tengah aspal + piringan pendar tanah di bawah
 * tiap lampu supaya jalan depan kos ikut terang, bukan cuma trotoar/taman.
 * Geometri & material dibuat sekali lalu dibagikan; tidak ada alokasi per frame.
 */
export interface StreetLampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor: 1;
}

export interface StreetLampHost {
  readonly scene: THREE.Scene;
  /** Daftar collider dunia (AABB); tiang menambahkan kotak kecil di kakinya. */
  readonly colliders: StreetLampCollider[] | { push(box: StreetLampCollider): void };
  /** Material berwarna per simpul untuk tiang dan tudung. */
  readonly poleMat: THREE.MeshStandardMaterial;
  /** Material globe dipakai bersama semua lampu & didorong ke daftar lampu redup/gelap. */
  readonly bulbMat: THREE.MeshStandardMaterial;
  readonly halos?: NightLampHalos | null;
  /** Titik cahaya lampu jalan (intensitas diatur weatherSky). */
  readonly lights: THREE.PointLight[];
  /** Array keluaran material piringan pendar tanah; weatherSky mengatur opasitasnya. */
  readonly glowMats?: THREE.MeshBasicMaterial[];
  readonly isMobileGpu: boolean;
}

export interface StreetLampRefs {
  readonly group: THREE.Group;
  readonly lights: readonly THREE.PointLight[];
}

const POLE_HEIGHT = 4.78;
const POLE_CENTER_Y = POLE_HEIGHT / 2;
const ARM_Y = 4.72;
/** Tinggi & jangkauan bola lampu dari tiang, dipakai juga oleh tes posisi. */
export const STREET_LAMP_GLOBE_Y = 4.38;
export const STREET_LAMP_ARM_REACH = 1.15 + 0.26;
const GLOBE_RADIUS = 0.22;
const POLE_COLLIDER_HALF = 0.19;

/**
 * Tiang sisi kos (z = 6.22): termasuk tiang PLN yang sudah ada, semua diberi lampu.
 * Tiang paling ujung (-31.5 & 34) menerangi mulut gapura/batas jalan supaya ujung jalan
 * tidak gelap pekat saat malam.
 */
const KOS_SIDE_POLE_XS: readonly number[] = [-31.5, -20.5, -7.2, 8.2, 22.0, 34.0];
/** Tiang baru di seberang jalan — lengan mengarah ke jalan, termasuk ujung. */
const ACROSS_POLE_XS: readonly number[] = [-31.5, -13.5, 1.5, 15.5, 34.0];
const KOS_SIDE_POLE_Z = 6.22;
const ACROSS_POLE_Z = southZ(16.6);

/** Posisi tiang sisi kos, dipakai pemanggil untuk bayangan kontak di kaki tiang. */
export const KOS_SIDE_LAMP_XS: readonly number[] = KOS_SIDE_POLE_XS;
export const KOS_SIDE_LAMP_Z = KOS_SIDE_POLE_Z;
/** Posisi tiang di seberang jalan. */
export const ACROSS_LAMP_XS: readonly number[] = ACROSS_POLE_XS;
export const ACROSS_LAMP_Z = ACROSS_POLE_Z;

/** Tengah aspal depan kos. */
export const STREET_LAMP_LIGHT_Z = ROAD_CENTER_Z;
const STREET_LAMP_LIGHT_Y = 4.5;
const STREET_LAMP_LIGHT_DISTANCE = 30;
const STREET_LAMP_LIGHT_DECAY = 1;

/**
 * Titik sumber cahaya di tengah aspal depan kos: 6 di desktop, 4 di HP.
 * Dibentang sampai ujung jalan (±30 / ±24) supaya mulut gapura Pasar di kanan dan
 * batas jalan di kiri ikut terang, bukan cuma depan kos.
 */
const ROAD_LIGHT_XS_DESKTOP: readonly number[] = [-30.0, -17.0, -6.0, 5.6, 17.0, 30.0];
const ROAD_LIGHT_XS_MOBILE: readonly number[] = [-24.0, -8.5, 8.5, 24.0];

/** Piringan pendar tanah (additive, 1 draw call): di tengah aspal & di trotoar bawah lampu. */
const ROAD_POOL_RX = 5.4;
const ROAD_POOL_RZ = 3.35;
/** Trotoar: kedua sisi jalan, permukaan atas y = 0.12. */
const KOS_SIDEWALK_Z = NEAR_WALK_Z;
const ACROSS_SIDEWALK_Z = FAR_WALK_Z;
const SIDEWALK_POOL_RX = 2.2;
const SIDEWALK_POOL_RZ = 1.45;
/** Di atas garis jalan (y = 0.032..0.034) & permukaan trotoar (0.12) supaya tidak z-fighting. */
const ROAD_POOL_Y = 0.045;
const SIDEWALK_POOL_Y = 0.128;

export const STREET_LAMP_BULB_COLOR = 0xfef08a;
export const STREET_LAMP_EMISSIVE_COLOR = 0xfde047;
const STREET_LAMP_GLOW_COLOR = 0xffd9a0;

/** Bangun seluruh tiang lampu jalan sekali; semua mesh berbagi geometri & material. */
function makePole(dir: 1 | -1): THREE.BufferGeometry {
  const parts = new ColoredParts();
  const pine = 0x275344;
  const reach = dir * STREET_LAMP_ARM_REACH;
  parts.add(new THREE.CylinderGeometry(0.071, 0.104, POLE_HEIGHT, 6, 1, true), pine, 0, POLE_CENTER_Y, 0);
  parts.box(0x203e35, 0.32, 0.16, 0.32, 0, 0.19, 0);
  parts.add(new THREE.CylinderGeometry(0.13, 0.155, 0.51, 6), pine, 0, 0.5, 0);
  parts.box(0xcb974f, 0.232, 0.047, 0.232, 0, 0.767, 0);
  if (dir === 1) parts.box(pine, 0.09, 0.07, 0.48, 0, 4.35, 0);
  parts.box(pine, 0.116, 0.118, STREET_LAMP_ARM_REACH + 0.12, 0, ARM_Y, reach / 2);
  parts.box(0x394937, 0.12, 0.2, 0.12, 0, ARM_Y - 0.09, reach);
  parts.add(new THREE.CylinderGeometry(0.095, 0.344, 0.2, 8), 0xc56738, 0, 4.55, reach);
  return parts.finish();
}

function addPoleCables(group: THREE.Group): void {
  const vertices: number[] = [];
  // Dua kabel melendut pada empat tiang tengah. Satu draw call untuk semua ruas.
  const xs = KOS_SIDE_POLE_XS.slice(1, -1);
  for (let i = 1; i < xs.length; i++) {
    for (const dz of [-0.16, 0.16]) {
      for (let step = 0; step < 10; step++) {
        for (const t of [step / 10, (step + 1) / 10]) {
          vertices.push(THREE.MathUtils.lerp(xs[i - 1], xs[i], t), 4.38 - 1.92 * t * (1 - t), KOS_SIDE_POLE_Z + dz);
        }
      }
    }
  }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute('position', new THREE.Float32BufferAttribute(vertices, 3));
  group.add(new THREE.LineSegments(geo, new THREE.LineBasicMaterial({ color: 0x353c39 })));
}

export function buildStreetLamps(host: StreetLampHost): StreetLampRefs {
  const group = new THREE.Group();
  group.name = 'kos-street-lamps';

  const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 8, 5);
  const glowSpots: [number, number, number, number, number][] = [];
  const feet: [number, number][] = [];
  const addRow = (xs: readonly number[], z: number, dir: 1 | -1): void => {
    const poleGeo = makePole(dir);
    const globeZ = z + dir * STREET_LAMP_ARM_REACH;
    const matrix = new THREE.Matrix4();
    // Pisahkan separuh jalan agar kamera tidak selalu menggambar kedua ujung.
    const batchSize = Math.ceil(xs.length / 2);
    for (let start = 0; start < xs.length; start += batchSize) {
      const count = Math.min(batchSize, xs.length - start);
      const poles = new THREE.InstancedMesh(poleGeo, host.poleMat, count);
      poles.castShadow = true;
      const globes = new THREE.InstancedMesh(globeGeo, host.bulbMat, count);
      for (let i = 0; i < count; i++) {
        const x = xs[start + i];
        poles.setMatrixAt(i, matrix.makeTranslation(x, 0, z));
        globes.setMatrixAt(i, matrix.makeTranslation(x, STREET_LAMP_GLOBE_Y, globeZ));
        feet.push([x, z]);
      }
      group.add(poles, globes);
    }
    for (const x of xs) {
      // Halo hangat di sekeliling bola lampu saat malam (sprite additive, murah).
      host.halos?.add(host.scene, x, STREET_LAMP_GLOBE_Y + 0.03, globeZ, 2.1);
      // Pendar di trotoar tepat di bawah lampu (pas di lebar trotoar, tidak menabrak kanstin).
      glowSpots.push([
        x,
        SIDEWALK_POOL_Y,
        dir === 1 ? KOS_SIDEWALK_Z : ACROSS_SIDEWALK_Z,
        SIDEWALK_POOL_RX,
        SIDEWALK_POOL_RZ,
      ]);

      host.colliders.push({
        minX: x - POLE_COLLIDER_HALF,
        maxX: x + POLE_COLLIDER_HALF,
        minZ: z - POLE_COLLIDER_HALF,
        maxZ: z + POLE_COLLIDER_HALF,
        floor: 1,
      });
    }
  };
  addRow(KOS_SIDE_POLE_XS, KOS_SIDE_POLE_Z, 1);
  addRow(ACROSS_POLE_XS, ACROSS_POLE_Z, -1);
  addPropShadowBatch(group, feet, 0.123, 0.31);
  addPoleCables(group);

  // Titik cahaya di tengah aspal depan kos; intensitas & jumlahnya diatur hemat GPU (4 di HP).
  const roadLightXs = host.isMobileGpu ? ROAD_LIGHT_XS_MOBILE : ROAD_LIGHT_XS_DESKTOP;
  for (const lx of roadLightXs) {
    const pl = new THREE.PointLight(0xffcf77, 0, STREET_LAMP_LIGHT_DISTANCE, STREET_LAMP_LIGHT_DECAY);
    pl.position.set(lx, STREET_LAMP_LIGHT_Y, STREET_LAMP_LIGHT_Z);
    // visible permanen agar tidak memicu recompile shader saat siang/malam.
    pl.visible = true;
    group.add(pl);
    host.lights.push(pl);
    // Pendar lebar di tengah aspal.
    glowSpots.push([lx, ROAD_POOL_Y, STREET_LAMP_LIGHT_Z, ROAD_POOL_RX, ROAD_POOL_RZ]);
  }

  // Satu material + satu InstancedMesh untuk semua piringan pendar (1 draw call, 0 PointLight baru).
  // Tekstur radial lembut membuat tepi pendar memudar ke aspal, bukan lingkaran datar bertepi tajam.
  const glowParams: THREE.MeshBasicMaterialParameters = {
    color: STREET_LAMP_GLOW_COLOR,
    transparent: true,
    opacity: 0,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  };
  if (typeof document !== 'undefined') glowParams.map = makeGroundGlowTexture();
  const glowMat = new THREE.MeshBasicMaterial(glowParams);
  glowMat.visible = false;
  glowMat.userData.mutable = true;
  host.glowMats?.push(glowMat);

  const poolGeo = new THREE.CircleGeometry(1, 12);
  poolGeo.rotateX(-Math.PI / 2);
  const pools = new THREE.InstancedMesh(poolGeo, glowMat, glowSpots.length);
  pools.name = 'kos-street-lamp-glow-pools';
  pools.userData.noOcclusion = true;
  const dummy = new THREE.Object3D();
  for (let i = 0; i < glowSpots.length; i++) {
    const [gx, gy, gz, rx, rz] = glowSpots[i];
    dummy.position.set(gx, gy, gz);
    dummy.scale.set(rx, 1, rz);
    dummy.updateMatrix();
    pools.setMatrixAt(i, dummy.matrix);
  }
  pools.instanceMatrix.needsUpdate = true;
  group.add(pools);

  host.scene.add(group);
  return { group, lights: host.lights };
}
