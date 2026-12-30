import { batchLaundryProps, laundryDetails, laundryPlants, laundryRoof } from './cozyLaundry.ts';
import { buildLaundryTowers } from './cozyLaundryMachines.ts';
import * as THREE from 'three';
import { makeCanvasTexture, tagInteractable } from './kosUtils.ts';
import type { LaundryRealismRefs } from './laundryRealismEnhancements';

export interface LaundryMachineVisual {
  group: THREE.Group;
  drumSpinGroup: THREE.Group;
  clothesPile: THREE.Group;
  waterDisc: THREE.Mesh;
  dryerSpinGroup: THREE.Group;
  dryerClothesPile: THREE.Group;
  dryerGlowDisc: THREE.Mesh;
  dryerLedMat: THREE.MeshStandardMaterial;
  baseX: number;
  ledMat: THREE.MeshStandardMaterial;
  badge: THREE.Sprite;
  lastBadgeKey: string;
}

export interface SideBusinessHost {
  readonly interactables: THREE.Object3D[];
  readonly sideBusinessGroup: THREE.Group;
  readonly laundryCustomersGroup: THREE.Group;
  readonly laundryMachines: LaundryMachineVisual[];
  readonly laundryRealismRefs: LaundryRealismRefs;
  laundryRoofGroup: THREE.Group | null;
  laundryBackWall: THREE.Object3D | null;
  laundryRightWall: THREE.Object3D | null;
  laundryLeftWallGroup: THREE.Group | null;
  laundryDoorPivot: THREE.Group | null;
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

export function buildSideBusinessShell(host: SideBusinessHost, type: string, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean, accent: number) {
    const backWallMesh = buildSideBusinessFloor(host, g, isLaundry, isLuxLaundry, accent);
    if (isLaundry) {
      const leftWallGrp = buildLaundryWalls(host, g, backWallMesh, isLuxLaundry);
      buildLaundryLuxuryUpgrades(host, g, isLuxLaundry);
      buildLaundryShopProps(host, g, isLuxLaundry);
      buildSideBusinessDoor(host, g, leftWallGrp, isLuxLaundry);
    } else {
      host.addBox(0.16, 2.55, 2.2, -1.72, 1.35, 0, host.mat(0xfef3c7, 0.82), g); // left wall
      host.addBox(0.16, 2.45, 2.2, 1.72, 1.3, 0, host.mat(0xfef3c7, 0.85), g); // right wall
    }

    buildSideBusinessRoof(host, g, isLaundry, isLuxLaundry, accent);
    buildSideBusinessCounter(host, g, isLaundry, isLuxLaundry);
    if (isLaundry) {
      host.laundryRealismRefs.pendantMats.push(laundryDetails(g, false));
      laundryPlants(g, false);
      batchLaundryProps(g);
    }
}

function buildSideBusinessFloor(host: SideBusinessHost, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean, accent: number): THREE.Mesh {
    // Open-front cozy stylized kiosk (spacious 5.1m x 3.5m room for Laundry!)
    const floorMat = isLaundry
      ? new THREE.MeshStandardMaterial({
          map: makeCanvasTexture(256, 256, (ctx, w, h) => {
            ctx.fillStyle = isLuxLaundry ? '#faf7f0' : '#fff1d7';
            ctx.fillRect(0, 0, w, h);
            // Subtle ceramic / marble grout grid (4x4 tiles)
            ctx.strokeStyle = isLuxLaundry ? '#d6cfc2' : '#d8bd97';
            ctx.lineWidth = 3;
            for (let i = 0; i <= 4; i++) {
              const p = (i * w) / 4;
              ctx.beginPath();
              ctx.moveTo(p, 0);
              ctx.lineTo(p, h);
              ctx.stroke();
              ctx.beginPath();
              ctx.moveTo(0, p);
              ctx.lineTo(w, p);
              ctx.stroke();
            }
            if (isLuxLaundry) {
              // Subtle warm marble veins
              ctx.strokeStyle = 'rgba(180, 155, 110, 0.22)';
              ctx.lineWidth = 2;
              ctx.beginPath();
              ctx.moveTo(14, 30);
              ctx.quadraticCurveTo(95, 78, 220, 42);
              ctx.moveTo(40, 195);
              ctx.quadraticCurveTo(150, 145, 244, 210);
              ctx.stroke();
            }
          }),
          roughness: isLuxLaundry ? 0.22 : 0.58,
        })
      : host.mat(0xe7e5e4, 0.72);
    host.addBox(
      isLaundry ? 5.15 : 3.85,
      0.14,
      isLaundry ? 3.55 : 2.6,
      0,
      0.07,
      isLaundry ? 0.4 : 0,
      floorMat,
      g
    ); // tiled/marble floor slab
    const backWallMesh = host.addBox(
      isLaundry ? 5.1 : 3.75,
      2.55,
      0.16,
      0,
      1.35,
      isLaundry ? -1.35 : -1.1,
      host.mat(isLuxLaundry ? 0x1e293b : isLaundry ? 0xfff0d4 : 0xfffbeb, isLuxLaundry ? 0.48 : 0.82),
      g
    ); // back wall
  return backWallMesh;
}

function buildLaundryWalls(host: SideBusinessHost, g: THREE.Group, backWallMesh: THREE.Mesh, isLuxLaundry: boolean): THREE.Group {
      host.laundryBackWall = backWallMesh;
      const sideWallColor = isLuxLaundry ? 0xf8fafc : 0xffeac9;
      // Right side wall (lx = +2.50, near front fence) is completely solid!
      host.laundryRightWall = host.addBox(0.16, 2.55, 3.55, 2.5, 1.35, 0.4, host.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), g);
      // Left side wall (lx = -2.50, facing wide-open Blok B courtyard!) has the 1.15m Juragan Entry Doorway (lz in [-0.15, +1.00])!
      const leftWallGrp = new THREE.Group();
      host.addBox(0.16, 2.55, 1.22, -2.5, 1.35, -0.76, host.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), leftWallGrp); // back segment
      host.addBox(0.16, 2.55, 1.18, -2.5, 1.35, 1.59, host.mat(sideWallColor, isLuxLaundry ? 0.42 : 0.82), leftWallGrp); // front segment
      host.addBox(0.18, 0.44, 1.2, -2.5, 2.41, 0.425, host.mat(isLuxLaundry ? 0xd4af37 : 0x649aaa, isLuxLaundry ? 0.3 : 0.65), leftWallGrp); // door transom header
  return leftWallGrp;
}

