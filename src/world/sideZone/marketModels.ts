import { waitMarketDetail } from './marketDetail.ts';
import { DefaultLoadingManager } from 'three';
import { createGltfLoader } from '../gltfLoader';
import { polishGltfMaterials } from '../gltfMaterialPolish';

// Retain compressed bytes only. Every visit owns fresh skeletons, materials and
// geometry, so releasing an idle zone still frees all its GPU allocations.
const files = new Map<string, ArrayBuffer>();
const limit = 5 * 1024 * 1024;
let bytes = 0;

export async function loadMarketModel(url: string) {
  const manager = DefaultLoadingManager;
  const key = manager.resolveURL(url);
  manager.itemStart(key);
  try {
    let data = files.get(key);
    if (!data) {
      const response = await fetch(key);
      if (!response.ok) throw new Error('Market model unavailable: ' + response.status);
      data = await response.arrayBuffer();
    }
    const gltf = await createGltfLoader().parseAsync(data, url.slice(0, url.lastIndexOf('/') + 1));
    polishGltfMaterials(gltf.scene);
    if (!files.has(key) && data.byteLength <= limit) {
      while (bytes + data.byteLength > limit) {
        const first = files.keys().next().value!;
        bytes -= files.get(first)!.byteLength;
        files.delete(first);
      }
      files.set(key, data);
      bytes += data.byteLength;
    }
    await waitMarketDetail();
    return gltf;
  } catch (error) {
    manager.itemError(key);
    throw error;
  } finally {
    manager.itemEnd(key);
  }
}
