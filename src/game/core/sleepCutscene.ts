// Timeline & pose animasi tidur Juragan di kasur Rumah Juragan. Murni tanpa
// DOM/Three.js supaya bisa diuji unit test, & hasilnya ditulis in-place agar
// render loop tidak mengalokasikan objek baru tiap frame.
//
// Alurnya dibuat realistis: jalan ke ujung kaki kasur → berputar membelakangi
// kasur → duduk di tepi kasur → rebah telentang sambil meluruskan kaki ke atas
// kasur → bernapas pelan. Posisi akar badan dihitung dari pivot pinggul supaya
// badan berputar di atas kasur, bukan melayang seperti terbang.

import {
  OWNER_ROOM_BED_LOCAL,
  OWNER_ROOM_ORIGIN_X,
  OWNER_ROOM_ORIGIN_Z,
} from './ownerRoom.ts';

/** Lama Juragan berjalan dari posisi awal ke tepi ujung kaki kasur (detik). */
export const SLEEP_WALK_SEC = 0.75;
/** Lama berputar membelakangi kasur sebelum duduk (detik). */
export const SLEEP_TURN_SEC = 0.28;
/** Lama menurunkan badan duduk di tepi kasur (detik). */
export const SLEEP_SIT_SEC = 0.55;
/** Lama merebahkan badan & meluruskan kaki ke kasur (detik). */
export const SLEEP_RECLINE_SEC = 1.1;
/** Total fase masuk ke kasur sebelum tidur tenang (detik). */
export const SLEEP_CLIMB_SEC = SLEEP_WALK_SEC + SLEEP_TURN_SEC + SLEEP_SIT_SEC + SLEEP_RECLINE_SEC;
/** Lama Juragan tidur berbaring sebelum layar menggelap & ganti hari (detik). */
export const SLEEP_LIE_SEC = 3.2;
/** Total animasi tidur sebelum ganti hari (detik). */
export const SLEEP_TOTAL_SEC = SLEEP_CLIMB_SEC + SLEEP_LIE_SEC;
/** Satu siklus napas saat tidur (detik) — dipakai badan, rig, & selimut agar seirama. */
export const SLEEP_BREATH_PERIOD_SEC = 1.6;
/** Naik-turun halus badan/selimut mengikuti napas saat berbaring (meter). */
export const SLEEP_BREATH_RISE = 0.006;

const BED_CENTER_X = OWNER_ROOM_ORIGIN_X + OWNER_ROOM_BED_LOCAL.x;
const BED_CENTER_Z = OWNER_ROOM_ORIGIN_Z + OWNER_ROOM_BED_LOCAL.z;
/** Setengah lebar & panjang kasur (termasuk rangka) di ruang lokal. */
const BED_HALF_WIDTH = 0.61;
const BED_HALF_LENGTH = 1.01;
/** Ruang aman badan pemain dari tepi kasur saat berjalan di lantai. */
const BED_WALK_CLEARANCE = 0.4;
/** Radius tabrakan pemain untuk memilih rute jalan yang tidak menembus kasur. */
const PLAYER_CLEARANCE = 0.3;
/** Tinggi pinggul dari telapak kaki saat badan rebah di permukaan kasur. */
const HIP_FROM_FEET = 0.9;
/** Perkiraan turunnya pinggul rig saat pose duduk (senada `sitDropY` rig). */
const BED_SIT_DROP = 0.41;
const SIT_HIP_LOCAL_Y = HIP_FROM_FEET - BED_SIT_DROP;
const BED_HIP_Y = 0.78;
const SIT_ROOT_Y = BED_HIP_Y - SIT_HIP_LOCAL_Y;
/** Pusat pinggul saat duduk di tepi ujung kaki kasur. */
const SIT_HIP_Z = BED_CENTER_Z + 1.0;
/** Titik berdiri di depan ujung kaki kasur (di luar collider kasur). */
const STAND_X = BED_CENTER_X;
const STAND_Z = BED_CENTER_Z + BED_HALF_LENGTH + BED_WALK_CLEARANCE;
/** Titik lipat rute saat jalan dari samping kasur menuju ujung kaki. */
const CORNER_Z = STAND_Z;
const CORNER_X_OFFSET = BED_HALF_WIDTH + BED_WALK_CLEARANCE;
/** Awal pergeseran pinggul ke tengah kasur (0..1 dari fase rebah). */
const HIP_SLIDE_START = 0.55;

