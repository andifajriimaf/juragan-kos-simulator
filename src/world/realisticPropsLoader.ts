import { batchRoomFurniture } from './ownerHouseBatch';
import { ROAD_CENTER_Z } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { addPropContactShadow } from './buildingContactShadows';
import { buildSnowMounds } from './snowDeco';
import {
  COMMON_TREE_MODEL_URLS,
  PINE_TREE_MODEL_URL,
  commonTreeScaleVariation,
  loadKosTreeTemplates,
} from './naturePackTrees';

export interface RealisticPropsHost {
  readonly scene: THREE.Scene;
  readonly isMobileGpu: boolean;
  readonly acModelGroups: THREE.Group[];
  readonly basinModelGroups: THREE.Group[];
  readonly bedModelGroups: { group: THREE.Group; isLuxury: boolean }[];
  readonly chairModelGroups: THREE.Group[];
  readonly fanModelGroups: THREE.Group[];
  readonly lightSwitchMounts: THREE.Group[];
  readonly treeModelMounts: { group: THREE.Group; scale: number }[];
  readonly snowGroup: THREE.Group;
  readonly snowCoverGroup: THREE.Group;
  snowGeo: THREE.BufferGeometry | null;
  snowSpeeds: Float32Array | null;
  readonly roadTileMat: THREE.MeshStandardMaterial | null;
  bonsaiTemplate: THREE.Group | null;
  mapleTemplate: THREE.Group | null;
  refreshCustomPlantModels(): void;
}

/** Jeda antar-GLB agar decode mesh & upload tekstur tidak menumpuk di satu frame (anti-freeze awal). */
function yieldPropFrame(delayMs = 0): Promise<void> {
  return new Promise((resolve) => {
    const step = () => {
      if (typeof requestAnimationFrame === 'function') {
        requestAnimationFrame(() => resolve());
      } else {
        setTimeout(resolve, 0);
      }
    };
    if (delayMs > 0) {
      setTimeout(step, delayMs);
    } else {
      step();
    }
  });
}

async function runStaggeredPropQueue(
  tasks: { run: () => Promise<void>; delayMs?: number }[]
): Promise<void> {
  for (const task of tasks) {
    await yieldPropFrame(task.delayMs ?? 0);
    try {
      await task.run();
    } catch {
      // Abaikan GLB opsional yang gagal agar antrean aset lain tetap jalan.
    }
  }
}

