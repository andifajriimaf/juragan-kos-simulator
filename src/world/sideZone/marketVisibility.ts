import * as THREE from 'three';

type Axis = 'x' | 'z';
interface Wall {
  mesh: THREE.Mesh;
  matrix: THREE.Matrix4;
  bounds: THREE.Box3;
  axis: Axis;
}

// Accept only two triangles sharing a diagonal across a complete opaque wall.
// Never infer solid walls from the shop's overall bounds (awnings and windows).
export function shopWalls(model: THREE.Group): Wall[] {
  const walls: Wall[] = [];
  model.updateWorldMatrix(true, true);
  const points = Array.from({ length: 6 }, () => new THREE.Vector3());
  model.traverse(mesh => {
    if (!(mesh instanceof THREE.Mesh) || mesh.name.endsWith('_glow')) return;
    const { index, attributes } = mesh.geometry;
    if (!index) return;
    const box = new THREE.Box3();
    for (let i = 0; i+5 < index.count; i += 3) {
      box.makeEmpty();
      for (let k = 0; k < 6; k++) {
        box.expandByPoint(points[k].fromBufferAttribute(attributes.position, index.getX(i+k)).applyMatrix4(mesh.matrixWorld));
      }
      if (box.max.y-box.min.y < 2) continue;
      const axis = box.max.x-box.min.x < 0.02 ? 'x' : 'z';
      const u = axis === 'x' ? 'z' : 'x';
      if (box.max[axis]-box.min[axis] > 0.02 || box.max[u]-box.min[u] < 2) continue;
      let a = 0, b = 0;
      for (let k = 0; k < 6; k++) {
        const p = points[k];
        const left = p[u]-box.min[u] < 0.02, low = p.y-box.min.y < 0.02;
        if ((!left && box.max[u]-p[u] > 0.02) || (!low && box.max.y-p.y > 0.02)) continue;
        const bit = 1 << ((left ? 1 : 0) + (low ? 2 : 0));
        if (k < 3) a |= bit;
        else b |= bit;
      }
      if ((a|b) !== 15 || ((a&b) !== 6 && (a&b) !== 9)) continue;
      // Require exact shared endpoints so a crack cannot reveal the NPC.
      let shared = 0;
      for (let k = 0; k < 3; k++) {
        if (points[k].equals(points[3]) || points[k].equals(points[4]) || points[k].equals(points[5])) shared++;
      }
      if (shared === 2) walls.push({ mesh, axis, bounds: box.clone(), matrix: mesh.matrixWorld.clone() });
    }
  });
  return walls;
}

export function behindWall(wall: Wall, eye: THREE.Vector3, body: THREE.Box3, near: number): boolean {
  const { mesh, axis, bounds } = wall;
  const start = eye[axis];
  if (!((start < bounds.min[axis] && body.min[axis] > bounds.max[axis]) ||
        (start > bounds.max[axis] && body.max[axis] < bounds.min[axis]))) return false;
  const mat = mesh.material;
  if (!mesh.parent || !(mat instanceof THREE.MeshStandardMaterial) || !mat.visible || mat.transparent || mat.opacity !== 1 ||
      mat.side !== THREE.DoubleSide || !mat.depthWrite || mat.alphaTest || mat.alphaMap || mat.clippingPlanes?.length || mat.wireframe ||
      !mesh.matrixWorld.equals(wall.matrix)) return false;
  for (let p: THREE.Object3D | null = mesh; p; p = p.parent) if (!p.visible) return false;
  const u = axis === 'x' ? 'z' : 'x';
  // The whole projected box must fit at both faces, including near-plane clearance.
  for (let i = 0; i < 4; i++) {
    const depth = (i&1 ? bounds.min : bounds.max)[axis] - start;
    const t = depth / ((i&2 ? body.min : body.max)[axis]-start);
    if (Math.abs(depth) < near*4 || eye[u]+(body.min[u]-eye[u])*t < bounds.min[u]+0.06 ||
        eye[u]+(body.max[u]-eye[u])*t > bounds.max[u]-0.06 ||
        eye.y+(body.min.y-eye.y)*t < bounds.min.y+0.06 ||
        eye.y+(body.max.y-eye.y)*t > bounds.max.y-0.06) return false;
  }
  return true;
}

