import { warungFurniture, PAN_X, PAN_Z } from './warungProps.ts';
import { prepareStall } from './kosStall.ts';
import type { KosShadowVolume } from './kosShadowVolume.ts';
import { DEWI_SPAWN_Z, southZ } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { removeAndDispose } from './disposeObject';
import { makeBadgeSprite, tagInteractable } from './kosUtils';
import { addPropContactShadow } from './buildingContactShadows';

export interface WarungTendaCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  floor?: 1 | 2;
}

export interface WarungTendaSyncHost {
  readonly scene: THREE.Scene;
  readonly shadowVolume?: KosShadowVolume;
  readonly warungTendaGroup: THREE.Group;
  readonly colliders: WarungTendaCollider[];
  readonly interactables: THREE.Object3D[];
  readonly isAndroidGpu: boolean;
  warungTendaBuilt: 'none' | 'open' | 'sign';
  buDewiRig: AnimatedFbxCharacter | null;
  removeInteractable(obj: THREE.Object3D): void;
  logAssetError(context: string, err: unknown): void;
}

export function syncWarungTendaVisuals(host: WarungTendaSyncHost): void {
  if (host.warungTendaBuilt === 'open') return;
  host.warungTendaBuilt = 'open';

  if (!host.warungTendaGroup.parent) {
    host.warungTendaGroup.position.set(4.7, 0.0, southZ(19.5));
    host.warungTendaGroup.rotation.y = Math.PI;
    host.scene.add(host.warungTendaGroup);
    host.colliders.push({ minX: 2.85, maxX: 6.55, minZ: southZ(18.25), maxZ: southZ(20.8), floor: 1 });
  }
  host.removeInteractable(host.warungTendaGroup);
  while (host.warungTendaGroup.children.length > 0) {
    removeAndDispose(host.warungTendaGroup, host.warungTendaGroup.children[0]);
  }

  const g = host.warungTendaGroup;
  // Bayangan kontak lembut di bawah tenda warung supaya tidak terlihat melayang.
  addPropContactShadow(g, 0, 0, 2.3);

  const gltfLoader = createGltfLoader();
  gltfLoader.load(
    './models/smooth/warung-pecel-lele.glb?v=3',
    (gltf) => {
      const model = gltf.scene;
      const box = new THREE.Box3().setFromObject(model);
      const sz = new THREE.Vector3();
      const ctr = new THREE.Vector3();
      box.getSize(sz);
      box.getCenter(ctr);
      const sc = sz.y > 0.01 ? 2.85 / sz.y : 1;
      model.scale.setScalar(sc);
      model.rotation.y = Math.PI;
      model.position.set(ctr.x * sc, -box.min.y * sc, ctr.z * sc);
      model.traverse((obj) => {
        // Steam, embers and Bu Dewi live outside this fixed GLB.
        obj.updateMatrix();
        obj.matrixAutoUpdate = false;
        if (obj instanceof THREE.Mesh) {
          obj.castShadow = true;
          obj.receiveShadow = true;
          const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
          for (const mat of mats) {
            const std = mat as THREE.MeshStandardMaterial;
            if (std && std.map) {
              // The side banner shares the front texture but faces the opposite UV direction.
              const { normal, uv } = obj.geometry.attributes;
              if (normal && uv) {
                for (let i = 0; i < uv.count; i++) {
                  if (Math.abs(normal.getX(i)) > 0.9) uv.setX(i, 1 - uv.getX(i));
                }
              }
              std.map.wrapS = THREE.RepeatWrapping;
              std.map.repeat.x = -1;
              std.map.offset.x = 1;
              std.map.needsUpdate = true;
            }
          }
        }
      });
      // This static export has an unused Walk clip. Bu Dewi, steam and
      // embers are separate actors outside the frozen model.
      prepareStall(model, host.shadowVolume);
      g.add(model);
    },
    undefined,
    (err) => host.logAssetError('Gagal memuat warung-pecel-lele.glb:', err)
  );

  const fittings = warungFurniture();
  fittings.rotation.y = Math.PI;
  fittings.position.copy(g.position);
  g.add(fittings);
  const bulb = new THREE.Mesh(
    new THREE.SphereGeometry(0.09, 10, 8),
    new THREE.MeshStandardMaterial({ color: 0xfef08a, emissive: 0xfacc15, emissiveIntensity: 1.8 })
  );
  bulb.position.set(0, 1.76, 0.25);
  g.add(bulb);

  const embers = new THREE.Mesh(
    new THREE.CylinderGeometry(.175,.18,.039,12),
    new THREE.MeshStandardMaterial({ color: 0xf97316, emissive: 0xea580c, emissiveIntensity: 1.5, roughness: 0.5 })
  );
  embers.position.set(g.position.x-PAN_X, .941, g.position.z-PAN_Z);
  embers.name = 'warung_embers';
  g.add(embers);

  // Pool 5 puff uap masakan hangat di atas wajan Warung Bu Dewi (zero-alloc saat animasi di KosWorld)
  const steamGroup = new THREE.Group();
  steamGroup.name = 'warung_cooking_steam';
  steamGroup.position.set(embers.position.x, 1.09, embers.position.z);
  steamGroup.visible = false;
  const steamGeo = new THREE.SphereGeometry(0.1, 7, 6);
  for (let si = 0; si < 5; si++) {
    const puff = new THREE.Mesh(
      steamGeo,
      new THREE.MeshBasicMaterial({
        color: 0xf8fafc,
        transparent: true,
        opacity: 0.26,
        depthWrite: false,
      })
    );
    puff.position.set((si - 2) * 0.05, si * 0.18, (si % 2 === 0 ? 1 : -1) * 0.04);
    puff.userData.phase = si * 1.25;
    steamGroup.add(puff);
  }
  g.add(steamGroup);

  const buDewi = new THREE.Group();
  buDewi.name = 'bu_dewi_npc';
  buDewi.position.set(0.1, 0, -0.35);
  const buBadge = makeBadgeSprite('BU DEWI', '#ea580c');
  buBadge.scale.set(0.62, 0.62, 1);
  buBadge.position.set(0, 2.05, 0);
  buDewi.add(buBadge);
  g.add(buDewi);

  quaterniusChars
    .createKosNpc({
      gender: 'female',
      outfitStyle: 'batik',
      accessory: 'none',
      skinColor: 0xdba882,
      hairColor: 0x1c1917,
      shirtColor: 0x0f766e,
      pantsColor: 0x1e293b,
      customGlbUrl: './models/smooth/bu-dewi.glb',
      customGlbHeight: 1.62,
    })
    .then((rig) => {
      rig.setWalking(false);
      host.buDewiRig = rig;
      // Bu Dewi lives in world space (not parented to the stall) so she can walk in
      // from the sidewalk at opening and walk home at closing (KosWorld.updateBuDewiWalk).
      // Her badge rides along; she starts at the east sidewalk spawn, hidden until 17:00.
      rig.group.add(buBadge);
      buBadge.position.set(0, 2.05, 0);
      rig.group.position.set(14.5, 0.13, DEWI_SPAWN_Z);
      rig.group.visible = false;
      host.scene.add(rig.group);
    })
    .catch((err) => host.logAssetError('Gagal memuat bu-dewi.glb:', err));

  const closedBadge = makeBadgeSprite('Buka 17.00 - 03.00', '#21533f');
  closedBadge.name = 'warung_closed_badge';
  closedBadge.scale.set(1.22, 0.39, 1);
  closedBadge.position.set(0.48, 0.61, 1.31);
  closedBadge.visible = false;
  g.add(closedBadge);

  tagInteractable(g, {
    id: 'warung_tenda',
    kind: 'warung_tenda',
    label: 'Warung Pecel Bu Dewi (Buka 17:00–03:00)',
  });
  host.interactables.push(g);
}
