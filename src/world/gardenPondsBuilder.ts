import * as THREE from 'three';
import { PondParts, cozyKoi, addLanterns } from './cozyPondParts.ts';
import type { AABB } from './KosWorld';
import { tagInteractable } from './kosUtils.ts';
import type { ButterflyRef, FernSwayRef } from './gardenLifeSystem';
import type { KoiFishRef } from './sideBusinessAnimSystem';

export interface GardenPondsHost {
  readonly scene: THREE.Scene;
  readonly colliders: AABB[];
  readonly interactables: THREE.Object3D[];
  readonly tamanMewahGroup: THREE.Group;
  readonly tamanLampsGroup?: THREE.Group;
  readonly kolamMewahGroup: THREE.Group;
  /** Material kaca lampu taman bersama (emissive diatur dari state pencahayaan). */
  readonly gardenLampBulbMat?: THREE.MeshStandardMaterial | null;
  readonly fountainDrops: THREE.Mesh[];
  readonly fountainRipples: THREE.Mesh[];
  readonly kolamMewahDrops: { mesh: THREE.Mesh; angle: number; phase: number; tier: number }[];
  readonly kolamMewahKoi: KoiFishRef[];
  readonly kolamMewahRipples: THREE.Mesh[];
  readonly tamanFerns: FernSwayRef[];
  readonly kolamFerns: FernSwayRef[];
  readonly tamanButterflies: ButterflyRef[];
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
}

/** Deterministic pseudo-random helper for crisp procedural stone/pebble textures. */
function seededRand(seed: number): () => number {
  let s = seed | 0;
  return () => {
    s = (s * 1664525 + 1013904223) | 0;
    return ((s >>> 0) % 10000) / 10000;
  };
}

function makePebbleFloorTexture(): THREE.CanvasTexture | undefined {
  if (typeof document === 'undefined') return undefined;
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const ctx = c.getContext('2d');
  if (!ctx) return undefined;
  const rand = seededRand(719);

  const grad = ctx.createRadialGradient(128, 128, 16, 128, 128, 132);
  grad.addColorStop(0, '#368e82');
  grad.addColorStop(0.65, '#236d6c');
  grad.addColorStop(1, '#145455');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, 256, 256);

  const pebblePalette = ['#475569', '#64748b', '#78716c', '#57534e', '#3f6270', '#94a3b8'];
  for (let i = 0; i < 90; i++) {
    const px = rand() * 256;
    const py = rand() * 256;
    const rx = 3 + rand() * 7;
    const ry = 2.5 + rand() * 5.5;
    ctx.fillStyle = pebblePalette[Math.floor(rand() * pebblePalette.length)];
    ctx.globalAlpha = 0.16 + rand() * 0.12;
    ctx.beginPath();
    ctx.ellipse(px, py, rx, ry, rand() * Math.PI, 0, Math.PI * 2);
    ctx.fill();
  }

  // Soft sunlit caustic rings
  ctx.strokeStyle = '#7dd3fc';
  for (let k = 0; k < 28; k++) {
    ctx.globalAlpha = 0.08 + rand() * 0.1;
    ctx.lineWidth = 1.2 + rand() * 1.5;
    ctx.beginPath();
    ctx.arc(rand() * 256, rand() * 256, 8 + rand() * 22, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.globalAlpha = 1;

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  return tex;
}
export function buildGardenPondsGroup(
  host: GardenPondsHost,
  _wallCream: THREE.Material,
  _woodMat: THREE.Material,
  _darkWoodMat: THREE.Material,
  _roofTileMat: THREE.Material
): void {
  const pebbleTex = makePebbleFloorTexture();
  const basinFloorMat = host.mat(0xffffff, 0.85, pebbleTex, true);
  if (!pebbleTex) basinFloorMat.color.setHex(0x246f69);
  const clay = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: .88 });
  const bulb = host.gardenLampBulbMat ?? new THREE.MeshBasicMaterial({ color: 0xffdf94 });
  const garden = host.tamanMewahGroup;
  const central = host.kolamMewahGroup;
  const lamps = host.tamanLampsGroup ?? garden;
  garden.visible = central.visible = lamps.visible = false;
  host.scene.add(garden, central);
  if (lamps !== garden) host.scene.add(lamps);

  const x = -4.3, z = 1.35;
  const school = new THREE.Group();
  school.name = 'garden-koi-orbit';
  school.position.set(x, .255, z);
  garden.add(school);
  buildPond(host, garden, x, z, false, clay, basinFloorMat);
  addLanterns(lamps, [[-2.3, .5], [-2.3, 2.5], [2.3, .5], [2.3, 2.5]], clay, bulb);
  addLanterns(garden, [[-6.12, .48], [-6.12, 2.4]], clay, bulb);
  buildGardenButterflies(host);
  for (let i = 0; i < 3; i++) {
    const a = i * 2.1 + .5;
    const fish = cozyKoi(i, clay).group;
    fish.position.set(Math.cos(a) * 1.02, 0, Math.sin(a) * 1.02);
    fish.rotation.y = -a;
    school.add(fish);
  }
  host.colliders.push({ minX: -5.92, maxX: -2.68, minZ: -.25, maxZ: 2.98, floor: 1, requireTaman: true });

  const cxK = 7.45, czK = 1.65;
  buildPond(host, central, cxK, czK, true, clay, basinFloorMat);
  addLanterns(central, [
    [12.2, .5], [12.2, 2.5], [16.8, .5], [16.8, 2.5],
    [6.02, .22], [8.88, .22], [6.02, 3.08], [8.88, 3.08],
  ], clay, bulb);
  buildCentralKoiLife(host, cxK, czK, clay);
  buildCentralPondBenches(host, cxK, czK, clay);
}

