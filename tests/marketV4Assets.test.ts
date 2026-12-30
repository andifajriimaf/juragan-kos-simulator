import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import * as THREE from 'three';
import { MarketEntrance, NOTICE_DEPTH } from '../src/world/sideZone/marketEntrance.ts';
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

test('papan tutup menempel pada tembok asli ketujuh ruko V4', async () => {
  const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
  const { scene } = await loader.parseAsync(Uint8Array.from(readGlb('shops').bytes).buffer, '');
  for (const [shop, x] of shops) {
    const wall = scene.getObjectByName(shop);
    assert.ok(wall instanceof THREE.Mesh);
    wall.position.z += getMarketShopAssetOffsetZ(shop);
    wall.updateMatrixWorld();
    const facing = getMarketShopFacing(shop);
    const group = new THREE.Group();
    group.position.set(x, 0, facing === 1 ? MARKET_NORTH_SHOP_CENTER_Z : MARKET_SOUTH_SHOP_CENTER_Z);
    const board = new THREE.Mesh();
    group.add(board);
    const entrance = new MarketEntrance(shop, group, board);
    entrance.sync(false, false);
    assert.equal(board.visible, false, 'tunggu bangunan selesai dimuat');
    entrance.mountV4();
    assert.ok(board.visible);
    const center = board.getWorldPosition(new THREE.Vector3());
    const ray = new THREE.Raycaster();
    for (const dx of [-0.57, 0, 0.57]) {
      for (const dy of [-0.24, 0, 0.24]) {
        ray.ray.origin.set(center.x + dx, center.y + dy, center.z + facing * 0.25);
        ray.ray.direction.set(0, 0, -facing);
        const hit = ray.intersectObject(wall)[0];
        assert.ok(hit && Math.abs(hit.distance - 0.25 - NOTICE_DEPTH / 2) < 0.001, shop);
      }
    }
  }
});

test('pedagang berjalan sampai di balik pintu sebelum papan tutup muncul', () => {
  for (const [shop, x] of shops) {
    const facing = getMarketShopFacing(shop);
    const group = new THREE.Group();
    group.position.x = x;
    const board = new THREE.Mesh();
    const entrance = new MarketEntrance(shop, group, board);
    entrance.mountV4();
    const actor = new THREE.Group();
    const startZ = facing === 1 ? MARKET_NORTH_SELLER_Z : MARKET_SOUTH_SELLER_Z;
    actor.position.set(x, MARKET_SIDEWALK_TOP_Y, startZ);
    actor.rotation.y = facing === 1 ? 0 : Math.PI;
    entrance.sync(false, true);
    let entered = false;
    let done = false;
    for (let i = 0; i < 240 && !done; i++) {
      assert.equal(board.visible, false);
      const previous = actor.position.clone();
      done = entrance.advance(actor, 1 / 30);
      assert.ok(actor.position.distanceTo(previous) < 0.06, shop + ' tidak teleport');
      if ((actor.position.z - entrance.doorway.position.z) * facing < 0 && !entered) {
        assert.ok(entrance.doorway.visible);
        assert.ok(Math.abs(actor.position.x - x + facing * 3) < 0.001, shop + ' masuk lewat pintu');
        entered = true;
      }
    }
    assert.ok(done && entered && board.visible && !entrance.doorway.visible, shop);
    entrance.sync(true, false);
    assert.ok(!board.visible && !entrance.closing);
  }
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