/**
 * Posisi dunia saat Juragan berbaring di kasur Rumah Juragan. Titik origin
 * `playerRoot` ada di telapak kaki, jadi posisinya digeser 0,76 m ke ujung kaki
 * kasur supaya kepala (1,52 m dari kaki) mendarat tepat di bantal.
 */
export const OWNER_BED_SLEEP_POSE = {
  x: BED_CENTER_X,
  y: BED_HIP_Y,
  z: BED_CENTER_Z + 0.76,
  /** Rotasi X playerRoot saat telentang (0 = berdiri tegak). */
  lieAngle: -Math.PI / 2,
} as const;

/** Pusat pinggul saat badan sudah rebah penuh di kasur. */
const HIP_SLEEP_Z = OWNER_BED_SLEEP_POSE.z - HIP_FROM_FEET;

const PHASE_WALK_END = SLEEP_WALK_SEC;
const PHASE_TURN_END = PHASE_WALK_END + SLEEP_TURN_SEC;
const PHASE_SIT_END = PHASE_TURN_END + SLEEP_SIT_SEC;
const PHASE_RECLINE_END = PHASE_SIT_END + SLEEP_RECLINE_SEC;
/** Jarak pendek di sekitar tikungan rute untuk memutar arah badan dengan halus. */
const CORNER_TURN_BLEND_DIST = 0.22;

/** Pose Juragan pada satu frame animasi tidur (diisi in-place, tanpa alokasi). */
export interface SleepCutscenePose {
  x: number;
  y: number;
  z: number;
  /** Hadap badan (rotation.y pemain); 0 = menghadap ujung kaki kasur. */
  yaw: number;
  /** Rotasi X pemain (0 = berdiri, -π/2 = berbaring telentang). */
  lieAngle: number;
  /** 0..1 pose duduk di tepi kasur untuk rig (fase duduk → perlahan lepas saat rebah). */
  sitBlend: number;
  /** 0..1 pose telentang penuh (dipakai rig, selimut, & Zzz). */
  lieBlend: number;
  /** True saat rig harus memutar klip jalan (fase mendekat ke kasur). */
  walking: boolean;
  /** Getaran napas -1..1 saat berbaring (selimut ikut naik-turun). */
  breath: number;
  /** 0..1 progres keseluruhan animasi tidur. */
  progress: number;
  /** True setelah animasi selesai (siap layar menggelap & ganti hari). */
  done: boolean;
}

function clamp01(v: number): number {
  return v < 0 ? 0 : v > 1 ? 1 : v;
}