function buildLaundryLuxuryUpgrades(host: SideBusinessHost, g: THREE.Group, isLuxLaundry: boolean) {
      // Luxury boutique architecture & interior upgrades when upgraded to Laundry Premium!
      if (isLuxLaundry) {
        const goldMat = new THREE.MeshStandardMaterial({ color: 0xd4af37, roughness: 0.25, metalness: 0.72 });
        const darkWoodMat = host.mat(0x3b2314, 0.52);
        const ledWarmMat = new THREE.MeshStandardMaterial({
          color: 0xfef3c7,
          emissive: 0xfde047,
          emissiveIntensity: 1.4,
          roughness: 0.25,
        });
        const glassMat = new THREE.MeshStandardMaterial({
          color: 0xbae6fd,
          transparent: true,
          opacity: 0.34,
          roughness: 0.12,
          metalness: 0.15,
        });
        // Architectural gold-framed pillars + top crown cornice + warm LED strip under awning
        host.addBox(0.24, 2.6, 0.24, -2.52, 1.36, 2.12, goldMat, g);
        host.addBox(0.24, 2.6, 0.24, 2.52, 1.36, 2.12, goldMat, g);
        host.addBox(5.32, 0.14, 0.18, 0, 2.74, 2.24, goldMat, g);
        host.addBox(4.96, 0.05, 0.05, 0, 2.38, 2.22, ledWarmMat, g); // glowing front LED strip
        // Warm interior gold accent strip + vertical wood slats on back wall
        host.addBox(4.9, 0.06, 0.04, 0, 2.18, -1.25, goldMat, g);
        for (let sx = -2.1; sx <= 2.11; sx += 0.42) {
          host.addBox(0.05, 1.95, 0.03, sx, 1.12, -1.25, darkWoodMat, g, false, false);
        }
        // Premium Perfume & Folded Towel Wall Shelf (back wall upper)
        host.addBox(2.2, 0.06, 0.26, 0, 1.88, -1.14, darkWoodMat, g, false, false);
        host.addBox(2.24, 0.03, 0.04, 0, 1.88, -1.01, goldMat, g, false, false);
        const bottleColors = [0xec4899, 0x38bdf8, 0xa855f7, 0xfbbf24, 0x34d399];
        for (let bi = 0; bi < bottleColors.length; bi++) {
          const bx = -0.85 + bi * 0.28;
          host.addBox(0.11, 0.22, 0.11, bx, 2.02, -1.14, host.mat(bottleColors[bi], 0.25), g, false, false);
          host.addBox(0.06, 0.06, 0.06, bx, 2.16, -1.14, goldMat, g, false, false);
        }
        // Stacked white & cream luxury towels on right side of shelf
        for (let ti = 0; ti < 3; ti++) {
          host.addBox(0.38, 0.07, 0.22, 0.72, 1.95 + ti * 0.075, -1.14, host.mat(ti % 2 === 0 ? 0xffffff : 0xfef3c7, 0.85), g, false, false);
        }
        // Boutique Garment Hanging Rack along right interior wall (neatly pressed clothes!)
        host.addBox(0.06, 1.62, 0.06, 2.05, 0.92, -0.35, goldMat, g, false, false);
        host.addBox(0.06, 1.62, 0.06, 2.05, 0.92, 1.15, goldMat, g, false, false);
        host.addBox(0.05, 0.05, 1.56, 2.05, 1.72, 0.4, goldMat, g, false, false);
        const garmentColors = [0xf8fafc, 0x93c5fd, 0xfda4af, 0xfde68a, 0xc4b5fd, 0x334155];
        for (let gi = 0; gi < garmentColors.length; gi++) {
          const gz = -0.18 + gi * 0.23;
          host.addBox(0.32, 0.62, 0.06, 2.05, 1.34, gz, host.mat(garmentColors[gi], 0.72), g, false, false);
        }
        // Boutique frosted glass side showcase panels flanking front counter
        host.addBox(0.05, 1.15, 0.65, -2.38, 1.6, 1.85, glassMat, g, false, false);
        host.addBox(0.05, 1.15, 0.65, 2.38, 1.6, 1.85, glassMat, g, false, false);
        // Luxury potted ornamental plants outside front-left & front-right pillars
        for (const px of [-2.78, 2.78]) {
          host.addBox(0.38, 0.42, 0.38, px, 0.21, 2.28, host.mat(0xf8fafc, 0.35), g, false, false);
          host.addBox(0.4, 0.05, 0.4, px, 0.42, 2.28, goldMat, g, false, false);
          const foliage = new THREE.Mesh(
            new THREE.DodecahedronGeometry(0.32, 0),
            host.mat(0x15803d, 0.78)
          );
          foliage.position.set(px, 0.72, 2.28);
          g.add(foliage);
        }
        // Welcome mat at Laundry entrance
        host.addBox(0.55, 0.02, 0.95, -2.85, 0.015, 0.42, host.mat(0x1e293b, 0.88), g, false, false);
        // Wall-mounted AC Split indoor unit high on back wall (keeps Laundry Premium cool!)
        host.addBox(0.95, 0.26, 0.2, 1.55, 2.34, -1.16, host.mat(0xf8fafc, 0.28), g, false, false);
        host.addBox(0.86, 0.035, 0.03, 1.55, 2.25, -1.055, host.mat(0x334155, 0.4), g, false, false);
        host.addBox(0.05, 0.02, 0.02, 1.92, 2.36, -1.055, ledWarmMat, g, false, false);
      }
}