function buildPond(host: GardenPondsHost, parent: THREE.Group, x: number, z: number,
  central: boolean, clay: THREE.Material, floor: THREE.Material) {
  const parts = new PondParts();
  const n = central ? 8 : 20;
  const radius = central ? 1.55 : 1.44;
  const stone = central ? 0x585158 : 0x856f61;
  // Open rim leaves the basin and koi visible. Match the angle of all octagons.
  const disc = (r: number, h: number) => new THREE.CylinderGeometry(r, r, h, n).rotateY(Math.PI / n);
  parts.add(disc(central ? 1.85 : 1.62, .13), stone, x, .065, z);
  parts.add(new THREE.CylinderGeometry(radius + .18, radius + .2, .23, n, 1, true).rotateY(Math.PI / n), stone, x, .24, z);
  if (central) {
    parts.add(new THREE.RingGeometry(radius, radius + .184, n, 1, Math.PI / n).rotateX(-Math.PI / 2), stone, x, .355, z);
    parts.add(new THREE.RingGeometry(radius - .015, radius + .036, n, 1, Math.PI / n).rotateX(-Math.PI / 2), 0xffc468, x, .36, z);
    parts.add(new THREE.CylinderGeometry(radius, radius, .23, n, 1, true).rotateY(Math.PI / n).scale(-1, 1, 1), stone, x, .24, z);
  } else {
    for (let i = 0; i < n; i++) {
      const a = i * 2 * Math.PI / n;
      parts.oval([0x9b8478, 0xbea797, 0x867670][i % 3], x + 1.54 * Math.sin(a), .27,
        z + 1.54 * Math.cos(a), .36, .2 + .034 * (i % 3), .24, a);
    }
    for (let i = 0; i < 5; i++) {
      parts.add(disc(.25, .025).scale(1.3, 1, .8), 0xdac4a3, -1.56 + .09 * (i % 2), .022, -.18 + i * .81);
    }
  }
  const bed = new THREE.Mesh(disc(radius, .025), floor);
  bed.position.set(x, .143, z);
  parent.add(bed);
  const surface = new THREE.Mesh(new THREE.CircleGeometry(radius, n, Math.PI / n),
    new THREE.MeshBasicMaterial({ color: 0x39cfc0, transparent: true, opacity: .23, depthWrite: false }));
  surface.rotation.x = -Math.PI / 2;
  surface.position.set(x, .305, z);
  parent.add(surface);

  // Keep the front open for watching the fish.
  for (const a of [.24, .63, 2.78, 3.16, 3.62]) {
    const px = x + 1.19 * Math.cos(a), pz = z + 1.19 * Math.sin(a);
    parts.add(new THREE.CylinderGeometry(.2, .18, .024, 10, 1, false, a, 5.84), 0x88bc52, px, .32, pz);
    if (a === .24 || a === 2.78) {
      for (let i = 0; i < 7; i++) {
        const t = i * Math.PI * 2 / 7;
        parts.oval(i % 2 ? 0xff8fa5 : 0xffbbcd, px + .066 * Math.cos(t), .4, pz - .066 * Math.sin(t), .117, .036, .048, t, .68);
      }
      parts.oval(0xffd666, px, .42, pz, .05, .05, .05);
    }
  }
  const foliage = central ? host.kolamFerns : host.tamanFerns;
  const beds = central ? [[-1.86, -.91], [1.86, -.91]] : [[-1.16, -1.4], [.98, -1.52], [-1.2, 1.44], [1.12, 1.51], [8.8, 1.85]];
  beds.forEach(([dx, dz], i) => {
    const bush = new PondParts();
    for (let j = 0; j < 9; j++) {
      const a = j * Math.PI * 2 / 9;
      bush.oval(j % 2 ? 0x75a63c : 0x458041, .22 * Math.cos(a), .21, -.22 * Math.sin(a), .35, .073, .128, a, .52 + (j % 3) * .24);
    }
    for (let j = 0; j < 5; j++) {
      const angle = j * Math.PI * 2 / 5;
      const fx = .29 * Math.cos(angle), fz = .29 * Math.sin(angle);
      for (let p = 0; p < 5; p++) {
        const t = p * Math.PI * 2 / 5;
        bush.add(new THREE.OctahedronGeometry(.054), i % 2 ? 0xffce57 : 0xff896d,
          fx + .055 * Math.cos(t), .43, fz + .055 * Math.sin(t));
      }
      bush.oval(0xffec96, fx, .46, fz, .035, .028, .035);
    }
    const mesh = bush.finish(parent, clay);
    mesh.position.set(x + dx, 0, z + dz);
    foliage.push({ mesh, baseRotX: 0, baseRotZ: 0, phase: i * 1.3, amp: .065 });
  });

  addFountain(host, parent, parts, x, z, central);
  const frame = parts.finish(parent, clay);
  frame.receiveShadow = true;
}