// Bound the current pose using the vertices influenced by each bone. Skinning
// blends those transformed points, so their union's AABB encloses the result.
export function poseBounds(mesh: THREE.SkinnedMesh) {
  const { position, skinIndex, skinWeight } = mesh.geometry.attributes;
  const { bones, boneInverses } = mesh.skeleton;
  const boxes = bones.map(() => new THREE.Box3());
  const point = new THREE.Vector3();
  const vertex = new THREE.Vector3();
  for (let i = 0; i < position.count; i++) {
    vertex.fromBufferAttribute(position, i).applyMatrix4(mesh.bindMatrix);
    for (let j = 0; j < 4; j++) {
      if (skinWeight.getComponent(i, j) === 0) continue;
      const bone = skinIndex.getComponent(i, j);
      boxes[bone].expandByPoint(point.copy(vertex).applyMatrix4(boneInverses[bone]));
    }
  }
  // Bone transforms are affine. Transform a box using its center and
  // absolute linear matrix times half-extents, instead of eight corners.
  const parts = boxes.flatMap((box, i) => box.isEmpty() ? [] : [{
    bone: bones[i],
    center: box.getCenter(new THREE.Vector3()),
    half: box.getSize(new THREE.Vector3()).multiplyScalar(0.5),
  }]);
  const center = new THREE.Vector3(), radius = new THREE.Vector3();
  const body = new THREE.Box3();
  return () => {
    body.makeEmpty();
    for (const part of parts) {
      const matrix = part.bone.matrixWorld;
      const e = matrix.elements, h = part.half;
      center.copy(part.center).applyMatrix4(matrix);
      radius.set(
        Math.abs(e[0])*h.x + Math.abs(e[4])*h.y + Math.abs(e[8])*h.z,
        Math.abs(e[1])*h.x + Math.abs(e[5])*h.y + Math.abs(e[9])*h.z,
        Math.abs(e[2])*h.x + Math.abs(e[6])*h.y + Math.abs(e[10])*h.z,
      );
      body.min.min(point.subVectors(center, radius));
      body.max.max(point.addVectors(center, radius));
    }
    return body.expandByScalar(0.025);
  };
}

export const marketPoseBoxes = new WeakMap<THREE.Object3D, ReturnType<typeof poseBounds>>();
const shopCache = new WeakMap<THREE.Scene, Wall[]>();
export function installMarketVisibility(mesh: THREE.SkinnedMesh) {
  if (mesh.morphTargetInfluences?.length || mesh.bindMode !== THREE.AttachedBindMode) return;
  const bounds = poseBounds(mesh);
  marketPoseBoxes.set(mesh, bounds);
  const eye = new THREE.Vector3(), projection = new THREE.Matrix4(), frustum = new THREE.Frustum();
  const sphere = new THREE.Sphere();
  let range = mesh.geometry.drawRange;
  let saved = 0;
  // The normal render pass runs after shadow maps. Keep animation, shadows,
  // raycast proxies and the original draw range for every other pass intact.
  mesh.onBeforeRender = (_, scene, camera) => {
    // LOD swaps geometry, so the startup range is not necessarily the one being drawn.
    range = mesh.geometry.drawRange;
    saved = range.count;
    const view = camera as THREE.PerspectiveCamera;
    if (!view.isPerspectiveCamera || (camera as THREE.ArrayCamera).isArrayCamera || scene.overrideMaterial) return;
    eye.setFromMatrixPosition(camera.matrixWorld);
    // The lane between storefronts has no solid shop walls. Skip bone work
    // entirely when the conservative sphere also clears all six planes.
    if (!mesh.boundingSphere) return;
    sphere.copy(mesh.boundingSphere).applyMatrix4(mesh.matrixWorld);
    frustum.setFromProjectionMatrix(projection.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse));
    const street = eye.z >= 3 && eye.z <= 18 && sphere.center.z >= 3 && sphere.center.z <= 18;
    if (street) {
      let inside = true;
      for (const plane of frustum.planes) {
        if (plane.distanceToPoint(sphere.center) <= sphere.radius) { inside = false; break; }
      }
      if (inside) return;
    }
    const box = bounds();
    if (!frustum.intersectsBox(box)) {
      range.count = 0;
      return;
    }
    if (street) return;
    if (hiddenByShop(scene, view, eye, box)) range.count = 0;
  };
  mesh.onAfterRender = () => { range.count = saved; };
}

export function hiddenByShop(scene: THREE.Scene, view: THREE.PerspectiveCamera, eye: THREE.Vector3, box: THREE.Box3) {
  let walls = shopCache.get(scene);
  if (!walls) {
    const shops = scene.getObjectByName('marketV4Shops');
    if (!(shops instanceof THREE.Group)) return false;
    walls = shopWalls(shops);
    shopCache.set(scene, walls);
  }
  for (const wall of walls) {
    if (wall.mesh.layers.test(view.layers) && behindWall(wall, eye, box, view.near)) return true;
  }
  return false;
}