function buildLaundryShopProps(host: SideBusinessHost, g: THREE.Group, isLuxLaundry: boolean) {
      // === REALISTIC LAUNDRY SHOP PROPS (both Standard & Premium!) ===
      const laundryCounterZ = 1.85;
      // 1. Digital Weighing Scale (Timbangan Digital) on counter left
      host.addBox(0.38, 0.07, 0.34, -1.15, 1.055, laundryCounterZ, host.mat(0x334155, 0.38), g, false, false);
      host.addBox(0.32, 0.025, 0.28, -1.15, 1.1, laundryCounterZ, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.72, roughness: 0.2 }), g, false, false);
      host.addBox(0.04, 0.24, 0.04, -1.15, 1.19, laundryCounterZ - 0.14, host.mat(0x475569, 0.4), g, false, false);
      const scaleLcdTex = makeCanvasTexture(128, 64, (ctx, w, h) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = '#22c55e';
        ctx.font = 'bold 30px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('3.5 kg', w / 2, h / 2);
      });
      const scaleHead = new THREE.Mesh(
        new THREE.BoxGeometry(0.24, 0.12, 0.05),
        [
          host.mat(0x1e293b, 0.4),
          host.mat(0x1e293b, 0.4),
          host.mat(0x1e293b, 0.4),
          host.mat(0x1e293b, 0.4),
          new THREE.MeshBasicMaterial({ map: scaleLcdTex }),
          new THREE.MeshBasicMaterial({ map: scaleLcdTex }),
        ]
      );
      scaleHead.position.set(-1.15, 1.33, laundryCounterZ - 0.14);
      g.add(scaleHead);

      // 2. Neatly plastic-wrapped finished laundry bundles on counter center-left
      const wrapMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, transparent: true, opacity: 0.45, roughness: 0.15 });
      const bundleCols = [0x60a5fa, 0xfb7185, 0x34d399];
      bundleCols.forEach((bcol, bi) => {
        const by = 1.07 + bi * 0.095;
        host.addBox(0.38, 0.08, 0.28, -0.45, by, laundryCounterZ - 0.02, host.mat(bcol, 0.78), g, false, false);
      });
      host.addBox(0.41, 0.3, 0.31, -0.45, 1.17, laundryCounterZ - 0.02, wrapMat, g, false, false);

      // 3. Papan Cek Noda (4 Botol Warna + Kemeja + Sikat) di tengah meja konter (terbuka, jauh dari pintu, & jelas terlihat!)
      const basicStainGrp = new THREE.Group();
      const stainX = 0.48;
      const stainZ = laundryCounterZ;
      const stainY = 1.025;
      // Papan alas pemeriksaan noda
      host.addBox(0.92, 0.035, 0.5, stainX, stainY + 0.017, stainZ, host.mat(0xffeac9, 0.42), basicStainGrp, false, false);
      host.addBox(0.86, 0.012, 0.44, stainX, stainY + 0.036, stainZ, host.mat(0x0284c7, 0.35), basicStainGrp, false, false);
      // Kemeja putih terbentang + 2 bercak noda agar langsung dikenali
      host.addBox(0.38, 0.022, 0.3, stainX - 0.14, stainY + 0.05, stainZ + 0.05, host.mat(0xffffff, 0.85), basicStainGrp, false, false);
      host.addBox(0.11, 0.02, 0.1, stainX - 0.35, stainY + 0.048, stainZ + 0.01, host.mat(0xf8fafc, 0.85), basicStainGrp, false, false);
      host.addBox(0.11, 0.02, 0.1, stainX + 0.07, stainY + 0.048, stainZ + 0.01, host.mat(0xf8fafc, 0.85), basicStainGrp, false, false);
      host.addBox(0.09, 0.01, 0.08, stainX - 0.2, stainY + 0.064, stainZ + 0.06, host.mat(0x92400e, 0.9), basicStainGrp, false, false);
      host.addBox(0.08, 0.01, 0.07, stainX - 0.06, stainY + 0.064, stainZ + 0.11, host.mat(0xdc2626, 0.85), basicStainGrp, false, false);
      // Sikat kayu kecil di samping kemeja
      host.addBox(0.13, 0.03, 0.065, stainX + 0.2, stainY + 0.052, stainZ + 0.1, host.mat(0xb45309, 0.65), basicStainGrp, false, false);
      host.addBox(0.12, 0.018, 0.058, stainX + 0.2, stainY + 0.038, stainZ + 0.1, host.mat(0xfef3c7, 0.9), basicStainGrp, false, false);
      // 4 botol pembersih warna cerah berjejer di tepi papan (Biru, Kuning, Hijau, Ungu)
      const basicStainCols = [0x38bdf8, 0xfacc15, 0x4ade80, 0xa855f7];
      basicStainCols.forEach((col, bi) => {
        const bx = stainX - 0.3 + bi * 0.2;
        const bottle = new THREE.Mesh(
          new THREE.CylinderGeometry(0.046, 0.052, 0.25, 10),
          host.mat(col, 0.32)
        );
        bottle.position.set(bx, stainY + 0.155, stainZ - 0.15);
        basicStainGrp.add(bottle);
        host.addBox(0.05, 0.06, 0.06, bx, stainY + 0.3, stainZ - 0.15, host.mat(0xf8fafc, 0.28), basicStainGrp, false, false);
      });
      batchLaundryProps(basicStainGrp);
      tagInteractable(basicStainGrp, {
        id: 'laundry_stain_board',
        kind: 'laundry_stain_board',
        label: 'Papan Cek Noda (Bersihkan Noda 4 Botol)',
      });
      host.interactables.push(basicStainGrp);
      g.add(basicStainGrp);

      // Keranjang cucian dekoratif di sudut kiri belakang
      host.addBox(0.46, 0.38, 0.36, -1.82, 0.33, -0.96, host.mat(isLuxLaundry ? 0xd6d3d1 : 0x38bdf8, 0.65), g, false, false);
      host.addBox(0.38, 0.12, 0.28, -1.82, 0.54, -0.96, host.mat(0xfef08a, 0.85), g, false, false);

      // 4. Meja Setrika Uap (Steam Ironing Table) di sisi kanan tengah ruang (terbuka & jelas terlihat!)
      const basicIronGrp = new THREE.Group();
      const ironX = 1.78;
      const ironZ = 0.42;
      // Papan setrika empuk biru muda + kemeja putih + kaki silang besi gelap
      host.addBox(0.5, 0.06, 1.08, ironX, 0.88, ironZ, host.mat(isLuxLaundry ? 0xe2e8f0 : 0x7dd3fc, 0.72), basicIronGrp, false, false);
      host.addBox(0.44, 0.02, 0.98, ironX, 0.915, ironZ, host.mat(0xf0f9ff, 0.85), basicIronGrp, false, false);
      host.addBox(0.055, 0.74, 0.055, ironX - 0.16, 0.5, ironZ - 0.36, host.mat(0x334155, 0.45), basicIronGrp, false, false);
      host.addBox(0.055, 0.74, 0.055, ironX + 0.16, 0.5, ironZ - 0.36, host.mat(0x334155, 0.45), basicIronGrp, false, false);
      host.addBox(0.055, 0.74, 0.055, ironX - 0.16, 0.5, ironZ + 0.36, host.mat(0x334155, 0.45), basicIronGrp, false, false);
      host.addBox(0.055, 0.74, 0.055, ironX + 0.16, 0.5, ironZ + 0.36, host.mat(0x334155, 0.45), basicIronGrp, false, false);
      // Kemeja putih di atas papan setrika
      host.addBox(0.32, 0.02, 0.42, ironX, 0.93, ironZ + 0.12, host.mat(0xffffff, 0.88), basicIronGrp, false, false);
      // Setrika uap krom + bodi biru cerah + tangki air uap
      host.addBox(0.14, 0.04, 0.24, ironX, 0.945, ironZ - 0.26, new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.2 }), basicIronGrp, false, false);
      host.addBox(0.11, 0.09, 0.18, ironX, 1.005, ironZ - 0.27, host.mat(0x0284c7, 0.3), basicIronGrp, false, false);
      host.addBox(0.06, 0.04, 0.16, ironX, 1.07, ironZ - 0.28, host.mat(0x0f172a, 0.4), basicIronGrp, false, false);
      batchLaundryProps(basicIronGrp);
      tagInteractable(basicIronGrp, {
        id: 'laundry_ironing',
        kind: 'laundry_ironing',
        label: 'Meja Setrika Uap (Setrika Pakaian)',
      });
      host.interactables.push(basicIronGrp);
      g.add(basicIronGrp);

      // 5. Wall-mounted Service Pricelist Poster (Daftar Layanan) on right interior wall
      const menuPosterTex = makeCanvasTexture(220, 280, (ctx, w, h) => {
        ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = isLuxLaundry ? '#d4af37' : '#37768a';
        ctx.lineWidth = 8;
        ctx.strokeRect(4, 4, w - 8, h - 8);
        ctx.fillStyle = isLuxLaundry ? '#d4af37' : '#37768a';
        ctx.fillRect(8, 8, w - 16, 48);
        ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
        ctx.font = 'bold 20px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText('DAFTAR HARGA', w / 2, 40);
        ctx.textAlign = 'left';
        ctx.fillStyle = isLuxLaundry ? '#f8fafc' : '#1e293b';
        ctx.font = 'bold 16px sans-serif';
        const rows = isLuxLaundry
          ? [
              ['Cuci + Setrika', '7rb/pcs'],
              ['Express 3 Jam', '10rb/pcs'],
              ['Dry Clean Jas', '25rb/pcs'],
              ['Bedcover', '30rb/pcs'],
              ['Parfum Mewah', 'GRATIS'],
            ]
          : [
              ['Cuci Kering', '4rb/pcs'],
              ['Cuci + Setrika', '5rb/pcs'],
              ['Setrika Saja', '3rb/pcs'],
              ['Bedcover', '20rb/pcs'],
              ['Antar Jemput', 'GRATIS'],
            ];
        rows.forEach(([name, price], ri) => {
          const ry = 88 + ri * 36;
          ctx.fillStyle = isLuxLaundry ? '#e2e8f0' : '#334155';
          ctx.fillText(name, 16, ry);
          ctx.fillStyle = isLuxLaundry ? '#fde047' : '#37768a';
          ctx.textAlign = 'right';
          ctx.fillText(price, w - 16, ry);
          ctx.textAlign = 'left';
        });
      });
      const menuPoster = new THREE.Mesh(
        new THREE.PlaneGeometry(0.66, 0.84),
        new THREE.MeshBasicMaterial({ map: menuPosterTex })
      );
      menuPoster.rotation.y = -Math.PI / 2;
      menuPoster.position.set(2.41, 1.56, 1.48);
      g.add(menuPoster);

      // 6. Sidewalk A-Frame Standing Promo Board outside front-left corner
      const aFrameGrp = new THREE.Group();
      aFrameGrp.position.set(-2.95, 0, 2.55);
      aFrameGrp.rotation.y = 0.25;
      const aFrameTex = makeCanvasTexture(180, 240, (ctx, w, h) => {
        ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#37768a';
        ctx.fillRect(0, 0, w, h);
        ctx.strokeStyle = isLuxLaundry ? '#d4af37' : '#fde047';
        ctx.lineWidth = 8;
        ctx.strokeRect(6, 6, w - 12, h - 12);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isLuxLaundry ? 'PREMIUM' : 'EXPRESS', w / 2, 54);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 28px sans-serif';
        ctx.fillText('LAUNDRY', w / 2, 92);
        ctx.font = 'bold 18px sans-serif';
        ctx.fillStyle = '#bae6fd';
        ctx.fillText('BERSIH · WANGI', w / 2, 138);
        ctx.fillText('RAPI · CEPAT', w / 2, 166);
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 22px sans-serif';
        ctx.fillText(isLuxLaundry ? 'Rp 7.000/pcs' : 'Rp 5.000/pcs', w / 2, 210);
      });
      const aFaceMat = new THREE.MeshBasicMaterial({ map: aFrameTex });
      const aEdgeMat = host.mat(isLuxLaundry ? 0xd4af37 : 0x0f172a, 0.45);
      const aBoardFront = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.78, 0.04),
        [aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aFaceMat, aEdgeMat]
      );
      aBoardFront.position.set(0, 0.42, 0.09);
      aBoardFront.rotation.x = -0.18;
      aFrameGrp.add(aBoardFront);
      const aBoardBack = new THREE.Mesh(
        new THREE.BoxGeometry(0.56, 0.78, 0.04),
        [aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aEdgeMat, aFaceMat]
      );
      aBoardBack.position.set(0, 0.42, -0.09);
      aBoardBack.rotation.x = 0.18;
      aFrameGrp.add(aBoardBack);
      batchLaundryProps(aFrameGrp);
      g.add(aFrameGrp);
}