/** Memuat aset GLB realistis secara berurutan (1 per jeda frame) agar awal game tidak freeze. */
export function loadRealisticPropsWorld(host: RealisticPropsHost): void {
  const loader = createGltfLoader();

  // Geometri salju dibuat sinkron (tanpa network) agar referensi snowGeo/snowCoverGroup selalu siap.
  buildSnowfall(host);
  buildSnowMounds(host.snowCoverGroup);
  host.snowCoverGroup.visible = false;
  host.scene.add(host.snowCoverGroup);

  const firstDelay = host.isMobileGpu ? 80 : 20;
  const furnitureDelay = host.isMobileGpu ? 140 : 60;
  const secondaryDelay = host.isMobileGpu ? 320 : 120;
  const tasks: { run: () => Promise<void>; delayMs?: number }[] = [
    // Prioritas 1: eksterior yang langsung terlihat saat pemain mulai
    { run: () => loadHighwayRoadProp(host, loader), delayMs: firstDelay },
    { run: () => loadOakTreeProp(host, loader), delayMs: firstDelay },
    // Prioritas 2: furnitur kamar (diantrekan 1 per jeda frame; di HP jaraknya lebih renggang
    // supaya clone + upload tekstur GLB tidak menumpuk di frame berurutan)
    { run: () => loadBedProp(host, loader), delayMs: furnitureDelay },
    { run: () => loadEamesChairProp(host, loader), delayMs: furnitureDelay },
    { run: () => loadAcProp(host, loader), delayMs: furnitureDelay },
    { run: () => loadStandingFanProp(host, loader), delayMs: furnitureDelay },
    { run: () => loadLightSwitchProp(host, loader), delayMs: furnitureDelay },
    ...(!host.isMobileGpu ? [{ run: () => loadBasinProp(host, loader), delayMs: furnitureDelay }] : []),
    // Prioritas 3: prop pinggiran/opsional & musiman dimuat paling akhir
    { run: () => loadSnowPineProp(host, loader), delayMs: secondaryDelay },
    { run: () => loadBonsaiProp(host, loader), delayMs: secondaryDelay },
    { run: () => loadMapleProp(host, loader), delayMs: secondaryDelay },
  ];

  // Lazy-load (#4): tunda aset non-awal sampai browser idle / setelah frame awal agar boot & intro mulus.
  const start = () => { void runStaggeredPropQueue(tasks); };
  const ric = (globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (typeof ric === 'function') ric(start, { timeout: host.isMobileGpu ? 2800 : 1500 });
  else setTimeout(start, host.isMobileGpu ? 1800 : 900);
}

async function loadAcProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 1. Realistic Air Conditioner (.glb) centered & scaled cleanly inside every room's AC slot
  const gltf = await loader.loadAsync('./models/props/ac.glb?v=3');
  const tpl = gltf.scene;
  if (!gltf.animations.length) batchRoomFurniture(tpl);
  const b = new THREE.Box3().setFromObject(tpl);
  const sz = b.getSize(new THREE.Vector3());
  const ctr = b.getCenter(new THREE.Vector3());
  const maxDim = Math.max(sz.x, sz.z, 0.01);
  const sc = 1.1 / maxDim;
  const needsRotY = sz.z > sz.x;
  for (const mount of host.acModelGroups) {
    const holder = new THREE.Group();
    const clone = tpl.clone(true);
    clone.position.set(-ctr.x, -ctr.y, -ctr.z);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    holder.add(clone);
    holder.scale.setScalar(sc);
    if (needsRotY) holder.rotation.y = Math.PI / 2;
    mount.add(holder);
  }
}

async function loadBasinProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 2. Realistic Porcelain Basin (.glb) mounted on every room's bathroom vanity (desktop only; mobile keeps lightweight built-in basin to save 2.4MB x 12 rooms VRAM)
  if (host.isMobileGpu) return;
  const gltf = await loader.loadAsync('./models/props/basin.glb?v=4');
  const tpl = gltf.scene;
  if (!gltf.animations.length) batchRoomFurniture(tpl);
  const b = new THREE.Box3().setFromObject(tpl);
  const sz = b.getSize(new THREE.Vector3());
  const ctr = b.getCenter(new THREE.Vector3());
  const sc = 0.64 / Math.max(sz.x, sz.z, 0.01);
  for (const mount of host.basinModelGroups) {
    const holder = new THREE.Group();
    const clone = tpl.clone(true);
    clone.position.set(-ctr.x, -b.min.y, -ctr.z);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    holder.add(clone);
    holder.scale.setScalar(sc);
    mount.add(holder);
  }
}

async function loadEamesChairProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 3. Realistic Eames Chair (.glb) mounted on every room's study desk
  const gltf = await loader.loadAsync('./models/props/chair_eames.glb?v=4');
  const tpl = gltf.scene;
  for (const mount of host.chairModelGroups) {
    const clone = tpl.clone(true);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = true;
      }
    });
    mount.add(clone);
  }
}

