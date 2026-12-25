// Rangka gapura kayu kampung yang dipakai bersama gapura Lahan Kiri (KOSKITA / PASAR),
// gapura gang Pasar, & gapura gang samping kos: umpak batu, tiang kayu berkerah, balok
// ganda, siku kayu, atap genteng bergaris 3D + bumbungan, kaso di bawah atap, lisplang,
// bingkai papan nama, & lentera gantung. Papan nama (tekstur) dibuat pemanggil supaya
// teks dan posisinya bebas, sedangkan bingkai + gantungannya dibuat di sini.

import * as THREE from 'three';

export interface KampungGateMaterials {
  readonly post: THREE.MeshStandardMaterial;
  readonly beam: THREE.MeshStandardMaterial;
  readonly roof: THREE.MeshStandardMaterial;
  readonly darkWood?: THREE.MeshStandardMaterial;
  readonly stone?: THREE.MeshStandardMaterial;
  readonly clay?: THREE.MeshStandardMaterial;
  readonly ridge?: THREE.MeshStandardMaterial;
  readonly metal?: THREE.MeshStandardMaterial;
  readonly bulb?: THREE.MeshStandardMaterial;
}

export interface KampungGateSignSpec {
  /** Offset papan sepanjang bentang dari tengah gapura (meter). */
  readonly offsetX: number;
  /** Posisi papan pada sumbu Z lokal gapura (0 = bidang tengah). */
  readonly z?: number;
  /** Tinggi tengah papan. */
  readonly y?: number;
  /** Lebar papan sepanjang bentang. */
  readonly width: number;
  /** Tinggi papan. */
  readonly height: number;
}

export interface KampungGateFrameOptions {
  readonly scene: THREE.Scene;
  readonly x: number;
  readonly z: number;
  /** Rotasi Y gapura (0 = bentang sepanjang X, sisi depan-belakang di sumbu Z). */
  readonly rotY?: number;
  /** Jarak antar titik tengah tiang (default 2.64 m). */
  readonly span?: number;
  /** Posisi tiang tambahan di antara dua tiang ujung (meter lokal sepanjang bentang). */
  readonly innerPosts?: readonly number[];
  /** Panjang balok utama (default span + 0.5 m). */
  readonly beamLength?: number;
  /** Panjang atap sepanjang bubungan (default span + 0.85 m). */
  readonly roofLength?: number;
  readonly materials: KampungGateMaterials;
  /** Bingkai & gantungan di sekeliling papan nama milik pemanggil. */
  readonly sign?: KampungGateSignSpec;
  /** Lentera gantung di sisi luar kedua tiang (default true). */
  readonly lanterns?: boolean;
}

const POST_TOP_Y = 4.15;
const POST_BOTTOM_Y = 0.37;
const PLINTH_HEIGHT = 0.32;
const PLINTH_CAP_HEIGHT = 0.055;
const COLLAR_HEIGHT = 0.09;
const BEAM_Y = 4.08;
const BEAM_HEIGHT = 0.24;
const BEAM_DEPTH = 0.28;
const LOWER_BEAM_Y = BEAM_Y - 0.175;
const LOWER_BEAM_HEIGHT = 0.11;
const LOWER_BEAM_DEPTH = 0.2;
const ROOF_Y = BEAM_Y + 0.26;
const ROOF_THICKNESS = 0.09;
const SLOPE_WIDTH = 0.86;
const SLOPE_OFFSET = 0.36;
const ROOF_PITCH = 0.3;
const RIDGE_CAP_Y = ROOF_Y + 0.14;
const RIDGE_CAP_RADIUS = 0.075;
/** Tinggi siku penopang kayu di bawah balok utama (meter). */
const BRACE_RISE = 0.32;
/** Titik bawah siku penopang: naik BRACE_RISE sampai menempel di bawah balok utama. */
const BRACE_BOTTOM_Y = BEAM_Y - BEAM_HEIGHT / 2 - BRACE_RISE;
/** Tiang raja pendek di ujung balok, tepat di bawah bidang atap. */
const KING_POST_Y = ROOF_Y - 0.03;
/** Lengan lentera gantung di sisi luar tiang, sedikit di bawah balok utama. */
const LANTERN_ARM_Y = BEAM_Y - 0.18;
/** Tinggi papan nama bawaan bila pemanggil tidak menentukan `sign.y`. */
const DEFAULT_SIGN_Y = 3.15;
/** Jarak antar genteng bergaris 3D & antar kaso di bawah atap (meter). */
const RIB_SPACING = 0.31;
const RAFTER_SPACING = 0.62;
/** Target lebar satu kolom genteng & tinggi satu baris genteng (meter). */
const TILE_COLUMN_WIDTH = 0.3;
const TILE_ROW_HEIGHT = 0.12;
/** Tekstur makeRoofTexture berisi 7 kolom x 8 baris genteng per ulangan. */
const ROOF_TEX_COLUMNS = 7;
const ROOF_TEX_ROWS = 8;