function buildSideBusinessDoor(host: SideBusinessHost, g: THREE.Group, leftWallGrp: THREE.Group, isLuxLaundry: boolean) {
      // Door frame posts
      host.addBox(0.2, 2.18, 0.08, -2.5, 1.15, -0.15, host.mat(0x844322, 0.5), leftWallGrp);
      host.addBox(0.2, 2.18, 0.08, -2.5, 1.15, 1.0, host.mat(0x844322, 0.5), leftWallGrp);
      g.add(leftWallGrp);
      host.laundryLeftWallGroup = leftWallGrp;
      // Interactive swinging Laundry Entry Door (opens outward into the wide Blok B courtyard!)
      const doorPivot = new THREE.Group();
      doorPivot.position.set(-2.5, 0.14, -0.13);
      const doorPanel = new THREE.Group();
      host.addBox(0.08, 2.04, 1.1, 0, 1.02, 0.55, host.mat(0xffffff, 0.45), doorPanel);
      // Upper frosted glass window on door
      host.addBox(
        0.1,
        0.82,
        0.78,
        0,
        1.44,
        0.55,
        new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.58, roughness: 0.15 }),
        doorPanel
      );
      // Stainless steel door handle (both sides)
      host.addBox(0.18, 0.18, 0.05, 0, 1.0, 0.96, host.mat(0x94a3b8, 0.25), doorPanel);
      batchLaundryProps(doorPanel);
      doorPivot.add(doorPanel);
      tagInteractable(doorPivot, {
        id: 'laundry_door',
        kind: 'laundry_door',
        label: 'Buka / Tutup Pintu Masuk Area Laundry',
      });
      host.sideBusinessGroup.add(doorPivot);
      host.interactables.push(doorPivot);
      host.laundryDoorPivot = doorPivot;

      // "PINTU MASUK" sign above Laundry door facing Blok B courtyard (-X local)
      const doorSignTex = makeCanvasTexture(260, 64, (ctx, w, h) => {
        ctx.fillStyle = '#255b61';
        ctx.beginPath();
        ctx.roundRect(0, 0, w, h, 10);
        ctx.fill();
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText('PINTU MASUK', w / 2, h / 2);
      });
      const doorSign = new THREE.Mesh(
        new THREE.PlaneGeometry(1.08, 0.26),
        new THREE.MeshBasicMaterial({ map: doorSignTex, side: THREE.DoubleSide })
      );
      doorSign.rotation.y = -Math.PI / 2;
      doorSign.position.set(-2.61, 2.41, 0.425);
      leftWallGrp.add(doorSign);
}

