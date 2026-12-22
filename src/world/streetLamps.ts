import * as THREE from 'three';
import type { NightLampHalos } from './nightLampHalos.ts';

/**
 * Tiang lampu jalan di sepanjang jalan depan kos: tiap tiang (kos & seberang)
 * punya lengan + bola lampu yang menyala bersama lampu teras saat senja/malam/hujan.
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
  /** Titik cahaya tambahan untuk seberang jalan (HP dapat lebih sedikit). */
  readonly lights: THREE.PointLight[];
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

/** Tiang sisi kos (z = 6.22): termasuk tiang PLN yang sudah ada, semua diberi lampu. */
const KOS_SIDE_POLE_XS: readonly number[] = [-20.5, -7.2, 8.2, 22.0];
/** Tiang baru di seberang jalan (trotoar utara, z = 16.6) — lengan mengarah ke jalan. */
const ACROSS_POLE_XS: readonly number[] = [-13.5, 1.5, 15.5];
const KOS_SIDE_POLE_Z = 6.22;
const ACROSS_POLE_Z = 16.6;

/** Posisi tiang sisi kos, dipakai pemanggil untuk bayangan kontak di kaki tiang. */
export const KOS_SIDE_LAMP_XS: readonly number[] = KOS_SIDE_POLE_XS;
export const KOS_SIDE_LAMP_Z = KOS_SIDE_POLE_Z;
/** Posisi tiang di seberang jalan. */
export const ACROSS_LAMP_XS: readonly number[] = ACROSS_POLE_XS;
export const ACROSS_LAMP_Z = ACROSS_POLE_Z;

/** Titik sumber cahaya tambahan di atas jalan seberang (2 di desktop, 1 di HP). */
const ACROSS_LIGHT_SPOTS: readonly (readonly [number, number])[] = [
  [-6.0, 15.2],
  [13.0, 15.2],
];

export const STREET_LAMP_BULB_COLOR = 0xfef08a;
export const STREET_LAMP_EMISSIVE_COLOR = 0xfde047;

/** Bangun seluruh tiang lampu jalan sekali; semua mesh berbagi geometri & material. */
export function buildStreetLamps(host: StreetLampHost): StreetLampRefs {
  const group = new THREE.Group();
  group.name = 'kos-street-lamps';

  const poleGeo = new THREE.CylinderGeometry(0.08, 0.11, POLE_HEIGHT, 14);
  const armGeo = new THREE.BoxGeometry(0.1, 0.1, 1.15);
  const bracketGeo = new THREE.BoxGeometry(0.32, 0.08, 0.42);
  const crossBarGeo = new THREE.BoxGeometry(0.46, 0.07, 0.07);
  const globeGeo = new THREE.SphereGeometry(GLOBE_RADIUS, 16, 12);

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

    const globe = new THREE.Mesh(globeGeo, host.bulbMat);
    globe.position.set(x, STREET_LAMP_GLOBE_Y, z + dir * STREET_LAMP_ARM_REACH);
    group.add(globe);

    // Halo hangat di sekeliling bola lampu saat malam (sprite additive, murah).
    host.halos?.add(host.scene, x, STREET_LAMP_GLOBE_Y + 0.03, z + dir * STREET_LAMP_ARM_REACH, 2.1);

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

  // Sumber cahaya tambahan di atas jalan seberang; intensitasnya diatur weatherSky.
  const lightSpots = host.isMobileGpu ? ACROSS_LIGHT_SPOTS.slice(0, 1) : ACROSS_LIGHT_SPOTS;
  for (const [lx, lz] of lightSpots) {
    const pl = new THREE.PointLight(0xffcf77, 0, 20, 1);
    pl.position.set(lx, 4.2, lz);
    // visible permanen agar tidak memicu recompile shader saat siang/malam.
    pl.visible = true;
    group.add(pl);
    host.lights.push(pl);
  }

  host.scene.add(group);
  return { group, lights: host.lights };
}
