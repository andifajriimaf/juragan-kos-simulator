import { batchStaticFurniture } from './ownerHouseBatch';
import * as THREE from 'three';
import type { AABB } from './KosWorld';
import { makeCanvasTexture } from './kosUtils';
import { makeWoodTexture } from './stylized';
import { getPropTexture } from './propTextures';

export interface RoomVipExtrasHost {
  readonly isMobileGpu: boolean;
  readonly colliders: AABB[];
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

/** Membangun fitur eksklusif kamar VIP Blok B: Smart TV 65" + Credenza Marmer, LED Cove, & Bathtub Spa Oval. */
export function buildRoomVipExtrasGroup(
  host: RoomVipExtrasHost,
  cx: number,
  baseY: number,
  divZ: number,
  backZ: number,
  isVipB: boolean,
  parent: THREE.Object3D,
  floor: 1 | 2,
  addColliders: boolean
): void {
  if (!isVipB) return;

  const brushedMap = getPropTexture('brushedSteel');
  const marbleMap = getPropTexture('marble');
  const vipSlate = new THREE.MeshStandardMaterial({ color: 0x394a46, roughness: 0.25, metalness: 0.45, map: brushedMap });
  const vipGold = new THREE.MeshStandardMaterial({ color: 0xd89c56, roughness: 0.22, metalness: 0.88, map: brushedMap });
  const vipMarble = new THREE.MeshStandardMaterial({ color: 0xffefd9, roughness: 0.18, metalness: 0.08, map: marbleMap });
  const vipWalnut = host.mat(0xffffff, 0.52, makeWoodTexture('#bc7849', '#955633'));
  const vipLedWarm = new THREE.MeshStandardMaterial({
    color: 0xfef3c7,
    emissive: 0xfbbf24,
    emissiveIntensity: 1.1,
    roughness: 0.2,
  });

  // 1. Luxury 65" Smart TV + Marble Credenza & Soundbar on right bedroom wall
  const tvGroup = new THREE.Group();
  tvGroup.position.set(cx + 1.8, baseY + 0.16, -8.32);
  tvGroup.rotation.y = -Math.PI / 2;
  host.addBox(2.05, 2.35, 0.05, 0, 1.32, -0.02, vipWalnut, tvGroup, false, false);
  host.addBox(2.09, 0.03, 0.06, 0, 2.5, -0.01, vipGold, tvGroup, false, false);
  host.addBox(1.88, 1.08, 0.03, 0, 1.48, 0.02, vipLedWarm, tvGroup, false, false);
  host.addBox(1.78, 1.0, 0.05, 0, 1.48, 0.055, vipSlate, tvGroup);
  host.addBox(1.78, 0.025, 0.055, 0, 0.985, 0.058, vipGold, tvGroup, false, false);
  const tvTex = makeCanvasTexture(256, 144, (ctx, w, h) => {
    const g = ctx.createLinearGradient(0, 0, w, h);
    g.addColorStop(0, '#0f172a');
    g.addColorStop(0.5, '#1d4ed8');
    g.addColorStop(1, '#7c3aed');
    ctx.fillStyle = g;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(255,255,255,0.12)';
    ctx.beginPath();
    ctx.arc(w * 0.72, h * 0.35, 42, 0, Math.PI * 2);
    ctx.fill();
    ctx.fillStyle = '#fde68a';
    ctx.font = 'bold 20px sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('SMART TV 4K · VIP', w / 2, h / 2 - 4);
    ctx.fillStyle = '#e0f2fe';
    ctx.font = '12px sans-serif';
    ctx.fillText('Netflix · YouTube · Spotify', w / 2, h / 2 + 18);
  });
  const tvScreen = new THREE.Mesh(
    new THREE.PlaneGeometry(1.7, 0.92),
    new THREE.MeshBasicMaterial({ map: tvTex })
  );
  tvScreen.position.set(0, 1.48, 0.084);
  tvGroup.add(tvScreen);
  host.addBox(1.15, 0.075, 0.1, 0, 0.86, 0.08, vipSlate, tvGroup);
  host.addBox(1.9, 0.38, 0.38, 0, 0.44, 0.18, vipMarble, tvGroup);
  host.addBox(1.92, 0.035, 0.4, 0, 0.64, 0.18, vipGold, tvGroup, false, false);
  host.addBox(1.82, 0.025, 0.025, 0, 0.44, 0.38, vipGold, tvGroup, false, false);
  batchStaticFurniture(tvGroup);
  parent.add(tvGroup);
  if (addColliders) {
    host.colliders.push({
      minX: cx + 1.38,
      maxX: cx + 1.9,
      minZ: -9.28,
      maxZ: -7.36,
      floor,
      requireBlockB: true,
    });
  }

  // Warm ceiling cove LED accent strips in VIP bedroom
  host.addBox(3.5, 0.04, 0.05, cx, baseY + 3.04, divZ + 0.2, vipLedWarm, parent, false, false);
  host.addBox(3.5, 0.04, 0.05, cx, baseY + 3.04, -3.72, vipLedWarm, parent, false, false);

  // 2. Luxury Freestanding Oval White Bathtub + Gold Standing Faucet
  const tubGroup = new THREE.Group();
  const tubZ = backZ + 0.51;
  const tubX = cx + 0.92;
  tubGroup.position.set(tubX, baseY + 0.16, tubZ);
  const tubShell = new THREE.Mesh(new THREE.CylinderGeometry(0.44, 0.38, 0.56, 20), vipMarble);
  tubShell.scale.set(2.05, 1, 0.98);
  tubShell.position.set(0, 0.28, 0);
  tubShell.castShadow = true;
  tubShell.receiveShadow = true;
  tubGroup.add(tubShell);
  const tubRim = new THREE.Mesh(new THREE.TorusGeometry(0.42, 0.045, 5, 16), vipMarble);
  tubRim.rotation.x = Math.PI / 2;
  tubRim.scale.set(2.02, 0.96, 1);
  tubRim.position.set(0, 0.56, 0);
  tubGroup.add(tubRim);
  const tubWater = new THREE.Mesh(
    new THREE.CylinderGeometry(0.39, 0.39, 0.04, 20),
    new THREE.MeshPhysicalMaterial({
      color: 0x38bdf8,
      emissive: 0x0ea5e9,
      emissiveIntensity: 0.16,
      transparent: true,
      opacity: 0.78,
      roughness: 0.08,
      metalness: 0.1,
    })
  );
  tubWater.scale.set(1.94, 1, 0.9);
  tubWater.position.set(0, 0.44, 0);
  tubGroup.add(tubWater);
  const faucetBase = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 0.04, 12), vipGold);
  faucetBase.position.set(0.94, 0.02, -0.26);
  tubGroup.add(faucetBase);
  const faucetPole = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.024, 0.84, 10), vipGold);
  faucetPole.position.set(0.94, 0.44, -0.26);
  tubGroup.add(faucetPole);
  const faucetSpout = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.28, 10), vipGold);
  faucetSpout.rotation.z = Math.PI / 2.3;
  faucetSpout.position.set(0.82, 0.84, -0.22);
  tubGroup.add(faucetSpout);
  host.addBox(0.24, 0.03, 0.84, -0.22, 0.585, 0, vipWalnut, tubGroup);
  host.addBox(0.18, 0.08, 0.26, -0.22, 0.64, 0.18, vipMarble, tubGroup);
  const candle = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.09, 10), vipLedWarm);
  candle.position.set(-0.22, 0.645, -0.16);
  tubGroup.add(candle);
  batchStaticFurniture(tubGroup);
  parent.add(tubGroup);
  if (addColliders) {
    host.colliders.push({
      minX: tubX - 0.94,
      maxX: tubX + 0.94,
      minZ: tubZ - 0.48,
      maxZ: tubZ + 0.48,
      floor,
      requireBlockB: true,
    });
  }
}
