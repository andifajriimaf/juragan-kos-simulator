import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import {
  getMarketGroundY, getMarketShopAssetOffsetZ, getMarketShopBoundsZ, getMarketShopCenterZ,
  getMarketShopFacing, getMarketShopPromoAnchorZ,
  MARKET_NORTH_SELLER_Z, MARKET_NORTH_SHOP_CENTER_Z, MARKET_NORTH_SHOP_COLLIDER_FRONT_OFFSET,
  MARKET_NORTH_SHOP_FACADE_Z, MARKET_NORTH_SIDEWALK_CENTER_Z, MARKET_NORTH_SIDEWALK_DEPTH,
  MARKET_SOUTH_SELLER_Z, MARKET_SOUTH_SHOP_CENTER_Z, MARKET_SOUTH_SHOP_COLLIDER_FRONT_OFFSET,
  MARKET_SOUTH_SHOP_FACADE_Z, MARKET_SOUTH_SIDEWALK_CENTER_Z, MARKET_SOUTH_SIDEWALK_DEPTH,
  MARKET_SIDEWALK_TOP_Y,
} from '../src/world/sideZone/marketGround.ts';

const root = 'public/models/market-v4/';
const sellers = ['tarmi', 'ujang', 'harun', 'darma', 'lilis', 'wati', 'sinta'];
const visitors = ['rina', 'dedi', 'yati', 'ahong'];
const shops = [
  ['seed', -15.6], ['fishing', -5.2],
  ['furniture', 5.2], ['electronics', 15.6],
  ['sanitation', -11.5], ['decor_material', 0], ['pet', 11.5],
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
  for (const [id, x] of shops) {
    const mesh = scene.getObjectByName(id);
    assert.ok(mesh instanceof THREE.Mesh, id);
    const glow = scene.getObjectByName(id + '_glow');
    assert.ok(glow instanceof THREE.Mesh);
    const offset = getMarketShopAssetOffsetZ(id);
    mesh.position.z += offset;
    glow.position.z += offset;
    const bounds = new THREE.Box3().setFromObject(mesh);
    assert.ok(Math.abs((bounds.min.x + bounds.max.x) / 2 - x) < 0.05, id + ' center X');
    assert.ok(bounds.max.y > 4.5 && bounds.max.y < 5.2, id + ' roof height');
    const facing = getMarketShopFacing(id);
    if (facing === 1) {
      assert.ok(Math.abs(bounds.max.z - MARKET_NORTH_SHOP_FACADE_Z) < 0.01, id + ' aligns with north sidewalk');
      assert.ok(bounds.max.z <= MARKET_NORTH_SHOP_FACADE_Z + 0.01, id + ' stays off north sidewalk');
    } else {
      assert.ok(Math.abs(bounds.min.z - MARKET_SOUTH_SHOP_FACADE_Z) < 0.01, id + ' aligns with south sidewalk');
      assert.ok(bounds.min.z >= MARKET_SOUTH_SHOP_FACADE_Z - 0.01, id + ' stays off south sidewalk');
    }
    const footprint = getMarketShopBoundsZ(id);
    assert.ok(bounds.min.z >= footprint.minZ - 0.01 && bounds.max.z <= footprint.maxZ + 0.01, id + ' solid footprint');
    const center = getMarketShopCenterZ(id);
    assert.ok(center > bounds.min.z && center < bounds.max.z, id + ' roof center inside mesh');
    const promo = getMarketShopPromoAnchorZ(id);
    assert.ok(promo > bounds.min.z && promo < bounds.max.z, id + ' promo anchor inside mesh');
  }
  assert.equal(MARKET_NORTH_SHOP_FACADE_Z, MARKET_NORTH_SIDEWALK_CENTER_Z - MARKET_NORTH_SIDEWALK_DEPTH / 2);
  assert.equal(MARKET_SOUTH_SHOP_FACADE_Z, MARKET_SOUTH_SIDEWALK_CENTER_Z + MARKET_SOUTH_SIDEWALK_DEPTH / 2);
  assert.ok(Math.abs(MARKET_NORTH_SHOP_CENTER_Z + MARKET_NORTH_SHOP_COLLIDER_FRONT_OFFSET - MARKET_NORTH_SHOP_FACADE_Z) < 1e-9);
  assert.ok(Math.abs(MARKET_SOUTH_SHOP_CENTER_Z - MARKET_SOUTH_SHOP_COLLIDER_FRONT_OFFSET - MARKET_SOUTH_SHOP_FACADE_Z) < 1e-9);
  assert.equal(getMarketGroundY(-13.4, MARKET_NORTH_SELLER_Z), MARKET_SIDEWALK_TOP_Y);
  assert.equal(getMarketGroundY(-12.7, MARKET_SOUTH_SELLER_Z), MARKET_SIDEWALK_TOP_Y);
  assert.ok(MARKET_NORTH_SELLER_Z - 0.28 > MARKET_NORTH_SHOP_FACADE_Z, 'north sellers in front of shops');
  assert.ok(MARKET_NORTH_SELLER_Z + 0.28 < 6.9 - 0.28, 'north walking lane stays clear');
  assert.ok(MARKET_SOUTH_SELLER_Z + 0.28 < MARKET_SOUTH_SHOP_FACADE_Z, 'south sellers in front of shops');
  assert.ok(MARKET_SOUTH_SELLER_Z - 0.28 > 15.25 + 0.28, 'south walking lane stays clear');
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