function addBox(
  parent: THREE.Object3D,
  w: number,
  h: number,
  d: number,
  x: number,
  y: number,
  z: number,
  mat: THREE.Material,
  castShadow = false,
  receiveShadow = true
): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  mesh.position.set(x, y, z);
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  parent.add(mesh);
  return mesh;
}

function addInstanced(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  count: number,
  place: (dummy: THREE.Object3D, index: number) => void,
  castShadow = false,
  receiveShadow = true
): THREE.InstancedMesh {
  const safeCount = Math.max(1, count);
  const mesh = new THREE.InstancedMesh(geometry, material, safeCount);
  const dummy = new THREE.Object3D();
  for (let i = 0; i < safeCount; i++) {
    dummy.position.set(0, 0, 0);
    dummy.rotation.set(0, 0, 0);
    dummy.scale.set(1, 1, 1);
    place(dummy, i);
    dummy.updateMatrix();
    mesh.setMatrixAt(i, dummy.matrix);
  }
  mesh.instanceMatrix.needsUpdate = true;
  mesh.computeBoundingSphere();
  mesh.castShadow = castShadow;
  mesh.receiveShadow = receiveShadow;
  mesh.userData.noOcclusion = true;
  parent.add(mesh);
  return mesh;
}

/**
 * Geometri bidang atap kotak dengan bubungan di sumbu X lokal supaya kolom genteng
 * mengikuti bubungan dan baris genteng mengikuti kemiringan (sumbu Z lokal).
 * Skala UV dikoreksi terhadap repeat tekstur agar genteng tidak memanjang walau
 * material genteng dipakai bersama atap lain (mis. makeRoofTexture() repeat 8x3).
 */
function makeRoofSlopeGeometry(
  roofLength: number,
  thickness: number,
  width: number,
  uvU: number,
  uvV: number
): THREE.BoxGeometry {
  const geo = new THREE.BoxGeometry(roofLength, thickness, width);
  const uv = geo.getAttribute('uv');
  if (uv instanceof THREE.BufferAttribute) {
    for (let i = 0; i < uv.count; i++) {
      uv.setXY(i, uv.getX(i) * uvU, uv.getY(i) * uvV);
    }
    uv.needsUpdate = true;
  }
  return geo;
}

/**
 * Bangun rangka gapura kayu kampung lengkap (tanpa papan nama) lalu kembalikan grupnya.
 * Papan nama ditambahkan pemanggil pada koordinat lokal grup ini.
 */