function buildSideBusinessRoof(host: SideBusinessHost, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean, accent: number) {
    // Roof + front awning (placed in removable roof group for Laundry so Juragan POV inside is 100% clear!)
    if (isLaundry) {
      const roof = laundryRoof(false);
      host.laundryRoofGroup = roof;
      g.add(roof);
      return;
    }
    const roofGrp = new THREE.Group();
    host.addBox(3.95, 0.18, 2.7, 0, 2.55, 0.06, host.mat(accent, 0.65), roofGrp); // roof
    const awning = new THREE.Mesh(new THREE.BoxGeometry(3.95, 0.12, 0.95), host.mat(accent, 0.6));
    awning.position.set(0, 2.38, 1.52);
    awning.rotation.x = 0.28;
    roofGrp.add(awning);
    g.add(roofGrp);

    const lampPositions = isLuxLaundry ? [-1.5, 0, 1.5] : [0];
    const lampMat = new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfbbf24, emissiveIntensity: isLuxLaundry ? 1.35 : 1.0 });
    for (const lx of lampPositions) {
      const globe = new THREE.Mesh(new THREE.SphereGeometry(isLuxLaundry ? 0.12 : 0.14, 10, 8), lampMat);
      globe.position.set(lx, 2.32, 0.1);
      g.add(globe);
    }
}

