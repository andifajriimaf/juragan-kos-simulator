import * as THREE from 'three';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { poseBounds } from './poseBounds.ts';

// Three projects the LOD controller before the model. A scene may use this
// point to filter the current pose without walking the scene or touching picks.
export const actorViews = new WeakMap<THREE.Camera, (parts: ActorPart[], root: THREE.Object3D) => void>();

export class ActorPart {
  readonly mesh: THREE.SkinnedMesh;
  readonly measure: () => THREE.Box3;
  private light?: THREE.Frustum;
  private culled = false;
  private color = false;
  private bounds?: THREE.Box3;
  private original: THREE.SkinnedMesh['intersectsFrustum'];

  constructor(mesh: THREE.SkinnedMesh) {
    this.mesh = mesh;
    this.measure = poseBounds(mesh);
    this.original = mesh.intersectsFrustum;
  }

  // Three uses the light's own frustum for shadow draws. Keep the rig's
  // original test there, including rigs that opt out of sphere culling.
  private readonly shadowTest: THREE.SkinnedMesh['intersectsFrustum'] = view =>
    (view === this.light ? !this.bounds || view.intersectsBox(this.bounds) : this.color) &&
    (!this.culled || this.original.call(this.mesh, view));

  // The sun updates its planes after the color pass is collected. Only
  // test the pose against the live frustum at shadow submission time.
  filterShadow(light: THREE.Frustum, color: boolean, body?: THREE.Box3): void {
    if (this.light) return;
    this.bounds = body;
    this.color = color;
    this.light = light;
    this.culled = this.mesh.frustumCulled;
    this.original = this.mesh.intersectsFrustum;
    this.mesh.frustumCulled = true;
    this.mesh.intersectsFrustum = this.shadowTest;
  }

  restore(): void {
    if (!this.light) return;
    this.mesh.frustumCulled = this.culled;
    this.mesh.intersectsFrustum = this.original;
    this.bounds = undefined;
    this.light = undefined;
  }
}

type Geometry = THREE.BufferGeometry;
// Optional domain-specific range, installed before the distant buffer reaches WebGL.
export const prepareActorDetail = new WeakMap<Geometry, (far: Geometry) => void>();
type Detail = { far?: Geometry[]; pending?: Promise<void>; disposed: boolean };

// SkeletonUtils clones share the template's vertex buffers and distant indices.
const cache = new WeakMap<Geometry, Detail>();

function decode(data: ArrayBuffer, originals: Geometry[]): Geometry[] {
  const header = new DataView(data);
  let offset = 0;
  const indices = originals.map(geo => {
    const vertices = header.getUint32(offset, true);
    const count = header.getUint32(offset + 4, true);
    const reduced = header.getUint32(offset + 8, true);
    const bytes = header.getUint32(offset + 12, true);
    offset += 16;
    if (vertices !== geo.attributes.position.count || vertices > 65536 || count !== geo.index?.count ||
        !reduced || reduced > count || reduced % 3) throw new Error('Incompatible actor LOD');
    const compact = new Uint16Array(reduced);
    MeshoptDecoder.decodeIndexBuffer(new Uint8Array(compact.buffer), reduced, 2, new Uint8Array(data, offset, bytes));
    for (let i = 0; i < compact.length; i++) {
      if (compact[i] >= vertices) throw new Error('Invalid actor index');
    }
    offset += bytes;
    return compact;
  });
  if (offset !== data.byteLength) throw new Error('Unexpected actor LOD data');
  return originals.map((source, i) => {
    const geo = new THREE.BufferGeometry();
    for (const [name, attr] of Object.entries(source.attributes)) geo.setAttribute(name, attr);
    geo.setIndex(new THREE.BufferAttribute(indices[i], 1));
    prepareActorDetail.get(source)?.(geo);
    geo.boundingBox = source.boundingBox;
    geo.boundingSphere = source.boundingSphere;
    return geo;
  });
}

