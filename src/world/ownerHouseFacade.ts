import * as THREE from 'three';
import type { OwnerHouseTier } from '../game/core/ownerHouseProgress';
import { batchOwnerHouseParts } from './ownerHouseBatch';
import { addBox } from './ownerRoomKit';
import { makeRoofTexture, makeWallTexture } from './stylized';
import { removeAndDispose } from './disposeObject';

export const OWNER_HOME_FACADE_NAME = 'ownerHomeFacade';
const ANNEX_NAME = 'ownerHomeFacadeAnnex';
const ORIGINAL_HALF_WIDTH = 3.3;
const FACADE_STEP = 1.2;

// Rumah asli menghadap jalan (-Z). Sayap baru berada di samping rumah, jauh di
// belakang batas trotoar, sehingga tidak mengubah gerbang maupun jalur NPC.
export function syncOwnerHouseFacade(scene: THREE.Scene, tier: OwnerHouseTier): void {
  const facade = scene.getObjectByName(OWNER_HOME_FACADE_NAME);
  if (!facade) return;
  const previous = facade.getObjectByName(ANNEX_NAME);
  if (previous?.userData.tier === tier) return;
  if (previous) removeAndDispose(facade, previous);
  if (tier === 1) return;

  const g = new THREE.Group();
  g.name = ANNEX_NAME;
  g.userData.tier = tier;
  const width = (tier - 1) * FACADE_STEP;
  const depth = 3.4;
  g.position.set(ORIGINAL_HALF_WIDTH + width / 2, 0, -0.5);
  const wall = new THREE.MeshStandardMaterial({ color: 0xfff7da, roughness: 0.86, map: makeWallTexture() });
  const roof = new THREE.MeshStandardMaterial({ color: 0xf3cdad, roughness: 0.76, map: makeRoofTexture(3, 2) });
  const trim = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.65 });
  const plinth = new THREE.MeshStandardMaterial({ color: 0x92502f, roughness: 0.85 });
  const glass = new THREE.MeshStandardMaterial({ color: 0x8bb292, roughness: 0.22, emissive: 0x6e5032, emissiveIntensity: 0.13 });
  addBox(g, width, 0.3, depth + 0.1, 0, 0.15, 0, plinth);
  addBox(g, width, 2.65, depth, 0, 1.625, 0, wall);
  addBox(g, width + 0.2, 0.14, depth + 0.25, 0, 3.0, 0, trim);
  const cap = new THREE.Mesh(new THREE.ConeGeometry(1, 0.8, 4), roof);
  cap.rotation.y = Math.PI / 4;
  // Scale the hip roof to the rectangular annex footprint.
  const wrapper = new THREE.Group();
  wrapper.scale.set((width + 0.35) / Math.SQRT2, 1, (depth + 0.35) / Math.SQRT2);
  wrapper.position.y = 3.43;
  cap.castShadow = true;
  cap.receiveShadow = true;
  wrapper.add(cap);
  g.add(wrapper);

  for (let i = 0; i < tier - 1; i++) {
    const x = -width / 2 + FACADE_STEP * (i + 0.5);
    addBox(g, 0.85, 1.13, 0.085, x, 1.65, depth / 2 + 0.04, trim);
    addBox(g, 0.73, 0.98, 0.06, x, 1.65, depth / 2 + 0.095, glass, false, false);
    addBox(g, 0.042, 0.99, 0.03, x, 1.65, depth / 2 + 0.14, trim, false, false);
    // Kisi jendela dan tudung kayu memakai material bersama.
    addBox(g, 0.75, 0.045, 0.03, x, 1.8, depth / 2 + 0.14, trim, false, false);
    addBox(g, 1.03, 0.085, 0.38, x, 2.32, depth / 2 + 0.14, plinth).rotation.x = 0.18;
    addBox(g, 0.92, 0.08, 0.18, x, 1.07, depth / 2 + 0.1, plinth);
  }
  batchOwnerHouseParts(g);
  facade.add(g);
}
