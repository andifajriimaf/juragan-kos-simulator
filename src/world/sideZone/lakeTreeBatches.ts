import * as THREE from 'three';
import type { GraphicsPresetId } from '../../game/core/graphicsPreset';
import { isGardenAreaCleared } from '../../game/sideZone/gardenField';
import type { PlacedKosTree } from '../naturePackTrees';

type OuterTree = {visual: THREE.Object3D; x: number; z: number; near: boolean};
type Entry = {matrix: THREE.Matrix4; tree: OuterTree};
type Bucket = {mesh: THREE.InstancedMesh; entries: Entry[]; full: THREE.BufferGeometry; low?: THREE.BufferGeometry};

/** Only outer, non-walkable trees are grouped. Trees that can obscure the avatar
 * keep their independent meshes, contact shadows and camera fade targets. */
export class LakeTreeBatches {
  readonly group = new THREE.Group();
  readonly leafMats: THREE.MeshStandardMaterial[] = [];
  readonly snowCaps: THREE.Mesh[] = [];
  private readonly buckets: Bucket[] = [];
  private readonly trees: OuterTree[] = [];
  private fieldLevel = 1;
  private readonly lowGeometries = new Map<THREE.BufferGeometry, THREE.BufferGeometry>();
  private disposed = false;
  private preset: GraphicsPresetId = 'standar';

  constructor(private readonly onGeometryChanged: () => void) { this.group.name = 'lake_outer_tree_batches'; }

  addOuterTrees(trees: readonly PlacedKosTree[]): void {
    const pending = new Map<string, {geo: THREE.BufferGeometry; mat: THREE.MeshStandardMaterial; entries: Entry[]}>();
    for (const tree of trees) {
      tree.group.updateMatrixWorld(true);
      const visual = tree.group.children[0];
      if (!visual) continue;
      const entryTree = {visual,x:tree.group.position.x,z:tree.group.position.z,near:true};
      this.trees.push(entryTree);
      tree.group.traverse(obj => {
        if (!(obj instanceof THREE.Mesh) || !(obj.material instanceof THREE.MeshStandardMaterial)) return;
        const name = obj.material.name;
        if (!name.startsWith('cozy_') && !name.startsWith('fir_')) return;
        const key = [entryTree.x < -12.8 ? 'west' : 'south', obj.geometry.uuid, name].join(':');
        let bucket = pending.get(key);
        if (!bucket) {
          bucket = {geo: obj.geometry, mat: obj.material.clone(), entries: []};
          pending.set(key, bucket);
        }
        bucket.entries.push({matrix:obj.matrixWorld.clone(), tree:entryTree});
      });

    }
    for (const {geo,mat,entries} of pending.values()) {
      const mesh = new THREE.InstancedMesh(geo,mat,entries.length);
      mesh.name = 'lake_outer_'+mat.name;
      mesh.userData.noOcclusion = true;
      mesh.receiveShadow = true;
      mesh.castShadow = this.preset !== 'hemat';
      if (mat.name.includes('snow_cap')) {
        mesh.visible = false;
        this.snowCaps.push(mesh);
      } else if (!mat.name.includes('bark')) this.leafMats.push(mat);
      this.buckets.push({mesh,entries,full:geo});
      this.group.add(mesh);
    }
    this.setFieldLevel(this.fieldLevel);
    void this.prepareLod();
  }

  setFieldLevel(level: number): void {
    this.fieldLevel = level;
    for (const {mesh,entries} of this.buckets) {
      let count = 0;
      for (const entry of entries) {
        const tree=entry.tree;
        if (!tree.near && !isGardenAreaCleared(tree.x, tree.z, level)) mesh.setMatrixAt(count++,entry.matrix);
      }
      mesh.count = count;
      mesh.instanceMatrix.needsUpdate = true;
      mesh.computeBoundingSphere();
    }
  }

  setPreset(preset: GraphicsPresetId): void {
    this.preset = preset;
    for (const {mesh} of this.buckets) mesh.castShadow = preset !== 'hemat';
    if (preset === 'hemat' && this.lowGeometries.size === 0) void this.prepareLod();
    if (preset !== 'hemat') for (const b of this.buckets) this.setGeometry(b,b.full);
  }

  update(x: number,z: number): void {
    let changed = false;
    for (const tree of this.trees) {
      // Retain original individual meshes when the camera can approach them,
      // including their occlusion fade and contact shadows.
      const threshold = tree.near ? 14 : 12;
      const near = (tree.x-x)**2 + (tree.z-z)**2 < threshold**2;
      if (near !== tree.near) {
        tree.near=near;
        tree.visual.visible=near;
        changed=true;
      }
    }
    if (changed) {
      this.setFieldLevel(this.fieldLevel);
      this.onGeometryChanged();
    }
    for (const b of this.buckets) {
      let near = false;
      const threshold = b.mesh.geometry === b.low ? 16 : 19;
      for (const entry of b.entries) {
        const tree=entry.tree;
        if (!tree.near && (tree.x-x)**2 + (tree.z-z)**2 < threshold**2) { near = true; break; }
      }
      if (this.preset === 'hemat' && b.low) this.setGeometry(b, near ? b.full : b.low);
      // Distant outer vegetation never needs to add a shadow pass in Hemat.
      b.mesh.castShadow = this.preset === 'tinggi' || (this.preset === 'standar' && near);
    }
  }

  private setGeometry(b: Bucket, geometry: THREE.BufferGeometry): void {
    if (b.mesh.geometry === geometry) return;
    b.mesh.geometry = geometry;
    b.mesh.computeBoundingSphere();
  }

  private preparing = false;
  private async prepareLod(): Promise<void> {
    if (this.preparing || this.disposed || this.preset !== 'hemat') return;
    this.preparing = true;
    try {
      const { SimplifyModifier } = await import('three/addons/modifiers/SimplifyModifier.js');
      for (const b of this.buckets) {
        if (this.disposed) break;
        let low = this.lowGeometries.get(b.full);
        if (!low) {
          const count = b.full.getAttribute('position').count;
          if (count < 60) continue;
          low = await new SimplifyModifier().modify(b.full, Math.floor(count*0.40));
          if (this.disposed) { low.dispose(); break; }
          this.lowGeometries.set(b.full,low);
        }
        b.low = low;
      }
    } catch {
      // Optional LOD: always fall back to the unchanged GLB geometry.
    } finally { this.preparing = false; }
  }

  dispose(): void {
    this.disposed = true;
    for (const b of this.buckets) this.setGeometry(b,b.full);
    for (const geo of this.lowGeometries.values()) geo.dispose();
    this.lowGeometries.clear();
  }
}
