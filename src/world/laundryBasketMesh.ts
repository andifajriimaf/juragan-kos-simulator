import * as THREE from 'three';
import { batchBuildingParts } from './ownerHouseBatch.ts';

export interface LaundryBasketMeshHost {
  mat(color: number, roughness?: number, map?: THREE.Texture): THREE.Material;
  addBox(
    w: number,
    h: number,
    d: number,
    x: number,
    y: number,
    z: number,
    material: THREE.Material,
    parent?: THREE.Object3D,
    cast?: boolean,
    receive?: boolean
  ): THREE.Mesh;
}

const CLEAN_PALETTE = [0xf8fafc, 0xbae6fd, 0xd1fae5, 0xfce7f3] as const;
const DIRTY_PALETTE = [0xb91c1c, 0x1d4ed8, 0xa16207, 0x6d28d9] as const;

/** Membuat mesh 3D paket laundry bersih (plastik bening + pita + stiker) atau keranjang pakaian kotor. */
export function buildLaundryBasketMesh(
  host: LaundryBasketMeshHost,
  clean: boolean,
  clothesCount = 2
): THREE.Group {
  const bg = new THREE.Group();
  const count = Math.max(1, Math.min(4, clothesCount));

  if (clean) {
    const stackH = 0.055 * count + 0.04;
    for (let i = 0; i < count; i++) {
      const shirtGrp = new THREE.Group();
      const col = CLEAN_PALETTE[i % CLEAN_PALETTE.length];
      const clothMat = host.mat(col, 0.65);
      host.addBox(0.28, 0.048, 0.24, 0, 0, 0, clothMat, shirtGrp);
      host.addBox(0.03, 0.046, 0.16, -0.145, 0, 0.01, clothMat, shirtGrp);
      host.addBox(0.03, 0.046, 0.16, 0.145, 0, 0.01, clothMat, shirtGrp);
      host.addBox(0.1, 0.012, 0.045, 0, 0.026, -0.075, host.mat(0xffffff, 0.5), shirtGrp);
      shirtGrp.position.set(0, 0.045 + i * 0.052, 0);
      bg.add(shirtGrp);
    }
    const plasticWrap = new THREE.Mesh(
      new THREE.BoxGeometry(0.35, stackH + 0.04, 0.3),
      new THREE.MeshStandardMaterial({
        color: 0xe0f2fe,
        transparent: true,
        opacity: 0.38,
        roughness: 0.08,
        metalness: 0.12,
      })
    );
    plasticWrap.position.y = stackH / 2 + 0.03;
    bg.add(plasticWrap);
    const knot = new THREE.Mesh(
      new THREE.ConeGeometry(0.07, 0.09, 10),
      new THREE.MeshStandardMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.52, roughness: 0.1 })
    );
    knot.position.y = stackH + 0.085;
    bg.add(knot);
    const ribbon = new THREE.Mesh(new THREE.TorusGeometry(0.042, 0.012, 8, 16), host.mat(0x0284c7, 0.35));
    ribbon.rotation.x = Math.PI / 2;
    ribbon.position.y = stackH + 0.055;
    bg.add(ribbon);
    host.addBox(0.14, 0.008, 0.09, 0, stackH + 0.052, 0.04, host.mat(0xffffff, 0.5), bg);
    host.addBox(0.11, 0.01, 0.02, 0, stackH + 0.054, 0.025, host.mat(0x0284c7, 0.4), bg);
    host.addBox(0.09, 0.01, 0.015, 0, stackH + 0.054, 0.055, host.mat(0x16a34a, 0.4), bg);
    // Only opaque parts with matching material and shadow flags share a draw.
    batchBuildingParts(bg);
    return bg;
  }

  const tub = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.175, 0.23, 14), host.mat(0xd97706, 0.68));
  tub.position.y = 0.115;
  bg.add(tub);
  for (const wy of [0.07, 0.15]) {
    const band = new THREE.Mesh(new THREE.TorusGeometry(0.2 + wy * 0.18, 0.009, 6, 16), host.mat(0xb45309, 0.72));
    band.rotation.x = Math.PI / 2;
    band.position.y = wy;
    bg.add(band);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(0.238, 0.018, 8, 18), host.mat(0xb45309, 0.55));
  rim.rotation.x = Math.PI / 2;
  rim.position.y = 0.23;
  bg.add(rim);
  for (const sx of [-0.24, 0.24]) {
    host.addBox(0.032, 0.052, 0.095, sx, 0.23, 0, host.mat(0xfef3c7, 0.6), bg);
  }

  for (let i = 0; i < count; i++) {
    const messyGrp = new THREE.Group();
    const col = DIRTY_PALETTE[i % DIRTY_PALETTE.length];
    const clothMat = host.mat(col, 0.92);
    const lump = new THREE.Mesh(new THREE.SphereGeometry(0.115, 10, 8), clothMat);
    lump.scale.set(1.32, 0.52, 1.15);
    messyGrp.add(lump);
    const sleeve = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.032, 0.14), clothMat);
    sleeve.position.set(i % 2 === 0 ? 0.12 : -0.12, -0.015, 0.07);
    sleeve.rotation.set(0.35, i % 2 === 0 ? -0.4 : 0.4, i % 2 === 0 ? -0.25 : 0.25);
    messyGrp.add(sleeve);
    const stain = new THREE.Mesh(new THREE.CircleGeometry(0.032, 8), host.mat(0x78350f, 0.95));
    stain.rotation.x = -Math.PI / 2;
    stain.position.set(i % 2 === 0 ? -0.04 : 0.04, 0.062, 0.02);
    messyGrp.add(stain);

    messyGrp.position.set(i % 2 === 0 ? -0.035 : 0.035, 0.235 + i * 0.056, i % 2 === 0 ? 0.025 : -0.025);
    messyGrp.rotation.set(i % 2 === 0 ? 0.14 : -0.11, (i - 1) * 0.42, i % 2 === 0 ? -0.12 : 0.12);
    bg.add(messyGrp);
  }
  batchBuildingParts(bg);
  return bg;
}