async function loadOakTreeProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4. Pohon biasa (Quaternius nature-pack CommonTree) dipasang di mount pohon kos & jalan.
  // Template dimuat sekali (dibagi dengan Pasar & Kebun/Danau) supaya tekstur 2048px tidak
  // di-upload ulang per varian.
  const templates = await loadKosTreeTemplates(loader);
  const variantTemplates = new Map<string, THREE.Group>();
  for (let i = 0; i < COMMON_TREE_MODEL_URLS.length; i++) {
    const template = templates.common[i];
    if (template) variantTemplates.set(COMMON_TREE_MODEL_URLS[i], template);
  }
  if (variantTemplates.size === 0) return;

  host.treeModelMounts.forEach((mount, mountIdx) => {
    const url = COMMON_TREE_MODEL_URLS[mountIdx % COMMON_TREE_MODEL_URLS.length];
    const normalizedTpl = variantTemplates.get(url);
    if (!normalizedTpl) return;
    mount.group.clear();
    const clone = normalizedTpl.clone(true);
    const scaleVar = commonTreeScaleVariation(mountIdx);
    clone.scale.setScalar(mount.scale * scaleVar);
    clone.rotation.y = (mountIdx * 1.7) % (Math.PI * 2);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    mount.group.add(clone);
    // Pangkal pohon GLB juga diberi bayangan kontak lembut (group.clear di atas menghapus decal awal).
    addPropContactShadow(mount.group, 0, 0, 0.95 * mount.scale);
  });
}

async function loadBedProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4b. Realistic 3D Bed (.glb) mounted on every room's bed & luxury bed slots
  const gltf = await loader.loadAsync('./models/props/bed.glb?v=4');
  const tpl = gltf.scene;
  if (!gltf.animations.length) batchRoomFurniture(tpl);
  for (const entry of host.bedModelGroups) {
    entry.group.clear();
    const clone = tpl.clone(true);
    // Scale neatly to room bed footprint (luxury springbed slightly wider & plusher)
    clone.scale.set(entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.04 : 1.0);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = true;
        if (entry.isLuxury && c.name === 'Plane001' && c.material instanceof THREE.MeshStandardMaterial) {
          const luxMat = c.material.clone();
          luxMat.map = null;
          luxMat.color.setHex(0xe11d48);
          luxMat.needsUpdate = true;
          c.material = luxMat;
        }
      }
    });
    entry.group.add(clone);
  }
}

async function loadBonsaiProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4c. Ornamental Bonsai (.glb) template for free player placement from Toko Online
  const gltf = await loader.loadAsync('./models/props/bonsai.glb?v=3');
  host.bonsaiTemplate = gltf.scene;
  host.refreshCustomPlantModels();
}

async function loadMapleProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4d. Ornamental Japanese Maple (.glb) template for free player placement from Toko Online
  const gltf = await loader.loadAsync('./models/props/japanese_maple.glb?v=3');
  host.mapleTemplate = gltf.scene;
  host.refreshCustomPlantModels();
}

async function loadLightSwitchProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4e. Wall Light Switch (.glb) mounted beside every room's door (normalized to original 0.13m height)
  const gltf = await loader.loadAsync('./models/props/light_switch.glb?v=3');
  const tpl = gltf.scene;
  const b = new THREE.Box3().setFromObject(tpl);
  const sz = b.getSize(new THREE.Vector3());
  const ctr = b.getCenter(new THREE.Vector3());
  const sc = 0.13 / Math.max(sz.x, sz.y, 0.01);
  for (const mount of host.lightSwitchMounts) {
    // Keep the invisible raycast hitbox mesh intact while replacing any old visual children
    for (let i = mount.children.length - 1; i >= 0; i--) {
      const ch = mount.children[i];
      if (ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshBasicMaterial && !ch.material.visible) {
        continue;
      }
      mount.remove(ch);
    }
    const holder = new THREE.Group();
    const clone = tpl.clone(true);
    clone.position.set(-ctr.x, -ctr.y, -ctr.z);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = true;
      }
    });
    holder.add(clone);
    holder.scale.setScalar(sc);
    mount.add(holder);
  }
}

async function loadStandingFanProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4f. Realistic 3D Standing Fan (.glb) mounted on every room's fan slot (facing bed/center)
  const gltf = await loader.loadAsync('./models/props/fan_room.glb?v=4');
  const tpl = gltf.scene;
  for (const fg of host.fanModelGroups) {
    fg.clear();
    const clone = tpl.clone(true);
    clone.scale.setScalar(1.0);
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = true;
      }
    });
    fg.add(clone);
  }

  // (Removed broken roof_tile.glb instanced overlay whose raw un-transformed grey mesh clipped over the terracotta roof)
}

