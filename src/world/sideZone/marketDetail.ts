import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { setMarketDetailLimit } from './marketScenery.ts';
import { prepareActorDetail } from '../characters/actorLod.ts';

type Entry = { vertices: number; original: number; reduced: number; bytes: Uint8Array };
type Range = { start: number; count: number };
const ranges = new WeakMap<THREE.BufferGeometry, Range>();
const PACK = './models/lod/market-detail-v1.bin';
const MAX_WAIT_MS = 450;
const ACTOR_DISTANCE = 18;
const RETURN_FACTOR = 0.9;
let ready: Promise<void> | undefined;
let deadline: Promise<void> | undefined;
let entries = new Map<string, Entry>();

// The old mesh remains usable even if the optional data is stale or unavailable.
export function readMarketDetail(data: ArrayBuffer) {
  const view = new DataView(data);
  const names = new TextDecoder();
  const parts = new Map<string, Entry>();
  let offset = 0;
  while (offset < data.byteLength) {
    const length = view.getUint32(offset, true);
    const vertices = view.getUint32(offset+4, true);
    const original = view.getUint32(offset+8, true);
    const reduced = view.getUint32(offset+12, true);
    const size = view.getUint32(offset+16, true);
    offset += 20;
    const name = names.decode(new Uint8Array(data, offset, length));
    offset += length;
    if (!name || parts.has(name) || !size || vertices > 65536 || reduced % 3 ||
        !reduced || reduced >= original || reduced > 196608) throw Error('Invalid market detail');
    parts.set(name, { vertices, original, reduced, bytes: new Uint8Array(data, offset, size) });
    offset += size;
  }
  return parts;
}

// Start alongside the zone build. The grace period starts only when a GLB
// is actually ready to mount, never while the main thread is building the map.
export function warmMarketDetail() {
  if (ready) return ready;
  deadline = undefined;
  const abort = new AbortController();
  const timeout = setTimeout(() => abort.abort(), 10000);
  ready = Promise.all([fetch(PACK, { signal: abort.signal }).then(response => {
    if (!response.ok) throw Error('Market detail unavailable');
    return response.arrayBuffer();
  }), MeshoptDecoder.ready]).then(([data]) => {
    entries = readMarketDetail(data);
  }).catch(() => {
    // Keep stock indices. The next zone build can retry a failed download.
    ready = undefined;
  }).finally(() => clearTimeout(timeout));
  return ready;
}

export function waitMarketDetail() {
  if (!ready || entries.size) return;
  if (!deadline) {
    let timeout: ReturnType<typeof setTimeout>;
    deadline = Promise.race([ready, new Promise<void>(resolve => {
      timeout = setTimeout(resolve, MAX_WAIT_MS);
    })]).finally(() => clearTimeout(timeout));
  }
  return deadline;
}

export function decodeMarketPart(part: Entry | undefined, geometry: THREE.BufferGeometry) {
  if (!part || part.vertices !== geometry.attributes.position.count || part.original !== Math.min(geometry.drawRange.count, geometry.index?.count ?? 0)) return;
  try {
    const ids = new Uint16Array(part.reduced);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(ids.buffer), ids.length, 2, part.bytes);
    for (const id of ids) if (id >= part.vertices) return;
    return ids;
  } catch {
    return;
  }
}

// Append BEFORE first upload. One owned GPU index buffer, no alternate meshes,
// material copies or disposal paths. Picking always sees the original range.
function appendMarketRange(geometry: THREE.BufferGeometry, ids: Uint16Array) {
  const index = geometry.index;
  if (!index || ids.length >= index.count || ranges.has(geometry)) return;
  const all = new Uint16Array(index.count + ids.length);
  all.set(index.array);
  all.set(ids, index.count);
  geometry.setIndex(new THREE.BufferAttribute(all, 1).setUsage(index.usage));
  geometry.setDrawRange(0, Math.min(geometry.drawRange.count, index.count));
  ranges.set(geometry, { start: index.count, count: ids.length });
}

function useMarketRange(geometry: THREE.BufferGeometry) {
  const range = ranges.get(geometry);
  if (range && range.count < geometry.drawRange.count) geometry.setDrawRange(range.start, range.count);
}

function distant(distance: number) {
  const center = new THREE.Vector3();
  const eye = new THREE.Vector3();
  let far = false;
  return (camera: THREE.Camera, target: THREE.Object3D, local?: THREE.Vector3) => {
    if (!(camera instanceof THREE.PerspectiveCamera) || camera instanceof THREE.ArrayCamera) return false;
    eye.setFromMatrixPosition(camera.matrixWorld);
    if (local) center.copy(local).applyMatrix4(target.matrixWorld);
    else center.setFromMatrixPosition(target.matrixWorld);
    const threshold = distance * camera.zoom * (far ? RETURN_FACTOR : 1);
    far = center.distanceToSquared(eye) > threshold * threshold;
    return far;
  };
}

export function installMarketActorDetail(mesh: THREE.SkinnedMesh, id: string, root: THREE.Group) {
  const ids = decodeMarketPart(entries.get(id), mesh.geometry);
  if (!ids) return;
  // Only extend the existing medium LOD. Close-up geometry is never altered.
  const source = mesh.geometry;
  prepareActorDetail.set(source, geo => {
    appendMarketRange(geo, ids);
    prepareActorDetail.delete(source);
  });
  const far = distant(ACTOR_DISTANCE);
  const before = mesh.onBeforeRender;
  mesh.onBeforeRender = function(renderer, scene, camera, geo, material, group) {
    before.call(this, renderer, scene, camera, geo, material, group);
    if (geo.drawRange.count && far(camera, root)) useMarketRange(geo);
  };
  mesh.onBeforeShadow = (_renderer, _object, _camera, _shadow, geo) => useMarketRange(geo);
  mesh.onAfterShadow = (_renderer, _object, _camera, _shadow, geo) => {
    const range = ranges.get(geo);
    if (range) geo.setDrawRange(0, range.start);
  };
}

export function installMarketRigidDetail(mesh: THREE.Mesh, id: string, distance: number) {
  const geo = mesh.geometry;
  const ids = decodeMarketPart(entries.get(id), geo);
  if (!ids || geo.groups.length || geo.userData.shared) return;
  appendMarketRange(geo, ids);
  const full = geo.drawRange.count;
  const range = ranges.get(geo);
  if (!range) return;
  geo.computeBoundingBox();
  const center = geo.boundingBox?.getCenter(new THREE.Vector3());
  const far = distant(distance);
  const before = mesh.onBeforeRender;
  const after = mesh.onAfterRender;
  mesh.onBeforeRender = function(renderer, scene, camera, geometry, material, group) {
    const distantView = !material.transparent && far(camera, mesh, center);
    setMarketDetailLimit(mesh, distantView ? range : undefined);
    before.call(this, renderer, scene, camera, geometry, material, group);
    if (distantView) useMarketRange(geo);
  };
  mesh.onAfterRender = function(renderer, scene, camera, geometry, material, group) {
    after.call(this, renderer, scene, camera, geometry, material, group);
    geo.setDrawRange(0, full);
  };
}
