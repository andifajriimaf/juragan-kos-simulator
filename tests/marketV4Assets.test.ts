import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import {
  getMarketGroundY, getMarketShopAssetOffsetZ,
  MARKET_NORTH_SHOP_CENTER_Z, MARKET_SOUTH_SHOP_CENTER_Z,
  MARKET_SOUTH_SHOP_COLLIDER_FRONT_Z, MARKET_SOUTH_SHOP_COLLIDER_BACK_Z,
  MARKET_SOUTH_SIDEWALK_BACK_Z, MARKET_SOUTH_SELLER_Z, MARKET_SIDEWALK_TOP_Y,
} from '../src/world/sideZone/marketGround.ts';

const root = 'public/models/market-v4/';
const sellers = ['tarmi', 'ujang', 'harun', 'darma', 'lilis', 'wati', 'sinta'];
const visitors = ['rina', 'dedi', 'yati', 'ahong'];
const shops = [
  ['seed', -15.6, MARKET_NORTH_SHOP_CENTER_Z], ['fishing', -5.2, MARKET_NORTH_SHOP_CENTER_Z],
  ['furniture', 5.2, MARKET_NORTH_SHOP_CENTER_Z], ['electronics', 15.6, MARKET_NORTH_SHOP_CENTER_Z],
  ['sanitation', -11.5, MARKET_SOUTH_SHOP_CENTER_Z], ['decor_material', 0, MARKET_SOUTH_SHOP_CENTER_Z],
  ['pet', 11.5, MARKET_SOUTH_SHOP_CENTER_Z],
] as const;
interface GlbView { buffer: number; byteOffset?: number; byteLength: number; extensions?: {
  EXT_meshopt_compression?: { buffer: number; byteOffset: number; byteLength: number; byteStride: number; count: number; mode: string; filter: string };
}}
interface GlbJson {
  nodes: { name?: string }[];
  meshes: { primitives: { attributes: Record<string, number>; indices: number }[] }[];
  skins?: { joints: number[] }[];
  animations?: { name: string }[];
  materials: unknown[];
  accessors: { count: number; bufferView: number; componentType: number }[];
  bufferViews: GlbView[];
  extensionsRequired: string[];
}
function readGlb(name: string): { json: GlbJson; binary: Uint8Array; bytes: Uint8Array } {
  const bytes = Uint8Array.from(readFileSync(root + name + '.glb', 'latin1'), c => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const decoder = new TextDecoder();
  assert.equal(decoder.decode(bytes.subarray(0, 4)), 'glTF');
  assert.equal(view.getUint32(8, true), bytes.length);
  const length = view.getUint32(12, true);
  const json: GlbJson = JSON.parse(decoder.decode(bytes.subarray(20, 20 + length)));
  return { json, binary: bytes.subarray(28 + length), bytes };
}

test('V4 shop GLB decodes in actual Three.js loader and aligns with existing map', async () => {
  const { bytes, json } = readGlb('shops');
  assert.equal(json.meshes.length, 14);
  assert.equal(json.materials.length, 2);
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(bytes).buffer, '');
  for (const [id, x, z] of shops) {
    const mesh = scene.getObjectByName(id);
    assert.ok(mesh instanceof THREE.Mesh, id);
    const glow = scene.getObjectByName(id + '_glow');
    assert.ok(glow instanceof THREE.Mesh);
    const facing = z < 10 ? 1 : -1;
    const offset = getMarketShopAssetOffsetZ(z, facing);
    mesh.position.z += offset;
    glow.position.z += offset;
    const bounds = new THREE.Box3().setFromObject(mesh);
    assert.ok(Math.abs((bounds.min.x + bounds.max.x) / 2 - x) < 0.05, id + ' center X');
    assert.ok(bounds.min.z >= z - 2.7 && bounds.max.z <= z + 2.7, id + ' collision footprint');
    assert.ok(bounds.max.y > 4.5 && bounds.max.y < 5.2, id + ' roof height');
    if (facing === 1) {
      assert.equal(offset, 0, id + ' north row unchanged');
    } else {
      assert.ok(offset < 0, id + ' moves toward the sidewalk');
      assert.ok(bounds.min.z >= MARKET_SOUTH_SIDEWALK_BACK_Z - 0.001, id + ' leaves sidewalk clear');
      assert.ok(bounds.min.z < MARKET_SOUTH_SIDEWALK_BACK_Z + 0.15, id + ' reaches sidewalk');
      assert.ok(bounds.min.z >= MARKET_SOUTH_SHOP_COLLIDER_FRONT_Z, id + ' front solid');
      assert.ok(bounds.max.z <= MARKET_SOUTH_SHOP_COLLIDER_BACK_Z, id + ' back solid');
      assert.ok(MARKET_SOUTH_SELLER_Z + 0.28 < MARKET_SOUTH_SHOP_COLLIDER_FRONT_Z);
      assert.equal(getMarketGroundY(x, MARKET_SOUTH_SELLER_Z), MARKET_SIDEWALK_TOP_Y);
      assert.ok(MARKET_SOUTH_SELLER_Z - 0.28 > 15.25 + 0.28, id + ' keeps walking lane clear');
    }
  }
  assert.equal(MARKET_SOUTH_SELLER_Z, 17.35, 'seller stays at original position');
  assert.ok(bytes.length < 1_200_000);
});

test('11 V4 NPCs have one material each, V4 rig, Idle/Walk/Wave and compressed buffers decode', async () => {
  await MeshoptDecoder.ready;
  let totalBytes = 0, totalTriangles = 0;
  for (const name of [...sellers, ...visitors]) {
    const { json, binary, bytes } = readGlb(name);
    totalBytes += bytes.length;
    assert.deepEqual(json.animations?.map(a => a.name).sort(), ['Idle', 'Walk', 'Wave'], name);
    assert.equal(json.meshes.length, 1);
    assert.equal(json.meshes[0].primitives.length, 1);
    assert.equal(json.materials.length, 1);
    assert.equal(json.skins?.[0].joints.length, 15);
    const p = json.meshes[0].primitives[0];
    totalTriangles += json.accessors[p.indices].count / 3;
    assert.ok(json.extensionsRequired.includes('EXT_meshopt_compression'));
    for (const view of json.bufferViews) {
      const ext = view.extensions?.EXT_meshopt_compression;
      if (!ext) continue;
      assert.equal(ext.buffer, 0);
      assert.ok(ext.byteOffset + ext.byteLength <= binary.length);
      const decoded = new Uint8Array(ext.count * ext.byteStride);
      MeshoptDecoder.decodeGltfBuffer(decoded, ext.count, ext.byteStride,
        binary.subarray(ext.byteOffset, ext.byteOffset + ext.byteLength), ext.mode, ext.filter);
      assert.equal(decoded.length, view.byteLength);
    }
    assert.ok(bytes.length < 400_000);
  }
  assert.equal(totalTriangles, 251_250);
  assert.ok(totalBytes < 3_300_000, 'NPC download budget');
});