async function load(detail: Detail, near: Geometry[], path: string): Promise<void> {
  try {
    const response = await fetch(path, { priority: 'low' });
    if (!response.ok || detail.disposed) return;
    const [data] = await Promise.all([response.arrayBuffer(), MeshoptDecoder.ready]);
    if (!detail.disposed) detail.far = decode(data, near);
  } catch {
    // Optional sidecar missing, stale or offline. Keep rendering the original rig.
  }
}

// Three calls LOD.update before projecting subsequent siblings. Switching only
// the index geometry keeps animation bindings, picking and shadow poses intact.
class ActorLod extends THREE.LOD {
  private distant = false;
  private applied = false;
  private readonly meshes: THREE.SkinnedMesh[];
  private readonly parts: ActorPart[] = [];
  private readonly near: Geometry[];
  private readonly detail: Detail;
  private readonly path: string;
  private readonly threshold: number;

  constructor(meshes: THREE.SkinnedMesh[], path: string, threshold: number) {
    super();
    // The selector is fixed at the origin of its animated parent.
    this.matrixAutoUpdate = false;
    this.meshes = meshes;
    if (!path.includes('/market-v4-')) {
      for (const mesh of meshes) {
        if (mesh.skeleton && mesh.geometry.attributes.skinWeight && mesh.geometry.attributes.skinIndex &&
            mesh.bindMode === THREE.AttachedBindMode && !mesh.morphTargetInfluences?.length && !mesh.children.length) {
          this.parts.push(new ActorPart(mesh));
        }
      }
    }
    this.near = meshes.map(mesh => mesh.geometry);
    this.path = path;
    this.threshold = threshold;
    const key = this.near[0];
    let detail = cache.get(key);
    if (!detail) {
      const entry: Detail = { disposed: false };
      cache.set(key, entry);
      const release = () => {
        key.removeEventListener('dispose', release);
        cache.delete(key);
        entry.disposed = true;
        entry.far?.forEach(geo => geo.dispose());
        entry.far = undefined;
      };
      key.addEventListener('dispose', release);
      detail = entry;
    }
    this.detail = detail;
  }

  warm() {
    return this.detail.pending ??= load(this.detail, this.near, this.path);
  }

  override update(camera: THREE.Camera): void {
    if (this.parts.length && this.parent) actorViews.get(camera)?.(this.parts, this.parent);
    const a = this.matrixWorld.elements;
    const b = camera.matrixWorld.elements;
    const x = a[12] - b[12], y = a[13] - b[13], z = a[14] - b[14];
    const zoom = camera instanceof THREE.PerspectiveCamera || camera instanceof THREE.OrthographicCamera ? camera.zoom : 1;
    const limit = this.threshold * zoom * (this.distant ? 0.82 : 1);
    this.distant = x * x + y * y + z * z >= limit * limit;
    if (!this.distant || this.detail.disposed) return this.restore();
    if (this.applied) return;
    void this.warm();
    if (!this.detail.far) return;
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i].geometry = this.detail.far[i];
    this.applied = true;
  }

  restore(): void {
    if (!this.applied) return;
    for (let i = 0; i < this.meshes.length; i++) this.meshes[i].geometry = this.near[i];
    this.applied = false;
  }
}

export function attachActorLod(root: THREE.Group, model: THREE.Group, url?: string, collected?: THREE.SkinnedMesh[]) {
  const match = url?.match(/(?:^|\/)models\/(characters|smooth|npcs|warga|pets|market-v4)\/([\w-]+)\.glb(?:[?#].*)?$/);
  if (!match) return;
  const meshes = collected ?? [];
  if (!collected) model.traverse(node => {
    if (node instanceof THREE.SkinnedMesh) meshes.push(node);
  });
  if (!meshes.length) return;
  const lod = new ActorLod(meshes, './models/lod/' + match[1] + '-' + match[2] + '.bin', match[1] === 'pets' ? 8 : 11);
  root.add(lod);
  return lod;
}

/** Market loading overlaps the optional indices with the next NPC download. */
export function warmActorLod(root: THREE.Object3D) {
  for (const child of root.children) if (child instanceof ActorLod) return child.warm();
}
