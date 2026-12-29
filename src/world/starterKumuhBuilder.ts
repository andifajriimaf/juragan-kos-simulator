import { StarterWeeds } from './starterWeeds.ts';
import { ColoredParts } from './coloredParts';
import { buildStarterPorch } from './starterExterior.ts';
// Detail kos awal, rumput yang bisa dicabut, serta fasilitas setelah renovasi.
import * as THREE from 'three';
import { makeCanvasTexture, tagInteractable } from './kosUtils';
import { makeAbandonedWallTexture, makeCrackedCementTexture } from './stylized';

/** Bagian KosWorld yang diisi oleh builder detail kumuh awal. */
export interface StarterKumuhBuilderHost {
  readonly scene: THREE.Scene;
  readonly interactables: THREE.Object3D[];
  readonly starterKumuhGroup: THREE.Group;
  readonly starterRenovatedGroup: THREE.Group;
  readonly starterWallMat: THREE.MeshStandardMaterial | null;
  readonly starterVerandaMat: THREE.MeshStandardMaterial | null;
  starterAbandonedWallTex: THREE.Texture | null;
  starterCleanVerandaTex: THREE.Texture | null;
  starterAbandonedVerandaTex: THREE.Texture | null;
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.MeshStandardMaterial;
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

// One shared, two-sided mesh per pickable clump. Curved blades use two segments.
function weedTemplate() {
  const parts = new ColoredParts();
  for (let i = 0; i < 11; i++) {
    const angle = i * 2.399;
    const height = 0.25 + ((i * 5) % 7) * 0.038;
    const blade = new THREE.PlaneGeometry(0.06, height, 1, 2);
    const pos = blade.getAttribute('position');
    for (let j = 0; j < pos.count; j++) {
      const t = pos.getY(j) / height + 0.5;
      pos.setXYZ(j, pos.getX(j) * (1 - 0.93 * t), t * height, -t * t * 0.14);
    }
    blade.computeVertexNormals();
    blade.rotateZ(-0.16 - (i % 5) * 0.1).rotateY(-angle);
    const radius = 0.012 + (i % 3) * 0.03;
    parts.add(blade, [0x759333, 0x99a742, 0x527c35, 0xc79f4f][i % 4],
      Math.cos(angle) * radius, 0, Math.sin(angle) * radius);
  }
  return parts.finish();
}

/**
 * Zona tumbuh rumput liar halaman (x, z): diberi kedalaman supaya rumpun
 * menyebar dua arah, bukan berbaris di satu garis. Total 16 rumpun.
 * `gapX` menjaga mulut gerbang tetap bersih.
 */
const WEED_ZONES: ReadonlyArray<{
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  count: number;
  gapX?: number;
}> = [
  { minX: -6.0, maxX: 6.0, minZ: -1.02, maxZ: -0.58, count: 4 }, // tepi teras
  { minX: -6.1, maxX: 6.1, minZ: 4.86, maxZ: 5.58, count: 4, gapX: 2.1 }, // tepi pagar depan
  { minX: -6.62, maxX: -6.14, minZ: -0.9, maxZ: 4.6, count: 3 }, // sisi kiri bangunan
  { minX: 6.14, maxX: 6.62, minZ: -0.9, maxZ: 4.6, count: 3 }, // sisi kanan bangunan
  { minX: -5.6, maxX: -2.7, minZ: 1.1, maxZ: 4.2, count: 1 }, // sela conblock kiri
  { minX: 2.7, maxX: 5.6, minZ: 1.1, maxZ: 4.2, count: 1 }, // sela conblock kanan
];

/** Acak-deterministik (LCG) supaya sebaran rumput sama di setiap sesi. */
function makeWeedRand(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
}

export function buildStarterKumuhDetailsGroup(host: StarterKumuhBuilderHost): StarterWeeds {
  if (host.starterWallMat) {
    host.starterAbandonedWallTex = makeAbandonedWallTexture();
    host.starterWallMat.map = host.starterAbandonedWallTex;
    host.starterWallMat.needsUpdate = true;
  }
  if (host.starterVerandaMat) {
    host.starterCleanVerandaTex = host.starterVerandaMat.map;
    host.starterAbandonedVerandaTex = makeCrackedCementTexture();
    host.starterVerandaMat.map = host.starterAbandonedVerandaTex;
    host.starterVerandaMat.needsUpdate = true;
  }

  const foliageMat = new THREE.MeshStandardMaterial({
    vertexColors: true, roughness: 0.94, side: THREE.DoubleSide,
  });
  host.starterKumuhGroup.add(buildStarterPorch(foliageMat));

  // Wild weed clumps: tumbuh acak di tepi teras, tepi pagar, & sela conblock —
  //    bukan berjejer rapi — dan bisa dicabut satu-satu ala Harvest Moon!
  //    Sebaran memakai acak-deterministik supaya posisinya sama tiap kali dimuat.
  const weedRand = makeWeedRand(9137);
  const weedSpots: [number, number][] = [];
  for (const zone of WEED_ZONES) {
    for (let i = 0; i < zone.count; i++) {
      let x = zone.minX + weedRand() * (zone.maxX - zone.minX);
      if (zone.gapX) {
        // Jangan sampai rumpun tumbuh tepat di mulut gerbang.
        for (let attempt = 0; attempt < 8 && Math.abs(x) < zone.gapX; attempt++) {
          x = zone.minX + weedRand() * (zone.maxX - zone.minX);
        }
      }
      const z = zone.minZ + weedRand() * (zone.maxZ - zone.minZ);
      weedSpots.push([x, z]);
    }
  }
  const weeds = new StarterWeeds(host.starterKumuhGroup, weedTemplate(), foliageMat, weedSpots.length);
  weedSpots.forEach(([wx, wz], wIdx) => {
    const weedId = `weed_${wIdx}`;
    const weedGrp = new THREE.Group();
    weedGrp.position.set(wx, 0, wz);
    // Tiap rumpun sedikit berbeda besar & arah hadapnya (tidak seragam).
    weedGrp.scale.setScalar(0.86 + (wIdx % 5) * 0.07);
    weedGrp.rotation.y = (wIdx * 1.7) % (Math.PI * 2);
    weeds.add(weedId, weedGrp);
    tagInteractable(weedGrp, {
      id: weedId,
      kind: 'weed',
      weedId,
      label: '🌿 Cabut Rumput Liar',
    });
    host.interactables.push(weedGrp);
  });

  host.scene.add(host.starterKumuhGroup);

  // Stage 2 (Cat Eksterior / Renovasi Rapi): tidy veranda details (shown once painted, before Fasad Mewah)
  const cleanSignTex = makeCanvasTexture(256, 128, (ctx, w, h) => {
    ctx.fillStyle = '#fef3c7';
    ctx.fillRect(0, 0, w, h);
    ctx.strokeStyle = '#906234';
    ctx.lineWidth = 8;
    ctx.strokeRect(6, 6, w - 12, h - 12);
    ctx.fillStyle = '#35583b';
    ctx.font = 'bold 24px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('TAMU WAJIB LAPOR', w / 2, 54);
    ctx.font = '600 18px sans-serif';
    ctx.fillText('1x24 JAM · KOS BERKAH', w / 2, 92);
  });
  host.addBox(
    0.86,
    0.42,
    0.035,
    2.0,
    2.08,
    -3.35,
    new THREE.MeshStandardMaterial({ map: cleanSignTex, roughness: 0.45 }),
    host.starterRenovatedGroup,
    false,
    false
  );
  // Wall water faucet on far-left veranda wall
  host.addBox(0.04, 0.62, 0.04, -5.58, 0.45, -3.36, host.mat(0x64748b, 0.55), host.starterRenovatedGroup, false, false);
  host.addBox(0.04, 0.04, 0.15, -5.58, 0.74, -3.28, host.mat(0x334155, 0.4), host.starterRenovatedGroup, false, false);
  host.starterRenovatedGroup.visible = false;
  host.scene.add(host.starterRenovatedGroup);
  return weeds;
}