function smooth01(v: number): number {
  const t = clamp01(v);
  return t * t * (3 - 2 * t);
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function lerpAngle(from: number, to: number, t: number): number {
  let diff = (to - from) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return from + diff * t;
}

/** True kalau ruas garis (x1,z1)→(x2,z2) memotong area kasur + radius pemain. */
function segmentCrossesBed(x1: number, z1: number, x2: number, z2: number): boolean {
  const minX = BED_CENTER_X - BED_HALF_WIDTH - PLAYER_CLEARANCE;
  const maxX = BED_CENTER_X + BED_HALF_WIDTH + PLAYER_CLEARANCE;
  const minZ = BED_CENTER_Z - BED_HALF_LENGTH - PLAYER_CLEARANCE;
  const maxZ = BED_CENTER_Z + BED_HALF_LENGTH + PLAYER_CLEARANCE;
  if (x1 > minX && x1 < maxX && z1 > minZ && z1 < maxZ) return true;
  if (x2 > minX && x2 < maxX && z2 > minZ && z2 < maxZ) return true;
  const dx = x2 - x1;
  const dz = z2 - z1;
  if (Math.abs(dx) > 1e-9) {
    const tLeft = (minX - x1) / dx;
    if (tLeft >= 0 && tLeft <= 1) {
      const z = z1 + dz * tLeft;
      if (z >= minZ && z <= maxZ) return true;
    }
    const tRight = (maxX - x1) / dx;
    if (tRight >= 0 && tRight <= 1) {
      const z = z1 + dz * tRight;
      if (z >= minZ && z <= maxZ) return true;
    }
  }
  if (Math.abs(dz) > 1e-9) {
    const tNear = (minZ - z1) / dz;
    if (tNear >= 0 && tNear <= 1) {
      const x = x1 + dx * tNear;
      if (x >= minX && x <= maxX) return true;
    }
    const tFar = (maxZ - z1) / dz;
    if (tFar >= 0 && tFar <= 1) {
      const x = x1 + dx * tFar;
      if (x >= minX && x <= maxX) return true;
    }
  }
  return false;
}

/**
 * Hitung pose Juragan pada detik ke-`elapsedSec` sejak tombol Tidur ditekan:
 * berjalan ke tepi kasur, duduk, lalu rebah telentang dengan pinggul sebagai
 * poros putar, dan akhirnya bernapas pelan di kasur.
 */
export function writeSleepCutscenePose(
  out: SleepCutscenePose,
  elapsedSec: number,
  startX: number,
  startY: number,
  startZ: number,
  startYaw: number
): void {
  const t = Number.isFinite(elapsedSec) ? Math.max(0, elapsedSec) : 0;

  const useCorner = segmentCrossesBed(startX, startZ, STAND_X, STAND_Z);
  const viaX = useCorner
    ? BED_CENTER_X + (startX >= BED_CENTER_X ? CORNER_X_OFFSET : -CORNER_X_OFFSET)
    : STAND_X;
  const viaZ = CORNER_Z;
  const firstX = useCorner ? viaX : STAND_X;
  const firstZ = useCorner ? viaZ : STAND_Z;
  const seg1Len = Math.hypot(firstX - startX, firstZ - startZ);
  const seg2Len = useCorner ? Math.hypot(STAND_X - viaX, STAND_Z - viaZ) : 0;
  const totalLen = seg1Len + seg2Len;
  const heading1 =
    seg1Len > 1e-4 ? Math.atan2(firstX - startX, firstZ - startZ) : startYaw;
  const heading2 =
    seg2Len > 1e-4 ? Math.atan2(STAND_X - viaX, STAND_Z - viaZ) : heading1;
  const walkEndYaw = heading2;
  const cornerBlendDist = useCorner
    ? Math.max(0.001, Math.min(CORNER_TURN_BLEND_DIST, seg1Len * 0.5, seg2Len * 0.5))
    : CORNER_TURN_BLEND_DIST;

  if (t < PHASE_WALK_END) {
    const walkP = t / SLEEP_WALK_SEC;
    const walked = walkP * totalLen;
    let px = STAND_X;
    let pz = STAND_Z;
    let pathYaw = heading1;
    if (!useCorner) {
      const k = totalLen > 1e-4 ? walked / totalLen : 0;
      px = lerp(startX, STAND_X, k);
      pz = lerp(startZ, STAND_Z, k);
      pathYaw = heading1;
    } else if (walked <= seg1Len) {
      const k = seg1Len > 1e-4 ? walked / seg1Len : 1;
      px = lerp(startX, viaX, k);
      pz = lerp(startZ, viaZ, k);
      const remaining = seg1Len - walked;
      pathYaw =
        remaining < cornerBlendDist
          ? lerpAngle(heading1, heading2, 0.5 * smooth01(1 - remaining / cornerBlendDist))
          : heading1;
    } else {
      const k = seg2Len > 1e-4 ? (walked - seg1Len) / seg2Len : 1;
      px = lerp(viaX, STAND_X, k);
      pz = lerp(viaZ, STAND_Z, k);
      const afterCorner = walked - seg1Len;
      pathYaw =
        afterCorner < cornerBlendDist
          ? lerpAngle(heading1, heading2, 0.5 + 0.5 * smooth01(afterCorner / cornerBlendDist))
          : heading2;
    }
    out.x = px;
    out.z = pz;
    out.y = startY;
    out.yaw = lerpAngle(startYaw, pathYaw, smooth01(walkP / 0.15));
    out.lieAngle = 0;
    out.sitBlend = 0;
    out.lieBlend = 0;
    out.walking = totalLen > 0.05 && walkP < 1;
    out.breath = 0;
  } else if (t < PHASE_TURN_END) {
    const turnP = (t - PHASE_WALK_END) / SLEEP_TURN_SEC;
    out.x = STAND_X;
    out.z = STAND_Z;
    out.y = startY;
    out.yaw = lerpAngle(walkEndYaw, 0, smooth01(turnP));
    out.lieAngle = 0;
    out.sitBlend = 0;
    out.lieBlend = 0;
    out.walking = false;
    out.breath = 0;
  } else if (t < PHASE_SIT_END) {
    const sitP = smooth01((t - PHASE_TURN_END) / SLEEP_SIT_SEC);
    out.x = STAND_X;
    out.z = lerp(STAND_Z, SIT_HIP_Z, sitP);
    out.y = SIT_ROOT_Y * sitP;
    out.yaw = 0;
    out.lieAngle = 0;
    out.sitBlend = sitP;
    out.lieBlend = 0;
    out.walking = false;
    out.breath = 0;
  } else if (t < PHASE_RECLINE_END) {
    const reclineP = (t - PHASE_SIT_END) / SLEEP_RECLINE_SEC;
    const poseBlend = smooth01(reclineP);
    const hipSlide = smooth01(clamp01((reclineP - HIP_SLIDE_START) / (1 - HIP_SLIDE_START)));
    const hipZ = lerp(SIT_HIP_Z, HIP_SLEEP_Z, hipSlide);
    // Tinggi pinggul lokal ikut naik saat rig beralih dari pose duduk ke telentang,
    // sehingga pinggul tetap menempel di kasur selama badan direbahkan.
    const pivotLocalY = SIT_HIP_LOCAL_Y + (HIP_FROM_FEET - SIT_HIP_LOCAL_Y) * poseBlend;
    const lieRad = (Math.PI / 2) * poseBlend;
    out.x = BED_CENTER_X;
    out.y = BED_HIP_Y - pivotLocalY * Math.cos(lieRad);
    out.z = hipZ + pivotLocalY * Math.sin(lieRad);
    out.yaw = 0;
    out.lieAngle = lieRad > 0 ? -lieRad : 0;
    out.sitBlend = 1 - poseBlend;
    out.lieBlend = poseBlend;
    out.walking = false;
    out.breath = 0;
  } else {
    const lieTime = t - SLEEP_CLIMB_SEC;
    const breathWave = Math.sin((lieTime / SLEEP_BREATH_PERIOD_SEC) * Math.PI * 2);
    out.x = OWNER_BED_SLEEP_POSE.x;
    out.z = OWNER_BED_SLEEP_POSE.z;
    out.y = OWNER_BED_SLEEP_POSE.y + breathWave * SLEEP_BREATH_RISE;
    out.yaw = 0;
    out.lieAngle = OWNER_BED_SLEEP_POSE.lieAngle;
    out.sitBlend = 0;
    out.lieBlend = 1;
    out.walking = false;
    out.breath = breathWave;
  }

  out.progress = t >= SLEEP_TOTAL_SEC ? 1 : t / SLEEP_TOTAL_SEC;
  out.done = t >= SLEEP_TOTAL_SEC;
}
