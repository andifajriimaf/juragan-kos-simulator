import { KosTreeBatches } from './kosTreeBatches.ts';
import { ROAD_CENTER_Z } from '../game/core/streetLayout.ts';
import * as THREE from 'three';
import { cacheVegetationTransforms } from './vegetationTransforms';
import { createGltfLoader } from './gltfLoader';
import { addPropContactShadow } from './buildingContactShadows';
import {
  COMMON_TREE_MODEL_URLS,
  PINE_TREE_MODEL_URL,
  commonTreeScaleVariation,
  loadKosTreeTemplates,
} from './naturePackTrees';

export interface RealisticPropsHost {
  readonly scene: THREE.Scene;
  readonly isMobileGpu: boolean;
  readonly treeModelMounts: { group: THREE.Group; scale: number }[];
  readonly snowGroup: THREE.Group;
  readonly snowCoverGroup: THREE.Group;
  snowGeo: THREE.BufferGeometry | null;
  snowSpeeds: Float32Array | null;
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
export function loadRealisticPropsWorld(host: RealisticPropsHost): () => void {
  const trees = new KosTreeBatches(host.scene);
  const loader = createGltfLoader();

  // Muat langsung agar layar judul tidak menggambar puluhan mesh sementara per pohon.
  void loadOakTreeProp(host, loader, trees).catch((err) => console.warn('Pohon kos gagal dimuat', err));
  const secondaryDelay = host.isMobileGpu ? 320 : 120;
  const tasks: { run: () => Promise<void>; delayMs?: number }[] = [
    // Prioritas 3: prop pinggiran/opsional & musiman dimuat paling akhir
    { run: () => loadEvergreenPineProp(host, loader, trees), delayMs: secondaryDelay },
    { run: () => loadBonsaiProp(host, loader), delayMs: secondaryDelay },
    { run: () => loadMapleProp(host, loader), delayMs: secondaryDelay },
  ];

  // Lazy-load (#4): tunda aset non-awal sampai browser idle / setelah frame awal agar boot & intro mulus.
  const start = () => { void runStaggeredPropQueue(tasks); };
  const ric = (globalThis as unknown as { requestIdleCallback?: (cb: () => void, o?: { timeout: number }) => void }).requestIdleCallback;
  if (typeof ric === 'function') ric(start, { timeout: host.isMobileGpu ? 2800 : 1500 });
  else setTimeout(start, host.isMobileGpu ? 1800 : 900);
  return trees.dispose;
}

async function loadOakTreeProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>, trees: KosTreeBatches): Promise<void> {
  // Hanya mount permanen. Tanaman musiman dapat masuk saat model masih diunduh.
  const mounts = host.treeModelMounts.slice();
  const templates = await loadKosTreeTemplates(loader);
  const variantTemplates = new Map<string, THREE.Group>();
  for (let i = 0; i < COMMON_TREE_MODEL_URLS.length; i++) {
    const template = templates.common[i];
    if (template) variantTemplates.set(COMMON_TREE_MODEL_URLS[i], template);
  }
  if (variantTemplates.size === 0) return;

  const loaded: THREE.Group[] = [];
  mounts.forEach((mount, mountIdx) => {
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
        if (c.material instanceof THREE.MeshStandardMaterial) c.material = c.material.clone();
      }
    });
    cacheVegetationTransforms(clone, true);
    mount.group.add(clone);
    // Pangkal pohon GLB juga diberi bayangan kontak lembut (group.clear di atas menghapus decal awal).
    addPropContactShadow(mount.group, 0, 0, 0.95 * mount.scale);
    loaded.push(mount.group);
  });
  trees.add(loaded);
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

async function loadEvergreenPineProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>, trees: KosTreeBatches): Promise<void> {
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
  const loaded: THREE.Group[] = [];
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
    cacheVegetationTransforms(mount, true);
    host.scene.add(mount);
    host.treeModelMounts.push({ group: mount, scale: sc });
    loaded.push(mount);
  }
  trees.add(loaded);
}
