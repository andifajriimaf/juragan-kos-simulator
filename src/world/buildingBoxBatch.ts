import * as THREE from 'three';

// Keep the exact BoxGeometry targets for the camera raycaster. Only render the
// originals while individual pieces are fading or cut away, never both forms.
class BoxSources extends THREE.Group {
  readonly batch: THREE.InstancedMesh;

  constructor(batch: THREE.InstancedMesh) {
    super();
    this.batch = batch;
    this.visible = false;
  }

  refresh(): void {
    for (const part of this.children) {
      if (!part.visible || (part instanceof THREE.Mesh && part.material !== this.batch.material)) {
        this.visible = true;
        this.batch.visible = false;
        return;
      }
    }
    this.visible = false;
    this.batch.visible = true;
  }
}

// A fixed wall can be drawn by its batch while its picking mesh is hidden.
export function renderedBox(part: THREE.Mesh): THREE.Mesh | undefined {
  if (!part.visible || !part.parent) return;
  const parent = part.parent;
  if (!(parent instanceof BoxSources) || parent.visible) return part;
  if (parent.batch.parent === parent.parent && parent.batch.material === part.material) return parent.batch;
}

export function refreshBoxBatch(part: THREE.Mesh): void {
  if (part.parent instanceof BoxSources) part.parent.refresh();
}

/** Only direct, fixed boxes belonging to one building or floor. Keep pivots,
 * attachments, texture changes and mobile shadow thresholds independent. */
export function batchBuildingBoxes(parent: THREE.Object3D, start = 0): void {
  // Material identity keeps the animated TV and warm glass in separate batches.
  const groups = new Map<string, THREE.Mesh<THREE.BoxGeometry, THREE.Material>[]>();
  for (let i = start; i < parent.children.length; i++) {
    const part = parent.children[i];
    if (!(part instanceof THREE.Mesh) || !(part.geometry instanceof THREE.BoxGeometry) ||
        part instanceof THREE.InstancedMesh || part.children.length || !part.visible ||
        Array.isArray(part.material) || part.material.transparent ||
        part.userData.interactable) continue;
    const key = [part.material.uuid, part.castShadow, part.receiveShadow, part.renderOrder,
      Boolean(part.userData.noOcclusion)].join('|');
    const group = groups.get(key);
    if (group) group.push(part);
    else groups.set(key, [part]);
  }

  let cube: THREE.BoxGeometry | undefined;
  const matrix = new THREE.Matrix4();
  const size = new THREE.Vector3();
  for (const parts of groups.values()) {
    if (parts.length < 2) continue;
    const first = parts[0];
    cube ??= new THREE.BoxGeometry();
    const batch = new THREE.InstancedMesh(cube, first.material, parts.length);
    batch.castShadow = first.castShadow;
    batch.receiveShadow = first.receiveShadow;
    batch.renderOrder = first.renderOrder;
    batch.userData.noOcclusion = true;
    batch.userData.fixedBoxes = true;
    for (const [i, part] of parts.entries()) {
      const { width, height, depth } = part.geometry.parameters;
      if (part.matrixAutoUpdate) part.updateMatrix();
      // Sources are fixed building pieces; only their visibility/material can
      // change for occlusion. Their ancestor still drives the world matrix.
      part.matrixAutoUpdate = false;
      batch.setMatrixAt(i, matrix.copy(part.matrix).scale(size.set(width, height, depth)));
    }
    batch.updateMatrix();
    batch.matrixAutoUpdate = false;
    const sources = new BoxSources(batch);
    sources.add(...parts);
    parent.add(sources, batch);
  }
}