function buildSideBusinessCounter(host: SideBusinessHost, g: THREE.Group, isLaundry: boolean, isLuxLaundry: boolean) {
    // Serving counter facing front yard (+Z)
    const counterZ = isLaundry ? 1.85 : 0.96;
    host.addBox(
      isLaundry ? 4.86 : 3.46,
      0.92,
      0.56,
      0,
      0.52,
      counterZ,
      host.mat(isLuxLaundry ? 0x0f172a : isLaundry ? 0xb0d8dd : 0x92400e, isLuxLaundry ? 0.3 : 0.45),
      g
    );
    if (isLaundry) {
      // Luxury marble/gold or standard wood/blue trim on Laundry counter
      host.addBox(4.92, 0.06, 0.62, 0, 0.99, counterZ, host.mat(isLuxLaundry ? 0xfefce8 : 0xb96b2c, isLuxLaundry ? 0.2 : 0.5), g);
      host.addBox(4.88, 0.14, 0.04, 0, 0.82, counterZ + 0.29, host.mat(isLuxLaundry ? 0xd4af37 : 0x649aaa, isLuxLaundry ? 0.25 : 0.45), g);
      if (isLuxLaundry) {
        // Vertical fluted gold-accent slats across front of luxury counter + QRIS payment stand
        const fluteMat = host.mat(0x334155, 0.35);
        for (let fx = -2.25; fx <= 2.26; fx += 0.3) {
          host.addBox(0.05, 0.62, 0.03, fx, 0.44, counterZ + 0.29, fluteMat, g, false, false);
        }
        // Mini QRIS tabletop stand next to POS
        host.addBox(0.16, 0.22, 0.03, 0.95, 1.13, counterZ + 0.06, host.mat(0xf8fafc, 0.35), g, false, false);
        host.addBox(0.12, 0.12, 0.035, 0.95, 1.14, counterZ + 0.062, host.mat(0x0f172a, 0.4), g, false, false);
      }

      // Realistic POS Cash Register (Mesin Kasir Laundry) on counter right side!
      const posGroup = new THREE.Group();
      posGroup.position.set(1.75, 1.02, counterZ);
      // Cash drawer base + metallic key lock
      host.addBox(0.52, 0.12, 0.4, 0, 0.06, 0, host.mat(0x1e293b, 0.35), posGroup);
      host.addBox(0.46, 0.08, 0.02, 0, 0.06, -0.205, host.mat(0x334155, 0.4), posGroup);
      host.addBox(0.05, 0.04, 0.03, 0, 0.06, -0.215, host.mat(0xcbd5e1, 0.2), posGroup); // key slot
      // Angled touchscreen stand + bezel facing Juragan (-Z)
      host.addBox(0.08, 0.22, 0.08, -0.05, 0.2, 0.04, host.mat(0x0f172a, 0.4), posGroup);
      const screenHousing = new THREE.Group();
      screenHousing.position.set(-0.05, 0.34, 0.02);
      screenHousing.rotation.x = 0.28;
      host.addBox(0.42, 0.28, 0.04, 0, 0, 0, host.mat(0x0f172a, 0.3), screenHousing);
      const posTex = makeCanvasTexture(220, 140, (ctx, w, h) => {
        ctx.fillStyle = '#0f172a';
        ctx.fillRect(0, 0, w, h);
        ctx.fillStyle = isLuxLaundry ? '#d4af37' : '#37768a';
        ctx.fillRect(0, 0, w, 30);
        ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#ffffff';
        ctx.font = 'bold 16px sans-serif';
        ctx.fillText(isLuxLaundry ? 'LAUNDRY PREMIUM' : 'KASIR LAUNDRY', 12, 21);
        ctx.fillStyle = isLuxLaundry ? '#fde047' : '#38bdf8';
        ctx.font = 'bold 22px monospace';
        ctx.fillText(isLuxLaundry ? 'Rp 7.000/pcs' : 'Rp 5.000/pcs', 12, 68);
        ctx.fillStyle = '#22c55e';
        ctx.fillRect(12, 92, 90, 32);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 15px sans-serif';
        ctx.fillText('BAYAR', 32, 113);
      });
      const screenFace = new THREE.Mesh(
        new THREE.PlaneGeometry(0.38, 0.24),
        new THREE.MeshBasicMaterial({ map: posTex })
      );
      screenFace.rotation.y = Math.PI;
      screenFace.position.z = -0.022;
      screenHousing.add(screenFace);
      // Customer-facing mini price display on back of monitor
      const custDisplay = new THREE.Mesh(
        new THREE.PlaneGeometry(0.28, 0.1),
        new THREE.MeshBasicMaterial({ color: 0x0ea5e9 })
      );
      custDisplay.position.set(0, 0.04, 0.022);
      screenHousing.add(custDisplay);
      posGroup.add(screenHousing);
      // Receipt thermal printer + paper slip sticking out
      host.addBox(0.14, 0.11, 0.16, 0.19, 0.175, -0.02, host.mat(0x334155, 0.4), posGroup);
      host.addBox(0.08, 0.09, 0.01, 0.19, 0.25, -0.04, host.mat(0xf8fafc, 0.9), posGroup);
      // Keypad buttons on front
      host.addBox(0.14, 0.03, 0.12, -0.15, 0.135, -0.08, host.mat(0x475569, 0.5), posGroup);
      batchLaundryProps(posGroup);
      tagInteractable(posGroup, {
        id: 'side_business',
        kind: 'side_business',
        label: 'Mesin Kasir Laundry (Cek Omset & Antrian · Rp 5.000/pakaian)',
      });
      host.sideBusinessGroup.add(posGroup);
      host.interactables.push(posGroup);

      // Mini tabletop price sign on left of counter
      const priceSignTex = makeCanvasTexture(220, 110, (ctx, w, h) => {
        ctx.fillStyle = isLuxLaundry ? '#0f172a' : '#0369a1';
        ctx.fillRect(0, 0, w, h);
        if (isLuxLaundry) {
          ctx.strokeStyle = '#d4af37';
          ctx.lineWidth = 6;
          ctx.strokeRect(4, 4, w - 8, h - 8);
        }
        ctx.fillStyle = '#fde047';
        ctx.font = 'bold 24px sans-serif';
        ctx.textAlign = 'center';
        ctx.fillText(isLuxLaundry ? 'LAUNDRY PREMIUM' : 'CUCI + SETRIKA', w / 2, 42);
        ctx.fillStyle = '#ffffff';
        ctx.font = 'bold 26px sans-serif';
        ctx.fillText(isLuxLaundry ? 'Rp 7.000 / pcs' : 'Rp 5.000 / pcs', w / 2, 84);
      });
      const priceStand = new THREE.Mesh(
        new THREE.BoxGeometry(0.46, 0.24, 0.05),
        [
          host.mat(0x0369a1, 0.5),
          host.mat(0x0369a1, 0.5),
          host.mat(0x0369a1, 0.5),
          host.mat(0x0369a1, 0.5),
          new THREE.MeshBasicMaterial({ map: priceSignTex }),
          new THREE.MeshBasicMaterial({ map: priceSignTex }),
        ]
      );
      priceStand.position.set(-2.08, 1.14, counterZ);
      g.add(priceStand);
    }
}