function addFountain(host: GardenPondsHost, parent: THREE.Group, parts: PondParts, x: number, z: number, central: boolean) {
  const sandstone = central ? 0xf2d8ad : 0xe4b577;
  const levels = central ? [[.94, .69], [1.55, .45], [1.94, .22]] : [[.86, .61], [1.53, .34]];
  let bottom = .15;
  for (const [y, r] of levels) {
    parts.add(new THREE.CylinderGeometry(.11, r * .44, y - bottom, 10), sandstone, x, (bottom + y) / 2, z);
    parts.add(new THREE.CylinderGeometry(r, r * .54, .18, 12), sandstone, x, y - .1, z);
    parts.add(new THREE.CylinderGeometry(r, r, .07, 12), 0xffdfa2, x, y - .035, z);
    parts.add(new THREE.CylinderGeometry(.91 * r, .91 * r, .025, 12), 0x68bab1, x, y, z);
    for (const sign of [-1, 1]) {
      const end = bottom === .15 ? .309 : bottom;
      const stream = new THREE.QuadraticBezierCurve3(
        new THREE.Vector3(sign * (r - .04), y + .01, 0),
        new THREE.Vector3(sign * (r + .14), y + .12, 0),
        new THREE.Vector3(sign * (r + .17), end, 0)
      );
      parts.add(new THREE.TubeGeometry(stream, 6, .014, 4), 0xbcece9, x, 0, z);
    }
    bottom = y;
  }
  parts.add(new THREE.CylinderGeometry(.05, .115, .21, 8), sandstone, x, bottom + .105, z);
  const drops = new THREE.OctahedronGeometry(.03);
  const spray = new THREE.MeshBasicMaterial({ color: 0xdafaff });
  const count = central ? 6 : 4;
  for (let i = 0; i < count; i++) {
    const mesh = new THREE.Mesh(drops, spray);
    mesh.position.set(x, bottom, z);
    parent.add(mesh);
    if (central) host.kolamMewahDrops.push({ mesh, angle: i * Math.PI / 3, phase: i / count, tier: i % 3 });
    else host.fountainDrops.push(mesh);
  }
  const radius = central ? .58 : .92;
  const ring = new THREE.RingGeometry(radius, radius + .018, 24);
  for (let i = 0; i < 2; i++) {
    const ripple = new THREE.Mesh(ring, new THREE.MeshBasicMaterial({ color: 0xe6fffc, transparent: true, opacity: .34, depthWrite: false }));
    ripple.rotation.x = -Math.PI / 2;
    ripple.position.set(x, .309, z);
    ripple.renderOrder = 1;
    parent.add(ripple);
    (central ? host.kolamMewahRipples : host.fountainRipples).push(ripple);
  }
}

