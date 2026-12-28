import { installMarketVisibility } from './marketVisibility.ts';
import { setMarketRigBounds } from './marketRigBounds.ts';
// Approved cozy V4 assets are scoped to the market. Keep the original scene's
// gameplay, collisions, hours, traffic and weather; only replace shop visuals.
import * as THREE from 'three';
import type { MarketShopId } from '../../types';
import { getMarketShopAssetOffsetZ, getMarketShopCenterZ, getMarketShopFacing } from './marketGround';
import { createGltfLoader } from '../gltfLoader';
import { disposeObject3D, registerOwnedGltfTextures } from '../disposeObject';
import { createRiggedGlbNpc } from '../characters/riggedNpc';
import { attachContactShadow } from '../characters/contactShadow';
import type { AnimatedFbxCharacter } from '../characters/types';

// Raycaster still intersects this proxy. Suppress its colourless GPU draw
// without changing the shared hitbox material used in other zones.
const pickOnly = new THREE.MeshBasicMaterial({ visible: false, colorWrite: false, depthWrite: false });
pickOnly.userData.shared = true;

const ASSET_ROOT = './models/market-v4/';
const COZY_VISITORS_BATCH_7 = new Set(['rina', 'dedi', 'yati', 'ahong']);
const COZY_SELLERS_BATCH_8 = new Set(['tarmi', 'ujang', 'harun', 'darma', 'lilis', 'wati', 'sinta']);
const MARKET_SHOP_NOTICE_OFFSET_Z = 2.7;

/** URL GLB satu NPC Pasar V4 (dipakai model dunia & potret dialognya). */
export function marketV4NpcUrl(asset: string): string {
  const url = `${ASSET_ROOT}${asset}.glb`;
  if (COZY_SELLERS_BATCH_8.has(asset)) return `${url}?v=cozy-pedagang-8`;
  return COZY_VISITORS_BATCH_7.has(asset) ? `${url}?v=cozy-pengunjung-7` : url;
}

const SHOP_IDS: readonly MarketShopId[] = [
  'seed', 'fishing', 'furniture', 'electronics', 'sanitation', 'decor_material', 'pet',
];

export interface MarketV4Npc {
  rig: AnimatedFbxCharacter;
  release(): void;
}

/** The unique NPC templates belong to the zone, not the global character cache. */
function disposeNpcTemplate(scene: THREE.Object3D): void {
  const geometry = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();
  const textures = new Set<THREE.Texture>();
  const skeletons = new Set<THREE.Skeleton>();
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!obj.geometry.userData.shared) geometry.add(obj.geometry);
    if (obj instanceof THREE.SkinnedMesh) skeletons.add(obj.skeleton);
    for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) {
      if (mat.userData.shared) continue;
      materials.add(mat);
      if (mat instanceof THREE.MeshStandardMaterial) {
        for (const tex of [mat.map, mat.normalMap, mat.roughnessMap, mat.metalnessMap, mat.emissiveMap, mat.aoMap]) {
          if (tex && !tex.userData.shared) textures.add(tex);
        }
      }
    }
  });
  for (const s of skeletons) s.dispose();
  for (const mat of materials) mat.dispose();
  for (const geo of geometry) geo.dispose();
  for (const tex of textures) {
    tex.dispose();
    // GLTFLoader can decode PNGs to ImageBitmap. This texture is not shared.
    if (typeof ImageBitmap !== 'undefined' && tex.image instanceof ImageBitmap) tex.image.close();
  }
}

export async function loadMarketV4Npc(asset: string, height: number): Promise<MarketV4Npc> {
  const gltf = await createGltfLoader().loadAsync(marketV4NpcUrl(asset));
  try {
    if (!gltf.animations.some((clip) => clip.name.toLowerCase() === 'idle') ||
        !gltf.animations.some((clip) => clip.name.toLowerCase() === 'walk')) throw new Error('Market NPC missing animation');
    const rig = createRiggedGlbNpc({ scene: gltf.scene, clips: gltf.animations }, height, undefined, true);
    setMarketRigBounds(rig.group, height);
    rig.group.traverse(part => {
      if (part instanceof THREE.SkinnedMesh) installMarketVisibility(part);
      else if (part instanceof THREE.Mesh && part.parent === rig.group &&
        part.material instanceof THREE.MeshBasicMaterial && !part.material.colorWrite &&
        !part.material.depthWrite && part.material.opacity === 0) part.material = pickOnly;
    });
    attachContactShadow(rig.group, 0.42, 0.42, 0.022);
    let released = false;
    return { rig, release() {
      if (released) return;
      released = true;
      rig.dispose?.();
      rig.group.removeFromParent();
      disposeObject3D(rig.group);
      disposeNpcTemplate(gltf.scene);
    } };
  } catch (err) {
    disposeNpcTemplate(gltf.scene);
    throw err;
  }
}

