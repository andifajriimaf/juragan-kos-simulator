import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { disposeObject3D, registerOwnedGltfTextures } from './disposeObject';

const STARTER = [
  'bed', 'desk', 'chair', 'wardrobe', 'rug', 'plant', 'succulent',
  'ledger', 'desk_lamp', 'wall_clock', 'calendar', 'family_photo', 'coat_hooks',
  'window', 'curtains', 'books', 'doormat', 'pendant_light', 'wall_switch',
  'door', 'floor_wood', 'wall_panel',
] as const;
export const OWNER_ASSET_IDS = [...STARTER,
  'nightstand', 'bookshelf', 'fan', 'tv', 'ac', 'radio', 'laptop', 'hamper', 'bin', 'beanbag', 'shoe_rack', 'mirror', 'wall_shelf', 'painting',
] as const;
export type OwnerAssetId = typeof OWNER_ASSET_IDS[number];
const ROOT = './models/props/owner-room-level1/';
type ReadAsset = (id: OwnerAssetId) => Promise<THREE.Group>;

/** One catalog per world. Templates are never rendered or modified by batching.
 * Instances own their geometries/materials; scene rebuild/disposal cannot invalidate templates. */
export class OwnerRoomAssets {
  private readonly templates = new Map<OwnerAssetId, THREE.Group>();
  private loading?: Promise<void>;
  private disposed = false;
  public ready = false;

  private readonly requests = new Map<OwnerAssetId, Promise<void>>();
  private readonly loader = new GLTFLoader();

  constructor(private readonly read?: ReadAsset, readonly onInstalled?: () => void) {}

  load(): Promise<void> {
    if (this.disposed) return Promise.resolve();
    return this.loading ??= Promise.all(STARTER.map(id => this.ensure(id))).then(() => {
      if (!this.disposed) this.ready = true;
    });
  }

  // Only request shop models when placed, including placements restored from a save.
  ensure(id: OwnerAssetId): Promise<void> {
    if (this.disposed) return Promise.resolve();
    const existing = this.requests.get(id);
    if (existing) return existing;
    const request = this.fetchTemplate(id);
    this.requests.set(id, request);
    return request;
  }

  private async fetchTemplate(id: OwnerAssetId): Promise<void> {
    try {
      const model = this.read ? await this.read(id) : (await this.loader.loadAsync(ROOT + id + (id === 'tv' ? '.glb?v=5' : '.glb?v=4'))).scene;
      if (!this.read) registerOwnedGltfTextures(model);
      if (this.disposed) { disposeObject3D(model); return; }
      this.templates.set(id, model);
    } catch (err) {
      console.warn('[owner-room] Asset fallback:', id, err);
    }
  }

  has(id: OwnerAssetId): boolean { return this.templates.has(id); }

  create(id: OwnerAssetId): THREE.Group | undefined {
    const template = this.templates.get(id);
    if (!template) return undefined;
    const result = template.clone(true);
    result.name = 'cozy_' + id;
    const materialCopies = new Map<THREE.Material, THREE.Material>();
    const copyMaterial = (mat: THREE.Material) => {
      let copy = materialCopies.get(mat);
      if (!copy) { copy = mat.clone(); materialCopies.set(mat, copy); }
      return copy;
    };
    result.traverse(obj => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry = obj.geometry.clone();
        obj.material = Array.isArray(obj.material) ? obj.material.map(copyMaterial) : copyMaterial(obj.material);
        obj.castShadow = id !== 'rug' && id !== 'doormat' && id !== 'floor_wood';
        obj.receiveShadow = true;
      }
    });
    return result;
  }

  /** Tile structural modules using instancing, not one draw call per plank/panel. */
  tile(id: 'floor_wood' | 'wall_panel', transforms: readonly THREE.Matrix4[]): THREE.Group | undefined {
    const template = this.templates.get(id);
    if (!template) return undefined;
    template.updateMatrixWorld(true);
    const result = new THREE.Group();
    result.name = 'cozy_' + id + '_tiles';
    const transform = new THREE.Matrix4();
    template.traverse(obj => {
      if (!(obj instanceof THREE.Mesh)) return;
      const material = Array.isArray(obj.material) ? obj.material.map(m => m.clone()) : obj.material.clone();
      const geometry:THREE.BufferGeometry=obj.geometry.clone();
      // The continuous subfloor fills the plank seams. Keep the original coloured top faces.
      if(id==='floor_wood' && geometry.index && geometry.index.count===90){
        const pos=geometry.getAttribute('position'), idx=geometry.index, top:number[]=[];
        for(let i=0;i<idx.count;i+=3){
          const tri=[idx.getX(i),idx.getX(i+1),idx.getX(i+2)];
          if(tri.every(v=>pos.getY(v)>.069))top.push(...tri);
        }
        if(top.length===30)geometry.setIndex(top);
      }
      const mesh = new THREE.InstancedMesh(geometry, material, transforms.length);
      for (let i = 0; i < transforms.length; i++) {
        transform.multiplyMatrices(transforms[i], obj.matrixWorld);
        mesh.setMatrixAt(i, transform);
      }
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingBox();
      mesh.computeBoundingSphere();
      mesh.castShadow = false;
      mesh.receiveShadow = true;
      result.add(mesh);
    });
    return result;
  }

  dispose(): void {
    this.disposed = true;
    for (const template of this.templates.values()) disposeObject3D(template);
    this.templates.clear();
    this.requests.clear();
    this.ready = false;
  }
}

function matrix(x: number, y: number, z: number, yaw: number, sx: number, sz: number): THREE.Matrix4 {
  return new THREE.Matrix4().compose(
    new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), yaw),
    new THREE.Vector3(sx, 1, sz),
  );
}

export function ownerFloorTiles(assets: OwnerRoomAssets | undefined, width: number, depth: number, centerX: number) {
  if (!assets) return undefined;
  const nx = Math.ceil(width), nz = Math.ceil(depth);
  const dx = width / nx, dz = depth / nz;
  const transforms: THREE.Matrix4[] = [];
  for (let ix = 0; ix < nx; ix++) for (let iz = 0; iz < nz; iz++) {
    transforms.push(matrix(centerX - width / 2 + (ix + .5) * dx, -.07,
      -depth / 2 + (iz + .5) * dz, 0, dx, dz));
  }
  return assets.tile('floor_wood', transforms);
}

export function ownerWallTiles(assets: OwnerRoomAssets | undefined, width: number, x: number, z: number, yaw: number) {
  if (!assets) return undefined;
  const count = Math.ceil(width);
  const step = width / count;
  const transforms: THREE.Matrix4[] = [];
  for (let i = 0; i < count; i++) {
    const offset = (i + .5) * step - width / 2;
    transforms.push(matrix(x + Math.cos(yaw) * offset, 0, z - Math.sin(yaw) * offset, yaw, step, 1));
  }
  return assets.tile('wall_panel', transforms);
}