export function buildKampungGateFrame(opts: KampungGateFrameOptions): THREE.Group {
  const mats = opts.materials;
  const span = opts.span ?? 2.64;
  const beamLength = opts.beamLength ?? span + 0.5;
  const roofLength = opts.roofLength ?? span + 0.85;

  const darkWood =
    mats.darkWood ??
    new THREE.MeshStandardMaterial({ color: 0x4a2c17, roughness: 0.88 });
  const stone =
    mats.stone ?? new THREE.MeshStandardMaterial({ color: 0x8d877e, roughness: 0.94 });
  const clay =
    mats.clay ?? new THREE.MeshStandardMaterial({ color: 0xb65228, roughness: 0.82 });
  const ridge =
    mats.ridge ?? new THREE.MeshStandardMaterial({ color: 0x9d4420, roughness: 0.8 });
  const metal =
    mats.metal ??
    new THREE.MeshStandardMaterial({
      color: 0x1f2937,
      roughness: 0.42,
      metalness: 0.55,
      side: THREE.DoubleSide,
    });
  const bulb =
    mats.bulb ??
    new THREE.MeshStandardMaterial({
      color: 0xfef3c7,
      emissive: 0xf59e0b,
      emissiveIntensity: 0.35,
      roughness: 0.25,
    });

  const root = new THREE.Group();
  root.name = 'kampung-gate';
  root.position.set(opts.x, 0, opts.z);
  if (opts.rotY) root.rotation.y = opts.rotY;

  // 1. Umpak batu, tiang kayu, & kerah kayu bawah/atas.
  const postSize = Math.min(0.3, Math.max(0.22, span * 0.05));
  const postH = POST_TOP_Y - POST_BOTTOM_Y;
  const postXs: number[] = [-span / 2, span / 2];
  if (opts.innerPosts) {
    for (const innerX of opts.innerPosts) postXs.push(innerX);
  }
  const postCount = postXs.length;
  const postGeo = new THREE.BoxGeometry(postSize, postH, postSize);
  addInstanced(
    root,
    postGeo,
    mats.post,
    postCount,
    (d, i) => {
      d.position.set(postXs[i], POST_BOTTOM_Y + postH / 2, 0);
    },
    true,
    true
  );

  const plinthGeo = new THREE.BoxGeometry(postSize + 0.18, PLINTH_HEIGHT, postSize + 0.18);
  addInstanced(
    root,
    plinthGeo,
    stone,
    postCount,
    (d, i) => {
      d.position.set(postXs[i], PLINTH_HEIGHT / 2, 0);
    },
    true,
    true
  );

  const plinthCapGeo = new THREE.BoxGeometry(
    postSize + 0.23,
    PLINTH_CAP_HEIGHT,
    postSize + 0.23
  );
  addInstanced(root, plinthCapGeo, stone, postCount, (d, i) => {
    d.position.set(postXs[i], PLINTH_HEIGHT + PLINTH_CAP_HEIGHT / 2, 0);
  });

  const collarGeo = new THREE.BoxGeometry(postSize + 0.055, COLLAR_HEIGHT, postSize + 0.055);
  addInstanced(root, collarGeo, mats.beam, postCount * 2, (d, i) => {
    const x = postXs[i % postCount];
    const y = i < postCount
      ? PLINTH_HEIGHT + PLINTH_CAP_HEIGHT + COLLAR_HEIGHT / 2
      : BEAM_Y - BEAM_HEIGHT / 2 - COLLAR_HEIGHT / 2;
    d.position.set(x, y, 0);
  });

  // 2. Balok utama + balok bawah bertingkat, plus siku kayu penopang di kedua tiang.
  addBox(root, beamLength, BEAM_HEIGHT, BEAM_DEPTH, 0, BEAM_Y, 0, mats.beam, true, true);
  addBox(
    root,
    Math.max(1.2, beamLength - 0.22),
    LOWER_BEAM_HEIGHT,
    LOWER_BEAM_DEPTH,
    0,
    LOWER_BEAM_Y,
    0,
    darkWood,
    false,
    true
  );

  const braceRun = Math.min(0.5, Math.max(0.28, span * 0.085));
  const braceLen = Math.hypot(braceRun, BRACE_RISE);
  const braceAngle = Math.atan2(BRACE_RISE, braceRun);
  const braceInsetX = span / 2 - postSize / 2;
  const braceGeo = new THREE.BoxGeometry(braceLen, 0.09, 0.14);
  addInstanced(
    root,
    braceGeo,
    mats.beam,
    2,
    (d, i) => {
      if (i === 0) {
        d.position.set(-braceInsetX + braceRun / 2, BRACE_BOTTOM_Y + BRACE_RISE / 2, 0);
        d.rotation.z = braceAngle;
      } else {
        d.position.set(braceInsetX - braceRun / 2, BRACE_BOTTOM_Y + BRACE_RISE / 2, 0);
        d.rotation.z = -braceAngle;
      }
    },
    true,
    true
  );

  // 3. Atap genteng landai dua sisi (bubungan di sumbu X lokal).
  const repX = mats.roof.map ? mats.roof.map.repeat.x : 1;
  const repY = mats.roof.map ? mats.roof.map.repeat.y : 1;
  const uvU = roofLength / (ROOF_TEX_COLUMNS * TILE_COLUMN_WIDTH * Math.max(0.05, repX));
  const uvV = SLOPE_WIDTH / (ROOF_TEX_ROWS * TILE_ROW_HEIGHT * Math.max(0.05, repY));
  const slopeGeo = makeRoofSlopeGeometry(roofLength, ROOF_THICKNESS, SLOPE_WIDTH, uvU, uvV);
  addInstanced(
    root,
    slopeGeo,
    mats.roof,
    2,
    (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(0, ROOF_Y, SLOPE_OFFSET * s);
      d.rotation.x = ROOF_PITCH * s;
    },
    true,
    true
  );

  // 4. Garis genteng 3D menonjol di atas kedua bidang atap (satu InstancedMesh).
  const ribCount = Math.max(3, Math.floor((roofLength - 0.3) / RIB_SPACING) + 1);
  const ribSpan = (ribCount - 1) * RIB_SPACING;
  const ribGeo = new THREE.CylinderGeometry(0.032, 0.032, SLOPE_WIDTH + 0.05, 6);
  ribGeo.rotateX(Math.PI / 2);
  const ribOffset = ROOF_THICKNESS / 2 + 0.012;
  addInstanced(root, ribGeo, clay, ribCount * 2, (d, i) => {
    const s = i < ribCount ? 1 : -1;
    const idx = i % ribCount;
    const x = -ribSpan / 2 + idx * RIB_SPACING;
    d.position.set(
      x,
      ROOF_Y + ribOffset * Math.cos(ROOF_PITCH),
      s * (SLOPE_OFFSET + ribOffset * Math.sin(ROOF_PITCH))
    );
    d.rotation.x = ROOF_PITCH * s;
  });

  // 5. Bumbungan genteng bulat bersegmen di puncak atap.
  const ridgeSpan = roofLength - 0.16;
  const ridgeCount = Math.max(2, Math.floor(ridgeSpan / 0.44));
  const ridgeStep = ridgeSpan / ridgeCount;
  const ridgeGeo = new THREE.CylinderGeometry(
    RIDGE_CAP_RADIUS,
    RIDGE_CAP_RADIUS,
    ridgeStep * 1.06,
    8
  );
  ridgeGeo.rotateZ(Math.PI / 2);
  addInstanced(root, ridgeGeo, ridge, ridgeCount, (d, i) => {
    d.position.set(-ridgeSpan / 2 + ridgeStep * (i + 0.5), RIDGE_CAP_Y, 0);
  });

  // 6. Lisplang kayu gelap di tepi cucuran atap (kedua sisi).
  const eaveEdgeZ = SLOPE_OFFSET + (SLOPE_WIDTH / 2) * Math.cos(ROOF_PITCH);
  const eaveEdgeY = ROOF_Y - (SLOPE_WIDTH / 2) * Math.sin(ROOF_PITCH);
  const fasciaGeo = new THREE.BoxGeometry(roofLength, 0.12, 0.055);
  addInstanced(root, fasciaGeo, darkWood, 2, (d, i) => {
    const s = i === 0 ? 1 : -1;
    d.position.set(0, eaveEdgeY - 0.01, s * (eaveEdgeZ - 0.01));
  });

  // 7. Papan tutup samping atap (gable) & tiang raja pendek di ujung balok.
  const bargeGeo = new THREE.BoxGeometry(0.07, 0.12, SLOPE_WIDTH + 0.06);
  addInstanced(root, bargeGeo, darkWood, 4, (d, i) => {
    const endSign = i < 2 ? 1 : -1;
    const slopeSign = i % 2 === 0 ? 1 : -1;
    d.position.set(endSign * (roofLength / 2 - 0.02), ROOF_Y + 0.01, slopeSign * SLOPE_OFFSET);
    d.rotation.x = slopeSign * ROOF_PITCH;
  });

  const kingGeo = new THREE.BoxGeometry(0.1, 0.24, 0.1);
  addInstanced(
    root,
    kingGeo,
    darkWood,
    2,
    (d, i) => {
      d.position.set((i === 0 ? -1 : 1) * (beamLength / 2 - 0.14), KING_POST_Y, 0);
    },
    true,
    true
  );

  // 8. Kaso (gording kecil) di bawah bidang atap, terlihat saat pemain mendekat.
  const rafterCount = Math.max(2, Math.floor((roofLength - 0.5) / RAFTER_SPACING) + 1);
  const rafterSpan = (rafterCount - 1) * RAFTER_SPACING;
  const rafterGeo = new THREE.BoxGeometry(0.055, 0.07, SLOPE_WIDTH - 0.08);
  const rafterOffset = ROOF_THICKNESS / 2 + 0.036;
  addInstanced(root, rafterGeo, darkWood, rafterCount * 2, (d, i) => {
    const s = i < rafterCount ? 1 : -1;
    const idx = i % rafterCount;
    const x = -rafterSpan / 2 + idx * RAFTER_SPACING;
    d.position.set(
      x,
      ROOF_Y - rafterOffset * Math.cos(ROOF_PITCH),
      s * (SLOPE_OFFSET - rafterOffset * Math.sin(ROOF_PITCH))
    );
    d.rotation.x = ROOF_PITCH * s;
  });

  // 9. Bingkai papan nama + dua gantungan kayu ke balok bawah (papan milik pemanggil).
  if (opts.sign) {
    const sign = opts.sign;
    const sy = sign.y ?? DEFAULT_SIGN_Y;
    const sz = sign.z ?? 0.15;
    const outerW = sign.width + 0.17;
    const outerH = sign.height + 0.17;
    const barW = 0.085;
    const barD = 0.16;

    const hBarGeo = new THREE.BoxGeometry(outerW, barW, barD);
    addInstanced(root, hBarGeo, mats.beam, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(sign.offsetX, sy + s * (outerH / 2 - barW / 2), sz);
    }, false, false);

    const vBarGeo = new THREE.BoxGeometry(barW, outerH - barW * 2, barD);
    addInstanced(root, vBarGeo, mats.beam, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(sign.offsetX + s * (outerW / 2 - barW / 2), sy, sz);
    }, false, false);

    const frameTop = sy + outerH / 2;
    const hangerBottom = frameTop - 0.02;
    const hangerTop = LOWER_BEAM_Y - LOWER_BEAM_HEIGHT / 2 + 0.03;
    const hangerH = Math.max(0.06, hangerTop - hangerBottom);
    const hangerGeo = new THREE.BoxGeometry(0.09, hangerH, 0.1);
    addInstanced(root, hangerGeo, mats.beam, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(
        sign.offsetX + s * sign.width * 0.27,
        (hangerBottom + hangerTop) / 2,
        sz
      );
    }, false, false);
  }

  // 10. Lentera gantung di sisi luar tiang (lengan logam, sungkup, & bola lampu hangat).
  if (opts.lanterns !== false) {
    const postOuterFace = span / 2 + postSize / 2;
    const armY = LANTERN_ARM_Y;
    const lampX = postOuterFace + 0.13;

    const armGeo = new THREE.BoxGeometry(0.18, 0.035, 0.035);
    addInstanced(root, armGeo, metal, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(s * (postOuterFace + 0.07), armY, 0);
    });

    const rodGeo = new THREE.CylinderGeometry(0.012, 0.012, 0.13, 6);
    addInstanced(root, rodGeo, metal, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(s * lampX, armY - 0.065, 0);
    });

    const shadeGeo = new THREE.ConeGeometry(0.135, 0.11, 12, 1, true);
    addInstanced(root, shadeGeo, metal, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(s * lampX, armY - 0.15, 0);
    });

    const bulbGeo = new THREE.SphereGeometry(0.072, 10, 8);
    addInstanced(root, bulbGeo, bulb, 2, (d, i) => {
      const s = i === 0 ? 1 : -1;
      d.position.set(s * lampX, armY - 0.23, 0);
    });
  }

  opts.scene.add(root);
  return root;
}
