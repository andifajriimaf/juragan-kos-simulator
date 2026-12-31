import type { MarketUmbrellas } from './marketUmbrellas.ts';
import { installMarketActorDetail, installMarketRigidDetail } from './marketDetail.ts';
import { installMarketVisibility, warmMarketWalls } from './marketVisibility.ts';
import { setMarketRigBounds } from './marketRigBounds.ts';
// Approved cozy V4 assets are scoped to the market. Keep the original scene's
// gameplay, collisions, hours, traffic and weather; only replace shop visuals.
import * as THREE from 'three';
import { prepareMarketOccluder } from './marketOcclusion.ts';
import type { MarketEntrance } from './marketEntrance';
import type { MarketShopId } from '../../types';
import { getMarketShopAssetOffsetZ, getMarketShopCenterZ } from './marketGround';
import { loadMarketModel } from './marketModels';
import { trimMarketMesh } from './marketScenery';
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

export async function loadMarketV4Npc(asset: string, height: number, createUmbrella: MarketUmbrellas['create']): Promise<MarketV4Npc> {
  const gltf = await loadMarketModel(marketV4NpcUrl(asset));
  try {
    if (!gltf.animations.some((clip) => clip.name.toLowerCase() === 'idle') ||
        !gltf.animations.some((clip) => clip.name.toLowerCase() === 'walk')) throw new Error('Market NPC missing animation');
    const rig = createRiggedGlbNpc({ modelUrl: marketV4NpcUrl(asset), scene: gltf.scene, clips: gltf.animations }, height, undefined, createUmbrella);
    setMarketRigBounds(rig.group, height);
    rig.group.traverse(part => {
      if (part instanceof THREE.SkinnedMesh) {
        installMarketVisibility(part);
        installMarketActorDetail(part, asset, rig.group);
      }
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

interface ShopSwapHost {
  scene: THREE.Scene;
  shops: readonly MarketEntrance[];
  roofSnowCaps: THREE.Group;
  disposed(): boolean;
  onSwap(glow: readonly THREE.MeshStandardMaterial[], removed: ReadonlySet<THREE.Material>, exterior: readonly THREE.MeshStandardMaterial[]): void;
}

/** A single async file, 14 primitives. Fallback shop geometry remains until
 * the entire GLB is validated, avoiding an empty storefront on a slow network. */
export async function installMarketV4Shops(host: ShopSwapHost): Promise<boolean> {
  let model: THREE.Group;
  try {
    model = (await loadMarketModel(ASSET_ROOT + 'shops.glb')).scene;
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
  const exterior = new Set<THREE.MeshStandardMaterial>();
  const removedMaterials = new Set<THREE.Material>();
  for (const entry of host.shops) {
    // Preserve the existing interactable sign and shared building contact shadow.
    for (const child of [...entry.group.children]) {
      if (child === entry.notice || child === entry.doorway || child.name === '__buildingContactShadow') continue;
      old.add(child);
    }
    // The compressed fallback depth is only for the procedural shell.
    entry.group.scale.z = 1;
    const centerZ = getMarketShopCenterZ(entry.shop);
    // Asset vertices have the original world coordinates baked in; offset both primitives.
    const offsetZ = getMarketShopAssetOffsetZ(entry.shop);
    entry.mountV4();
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
      const sections = trimMarketMesh(mesh);
      if (id === entry.shop) installMarketRigidDetail(mesh, id, 18);
      if (sections) prepareMarketOccluder(mesh, sections);
      if (id.endsWith('_glow') && mesh.material instanceof THREE.MeshStandardMaterial) {
        glow.add(mesh.material);
        mesh.material.userData.mutable = true;
      } else if (mesh.material instanceof THREE.MeshStandardMaterial) {
        mesh.material.userData.mutable = true;
        exterior.add(mesh.material);
      }
    }
  }
  old.traverse((obj) => {
    if (obj instanceof THREE.Mesh) for (const mat of Array.isArray(obj.material) ? obj.material : [obj.material]) removedMaterials.add(mat);
  });
  model.name = 'marketV4Shops';
  host.scene.add(model);
  warmMarketWalls(host.scene, model);
  // Old storefront materials/geometries are only used by the discarded shops.
  // Shared decals/textures are explicitly protected by disposeObject3D.
  disposeObject3D(old);
  host.onSwap([...glow], removedMaterials, [...exterior]);
  return true;
}