function buildCentralKoiLife(host: GardenPondsHost, cxK: number, czK: number, clay: THREE.Material) {
  const splashRingGeometry = new THREE.RingGeometry(.28, .32, 16);
  const splashDropGeometry = new THREE.OctahedronGeometry(.028);
  const count = 5;
  for (let ki = 0; ki < count; ki++) {
    const koiModel = cozyKoi(ki, clay);
    const kg = koiModel.group;
    const radius = 0.74 + (ki % 3) * 0.23;
    const phase = (ki * Math.PI * 2) / count;
    kg.position.set(cxK + Math.cos(phase) * radius, 0.255, czK + Math.sin(phase) * radius);
    kg.rotation.y = -phase;
    host.kolamMewahGroup.add(kg);

    const splashMaterial = new THREE.MeshBasicMaterial({
      color: 0xe0f2fe,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const splashGroup = new THREE.Group();
    splashGroup.visible = false;
    const splashRing = new THREE.Mesh(splashRingGeometry, splashMaterial);
    splashRing.rotation.x = -Math.PI / 2;
    splashRing.position.y = 0.316;
    splashGroup.add(splashRing);
    const splashDrops: THREE.Mesh[] = [];
    for (let di = 0; di < 3; di++) {
      const drop = new THREE.Mesh(splashDropGeometry, splashMaterial);
      drop.visible = false;
      splashGroup.add(drop);
      splashDrops.push(drop);
    }
    host.kolamMewahGroup.add(splashGroup);

    const jumpInterval = 24 + Math.random() * 18;
    host.kolamMewahKoi.push({
      mesh: kg,
      radius,
      speed: (ki % 2 === 0 ? 1 : -1) * (0.45 + ki * 0.08),
      phase,
      tailPivot: koiModel.tailPivot,
      jump: {
        interval: jumpInterval,
        phase: Math.random() * jumpInterval,
        duration: 1.35,
        height: 0.78,
        splashGroup,
        splashRing,
        splashDrops,
      },
    });
  }
}

function buildCentralPondBenches(host: GardenPondsHost, cxK: number, czK: number, clay: THREE.Material) {
  for (const side of [-1, 1]) {
    const pb = new THREE.Group();
    const pbx = cxK + side * 2.95;
    pb.position.set(pbx, 0, czK);
    pb.rotation.y = side === -1 ? Math.PI / 2 : -Math.PI / 2;
    const bench = new PondParts();
    // Rumput di bawah bangku tetap dalam tapak duduk, menyatu dengan mesh bangku.
    bench.box(0x60472d, 0, .032, 0, 1.64, .046, .52);
    bench.box(0x73943f, 0, .068, 0, 1.59, .036, .48);
    for (const x of [-.58, -.28, 0, .3, .59]) {
      bench.box(x < 0 ? 0x94b34d : 0x829f40, x, .099, -.17, .21, .05, .13);
    }
    // Continuous seat support also catches taps in the gaps between slats.
    bench.box(0x814628, 0, .409, 0, 1.56, .028, .44);
    for (const sz of [-.18, -.06, .06, .18]) bench.box(0xd98a47, 0, .45, sz, 1.62, .06, .108);
    for (const lx of [-.7, .7]) {
      for (const sz of [-.2, .2]) bench.box(0x93502e, lx, .34, sz, .085, .68, .085);
      bench.box(0xc37639, lx, .67, 0, .105, .07, .56);
    }
    for (let i = -4; i <= 4; i++) bench.box(0xb76630, i * .17, .72, -.24, .113, .54, .066);
    bench.box(0xe39b50, 0, .995, -.24, 1.63, .092, .1);
    bench.finish(pb, clay).receiveShadow = true;
    tagInteractable(pb, {
      id: side === -1 ? 'garden_bench_pond_l' : 'garden_bench_pond_r',
      kind: 'garden_bench',
      label: 'Duduk Santai di Tepi Kolam',
    });
    host.kolamMewahGroup.add(pb);
    host.interactables.push(pb);
    host.colliders.push({
      minX: pbx - 0.22,
      maxX: pbx + 0.22,
      minZ: czK - 0.82,
      maxZ: czK + 0.82,
      floor: 1,
      requireKolamMewah: true,
    });
  }

  // Solid anti-penetration collider for the compact central luxury koi pond (covers full 1.85m octagonal base)
  host.colliders.push({
    minX: cxK - 1.92,
    maxX: cxK + 1.92,
    minZ: czK - 1.92,
    maxZ: czK + 1.92,
    floor: 1,
    requireKolamMewah: true,
  });
}

/** Kupu-kupu kecil yang terbang berputar pelan di sekitar bunga taman (dianimasikan di gardenLifeSystem). */
function buildGardenButterflies(host: GardenPondsHost): void {
  const specs: [number, number, number, number, number][] = [
    // centerX, centerZ, warna sayap, warna badan, fase
    [-5.5, 3.2, 0xfacc15, 0x1e293b, 0.4],
    [-3.2, 3.2, 0xf472b6, 0xfdf2f8, 2.4],
    [4.5, 3.2, 0x38bdf8, 0x0f172a, 4.6],
    // Dua tambahan: muncul saat taman makin rimbun & kos makin hidup (lihat kosLiveliness).
    [-1.4, 3.4, 0xa3e635, 0x0f172a, 1.2],
    [-7.3, 3.3, 0xfb923c, 0x1e293b, 3.5],
  ];
  const bodyGeo = new THREE.CapsuleGeometry(0.008, 0.03, 1, 4);
  const wingGeo = new THREE.CircleGeometry(0.05, 6);
  wingGeo.rotateX(-Math.PI / 2);
  wingGeo.translate(0.05, 0, 0);
  for (const [cx, cz, colorA, colorB, phase] of specs) {
    const g = new THREE.Group();
    const wingMat = new THREE.MeshStandardMaterial({
      color: colorA,
      roughness: 0.62,
      side: THREE.DoubleSide,
    });
    const body = new THREE.Mesh(bodyGeo, host.mat(colorB, 0.72));
    body.rotation.x = Math.PI / 2;
    g.add(body);
    const wingL = new THREE.Mesh(wingGeo, wingMat);
    wingL.position.x = 0.012;
    wingL.rotation.z = 0.55;
    g.add(wingL);
    const wingR = new THREE.Mesh(wingGeo, wingMat);
    wingR.scale.x = -1;
    wingR.position.x = -0.012;
    wingR.rotation.z = -0.55;
    g.add(wingR);
    g.position.set(cx, 0.9, cz);
    host.tamanMewahGroup.add(g);
    host.tamanButterflies.push({
      group: g,
      wingL,
      wingR,
      centerX: cx,
      centerZ: cz,
      radius: 0.62,
      speed: 0.85,
      phase,
    });
  }
}
