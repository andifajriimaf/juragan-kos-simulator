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
  /** Material tiang galvanis (dipakai juga oleh kabel PLN). */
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

const POLE_HEIGHT = 4.6;
const POLE_CENTER_Y = POLE_HEIGHT / 2;
const ARM_Y = 4.55;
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
/** Tiang baru di seberang jalan (trotoar utara, z = 16.6) — lengan mengarah ke jalan, termasuk ujung. */
const ACROSS_POLE_XS: readonly number[] = [-31.5, -13.5, 1.5, 15.5, 34.0];
const KOS_SIDE_POLE_Z = 6.22;
const ACROSS_POLE_Z = 16.6;

/** Posisi tiang sisi kos, dipakai pemanggil untuk bayangan kontak di kaki tiang. */
export const KOS_SIDE_LAMP_XS: readonly number[] = KOS_SIDE_POLE_XS;
export const KOS_SIDE_LAMP_Z = KOS_SIDE_POLE_Z;
/** Posisi tiang di seberang jalan. */
export const ACROSS_LAMP_XS: readonly number[] = ACROSS_POLE_XS;
export const ACROSS_LAMP_Z = ACROSS_POLE_Z;

/** Tengah aspal depan kos (di antara kanstin z = 7.84..14.60). */
export const STREET_LAMP_LIGHT_Z = 11.2;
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
/** Trotoar: 6.075..7.60 (sisi kos) & 14.84..18.22 (seberang), permukaan atas y = 0.12. */
const KOS_SIDEWALK_Z = 6.84;
const ACROSS_SIDEWALK_Z = 16.53;
const SIDEWALK_POOL_RX = 2.2;
const SIDEWALK_POOL_RZ = 0.72;
/** Di atas garis jalan (y = 0.032..0.034) & permukaan trotoar (0.12) supaya tidak z-fighting. */
const ROAD_POOL_Y = 0.045;
const SIDEWALK_POOL_Y = 0.128;

export const STREET_LAMP_BULB_COLOR = 0xfef08a;
export const STREET_LAMP_EMISSIVE_COLOR = 0xfde047;
const STREET_LAMP_GLOW_COLOR = 0xffd9a0;

/** Bangun seluruh tiang lampu jalan sekali; semua mesh berbagi geometri & material. */
export function buildStreetLamps(host: StreetLampHost): StreetLampRefs {
  const group = new THREE.Group();
  group.name = 'kos-street-lamps';

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, POLE_HEIGHT, 14);
  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.15);
  const bracketGeo = new THREE.BoxGeometry(0.32, 0.08, 0.42);
  const crossBarGeo = new THREE.BoxGeometry(0.46, 0.07, 0.07);
  const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 16, 12);

  // Posisi piringan pendar: [x, y, z, radiusX, radiusZ].
  const glowSpots: [number, number, number, number, number][] = [];

  const placeLamp = (x: number, z: number, dir: 1 | -1): void => {
    const pole = new THREE.Mesh(poleGeo, host.poleMat);
    pole.position.set(x, POLE_CENTER_Y, z);
    pole.castShadow = true;
    group.add(pole);

    // Palang kabel PLN kecil di puncak tiang (hanya sisi kos, mengikuti tiang lama).
    if (dir === 1) {
      const bar = new THREE.Mesh(crossBarGeo, host.poleMat);
      bar.position.set(x, 4.35, z);
      group.add(bar);
    }

    const arm = new THREE.Mesh(armGeo, host.poleMat);
    arm.position.set(x, ARM_Y, z + dir * (0.575 + 0.02));
    group.add(arm);

    const bracket = new THREE.Mesh(bracketGeo, host.poleMat);
    bracket.position.set(x, ARM_Y - 0.01, z + dir * STREET_LAMP_ARM_REACH);
    group.add(bracket);

    const globeZ = z + dir * STREET_LAMP_ARM_REACH;
    const globe = new THREE.Mesh(globeGeo, host.bulbMat);
    globe.position.set(x, STREET_LAMP_GLOBE_Y, globeZ);
    group.add(globe);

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
  };

  // Sisi kos: semua tiang PLN yang ada ikut diberi lampu, lengan menghadap jalan (+Z).
  for (const x of KOS_SIDE_POLE_XS) placeLamp(x, KOS_SIDE_POLE_Z, 1);
  // Seberang jalan: tiang baru supaya jalan tidak gelap saat malam, lengan menghadap jalan (-Z).
  for (const x of ACROSS_POLE_XS) placeLamp(x, ACROSS_POLE_Z, -1);

  // Titik cahaya di tengah aspal depan kos; intensitas & jumlahnya diatur hemat GPU (4 di HP).
  const roadLightXs = host.isMobileGpu ? ROAD_LIGHT_XS_MOBILE : ROAD_LIGHT_XS_DESKTOP;
  for (const lx of roadLightXs) {
    const pl = new THREE.PointLight(0xffcf77, 0, STREET_LAMP_LIGHT_DISTANCE, STREET_LAMP_LIGHT_DECAY);
    pl.position.set(lx, STREET_LAMP_LIGHT_Y, STREET_LAMP_LIGHT_Z);
    // visible permanen agar tidak memicu recompile shader saat siang/malam.
    pl.visible = true;
    group.add(pl);
    host.lights.push(pl);
    // Pendar lebar di tengah aspal (pas di antara kanstin z = 7.84..14.60).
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
  glowMat.userData.mutable = true;
  host.glowMats?.push(glowMat);

  const poolGeo = new THREE.CircleGeometry(1, 20);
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
  poolGeo.userData.shared = true;
  pools.instanceMatrix.needsUpdate = true;
  group.add(pools);

  host.scene.add(group);
  return { group, lights: host.lights };
}