function buildSnowfall(host: RealisticPropsHost): void {
  // 4h. Winter Snow Season (Musim Salju): falling snowflakes + snow lawn blanket + Snowy Pine Trees (.glb)
  {
    const flakeCount = host.isMobileGpu ? 280 : 650;
    const positions = new Float32Array(flakeCount * 3);
    const speeds = new Float32Array(flakeCount);
    for (let i = 0; i < flakeCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 48;
      positions[i * 3 + 1] = 1 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
      speeds[i] = 1.1 + Math.random() * 1.4;
    }
    host.snowGeo = new THREE.BufferGeometry();
    host.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    host.snowSpeeds = speeds;
    // Soft radial snowflake sprite so snow looks gentle on high-DPR displays instead of harsh square dots
    const sc = document.createElement('canvas');
    sc.width = 32;
    sc.height = 32;
    const sctx = sc.getContext('2d')!;
    const sg = sctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    sg.addColorStop(0, 'rgba(255,255,255,1)');
    sg.addColorStop(0.55, 'rgba(241,245,249,0.75)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 32, 32);
    const snowSpriteTex = new THREE.CanvasTexture(sc);
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: snowSpriteTex,
      size: 0.3,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.04,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(host.snowGeo, snowMat);
    host.snowGroup.add(snowPoints);
    host.snowGroup.visible = false;
    host.scene.add(host.snowGroup);
  }
}

async function loadSnowPineProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  const templates = await loadKosTreeTemplates(loader);
  let tpl: THREE.Group;
  if (templates.pine) {
    tpl = templates.pine;
  } else {
    // Fallback bila cemara gagal dimuat oleh kit bersama (mis. jaringan putus sesaat).
    const gltf = await loader.loadAsync(PINE_TREE_MODEL_URL);
    tpl = gltf.scene;
  }
  // Placed strictly outside Blok A, Blok B, and all "TANAH DIJUAL" expansion lots
  const pineSpots: [number, number, number][] = [
    [-25.5, 3.6, 0.74],
    [-21.8, -12.2, 0.82],
    [39.2, 3.6, 0.76],
    [35.4, -12.2, 0.8],
    [-19.4, 20.8, 0.78],
    [23.5, 20.8, 0.82],
  ];
  for (const [px, pz, sc] of pineSpots) {
    const mount = new THREE.Group();
    mount.position.set(px, 0, pz);
    const clone = tpl.clone(true);
    clone.scale.setScalar(sc);
    clone.rotation.y = (px + pz) * 0.7;
    clone.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = true;
        c.receiveShadow = true;
        if (c.material instanceof THREE.MeshStandardMaterial) {
          c.material = c.material.clone();
          if ((c.material.name || '').toLowerCase().includes('snow_cap')) {
            c.visible = false;
          }
        }
      }
    });
    mount.add(clone);
    host.scene.add(mount);
    host.treeModelMounts.push({ group: mount, scale: sc });
  }
}

async function loadHighwayRoadProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): Promise<void> {
  // 4i. Highway Road 3D (.glb) tiled seamlessly along main street at FULL 7m asphalt width
  const gltf = await loader.loadAsync('./models/props/highway_road.glb');
  const tpl = gltf.scene;
  const segLen = 14.75;
  for (let i = -3; i <= 3; i++) {
    const seg = tpl.clone(true);
    seg.position.set(i * segLen, -0.015, ROAD_CENTER_Z);
    seg.traverse((c) => {
      if (c instanceof THREE.Mesh) {
        c.castShadow = false;
        c.receiveShadow = true;
        if (c.name === 'road' && host.roadTileMat) {
          c.material = host.roadTileMat;
        } else if (c.name === 'Cube' || c.name === 'Cube001') {
          // Built-in 12.8m grey slab in highway_road.glb protrudes 1.1m past the front fence into the yard;
          // hide it since environmentBuilder already provides warm sidewalks & black-white curbs.
          c.visible = false;
        }
      }
    });
    host.scene.add(seg);
  }
}