export interface LegacyMarketShop {
  shop: MarketShopId;
  group: THREE.Group;
  notice: THREE.Mesh;
}

interface ShopSwapHost {
  scene: THREE.Scene;
  shops: readonly LegacyMarketShop[];
  roofSnowCaps: THREE.Group;
  disposed(): boolean;
  onSwap(glow: readonly THREE.MeshStandardMaterial[], removed: ReadonlySet<THREE.Material>): void;
}

/** A single async file, 14 primitives. Fallback shop geometry remains until
 * the entire GLB is validated, avoiding an empty storefront on a slow network. */
export async function installMarketV4Shops(host: ShopSwapHost): Promise<boolean> {
  let model: THREE.Group;
  try {
    model = (await createGltfLoader().loadAsync(ASSET_ROOT + 'shops.glb')).scene;
  } catch {
    return false;
  }
  registerOwnedGltfTextures(model);
  const meshes = new Map<string, THREE.Mesh>();
  model.traverse((obj) => {
    if (obj instanceof THREE.Mesh) meshes.set(obj.name, obj);
  });
  if (host.disposed() || host.shops.length !== SHOP_IDS.length ||
      SHOP_IDS.some((id) => !meshes.has(id) || !meshes.has(id + '_glow'))) {
    disposeObject3D(model);
    return false;
  }
  const old = new THREE.Group();
  const glow = new Set<THREE.MeshStandardMaterial>();
  const removedMaterials = new Set<THREE.Material>();
  for (const entry of host.shops) {
    // Preserve the existing interactable sign and shared building contact shadow.
    for (const child of [...entry.group.children]) {
      if (child === entry.notice || child.name === '__buildingContactShadow') continue;
      old.add(child);
    }
    // The compressed fallback depth is only for the procedural shell.
    entry.group.scale.z = 1;
    const facing = getMarketShopFacing(entry.shop);
    const centerZ = getMarketShopCenterZ(entry.shop);
    // Asset vertices have the original world coordinates baked in; offset both primitives.
    const offsetZ = getMarketShopAssetOffsetZ(entry.shop);
    entry.notice.position.z =
      centerZ + facing * MARKET_SHOP_NOTICE_OFFSET_Z - entry.group.position.z;
    const shadow = entry.group.getObjectByName('__buildingContactShadow');
    if (shadow) shadow.position.z = centerZ - entry.group.position.z;
    for (const id of [entry.shop, entry.shop + '_glow']) {
      const mesh = meshes.get(id);
      if (!mesh) continue;
      mesh.position.z += offsetZ;
      // Approved storefronts never move after mounting; retain exact transforms.
      mesh.updateMatrix();
      mesh.matrixAutoUpdate = false;
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      if (id.endsWith('_glow') && mesh.material instanceof THREE.MeshStandardMaterial) {
        glow.add(mesh.material);
        mesh.material.userData.mutable = true;
      }
    }
  }
  // Old flat roof caps do not fit the new pitched roof. Keep the existing
  // weather toggle and substitute the two roof slopes per shop.
  for (const cap of [...host.roofSnowCaps.children]) old.add(cap);
  const snowGeo = new THREE.BoxGeometry(7.12, 0.06, 2.04);
  const snowMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.7 });
  for (const { shop, group } of host.shops) {
    const centerZ = getMarketShopCenterZ(shop);
    for (const side of [-1, 1]) {
      const cap = new THREE.Mesh(snowGeo, snowMat);
      cap.position.set(group.position.x, 4.72, centerZ + side * 0.91);
      cap.rotation.x = side * 0.28;
      host.roofSnowCaps.add(cap);
    }
  }
  old.traverse((obj) => {
    if (obj instanceof THREE.Mesh) for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) removedMaterials.add(mat);
  });
  model.name = 'marketV4Shops';
  host.scene.add(model);
  // Old storefront materials/geometries are only used by the discarded shops.
  // Shared decals/textures are explicitly protected by disposeObject3D.
  disposeObject3D(old);
  host.onSwap([...glow], removedMaterials);
  return true;
}