export function buildSideBusinessProps(host: SideBusinessHost, type: string, g: THREE.Group, isLuxLaundry: boolean) {
    // Detailed props per business type clearly visible in the open front!
    if (type === 'warung') {
      buildWarungProps(host, g);
    } else if (type === 'laundry') {
      buildLaundryTowers(host, host.sideBusinessGroup, false);
      host.sideBusinessGroup.add(host.laundryCustomersGroup);
    } else {
      buildKioskSnackProps(host, g);

    }
}

function buildWarungProps(host: SideBusinessHost, g: THREE.Group): void {
      // Glass food display showcase (etalase warung) + warm bowls + stools!
      host.addBox(1.15, 0.56, 0.42, -0.6, 1.25, 0.95, new THREE.MeshStandardMaterial({ color: 0xbae6fd, transparent: true, opacity: 0.5 }), g);
      host.addBox(0.32, 0.14, 0.32, -0.82, 1.06, 0.95, host.mat(0xf59e0b, 0.6), g);
      host.addBox(0.32, 0.14, 0.32, -0.38, 1.06, 0.95, host.mat(0xef4444, 0.6), g);
      for (const sx of [-0.95, 0, 0.95]) {
        const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.48, 12), host.mat(0xf97316, 0.7));
        stool.position.set(sx, 0.24, 1.75);
        g.add(stool);
      }
      // Serve lightweight procedural steaming ramen bowls on the Warung counter (removed 7.3MB ramen.glb!)
      {
        const bowlMat = host.mat(0x1e293b, 0.35);
        const brothMat = host.mat(0xd97706, 0.3);
        for (const [rx, rz] of [
          [0.35, 1.0],
          [0.88, 1.0],
        ] as [number, number][]) {
          const bowl = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.08, 0.09, 10), bowlMat);
          bowl.position.set(rx, 1.04, rz);
          const broth = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, 0.01, 10), brothMat);
          broth.position.set(rx, 1.08, rz);
          g.add(bowl, broth);
        }
      }
}

function buildKioskSnackProps(host: SideBusinessHost, g: THREE.Group): void {
      // Colorful snack & beverage shelves on back wall + counter!
      for (const sy of [0.75, 1.35, 1.9]) {
        host.addBox(3.0, 0.08, 0.38, 0, sy, -0.82, host.mat(0x16a34a, 0.6), g);
        for (const px of [-1.1, -0.55, 0, 0.55, 1.1]) {
          const cols = [0xef4444, 0xf59e0b, 0x3b82f6, 0xec4899, 0x22c55e];
          host.addBox(0.26, 0.32, 0.22, px, sy + 0.2, -0.82, host.mat(cols[Math.abs(Math.round(px * 2)) % cols.length], 0.55), g);
        }
      }
}


export function buildSideBusinessSign(host: SideBusinessHost, type: string, g: THREE.Group, accent: number, title: string, isLaundry: boolean, isLuxLaundry: boolean) {
    const signTex = makeCanvasTexture(480, 112, (ctx, w, h) => {
      ctx.fillStyle = isLaundry ? '#fff0cf' : '#' + accent.toString(16).padStart(6, '0');
      ctx.beginPath();
      ctx.roundRect(0, 0, w, h, 14);
      ctx.fill();
      ctx.strokeStyle = isLaundry ? '#a5622f' : '#ffffff';
      ctx.lineWidth = 6;
      ctx.beginPath();
      ctx.roundRect(5, 5, w - 10, h - 10, 10);
      ctx.stroke();
      ctx.fillStyle = isLaundry ? '#1f4a51' : '#ffffff';
      ctx.font = 'bold 30px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(isLuxLaundry ? '★ LAUNDRY PREMIUM ★' : title, w / 2, isLaundry ? h / 2 - 12 : h / 2 + 2);
      if (isLaundry) {
        ctx.fillStyle = '#744728';
        ctx.font = 'bold 17px sans-serif';
        ctx.fillText(isLuxLaundry ? 'DRY CLEAN · STEAM IRON · PARFUM MEWAH' : 'CUCI · KERING · SETRIKA · WANGI', w / 2, h / 2 + 24);
      }
    });
    if (isLaundry) {
      const sign = new THREE.Mesh(new THREE.PlaneGeometry(3.68, 0.67), new THREE.MeshBasicMaterial({ map: signTex }));
      sign.position.set(0, 2.97, 2.68);
      const roof = host.laundryRoofGroup ?? g;
      host.addBox(3.82, 0.78, 0.16, 0, 2.97, 2.59, host.mat(0x784429), roof, false, false);
      roof.add(sign);
    } else {
      const signMesh = new THREE.Mesh(
        new THREE.PlaneGeometry(3.4, 0.78),
        new THREE.MeshBasicMaterial({ map: signTex, transparent: true })
      );
      signMesh.position.set(0, 2.95, 1.25);
      g.add(signMesh);
    }
}

