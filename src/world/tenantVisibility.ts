import * as THREE from 'three';
import { renderedBox } from './buildingBoxBatch.ts';
import { poseBounds } from './rigBounds.ts';

interface TenantRoom {
  readonly leftWallMesh: THREE.Mesh;
  readonly rightWallMesh: THREE.Mesh;
  readonly frontWallGroup: THREE.Group;
  readonly interiorCulled?: boolean;
  readonly door: { readonly currentAngle: number };
}

// Only a full-height opaque side panel can be used as evidence. The front
// has a window and a door, so a closed door alone proves nothing.
export function behindRoomPanel(wall: THREE.Mesh, camera: THREE.PerspectiveCamera, body: THREE.Box3): boolean {
  const drawn = renderedBox(wall);
  if (!drawn || !drawn.layers.test(camera.layers) || !(wall.geometry instanceof THREE.BoxGeometry)) return false;
  const material = drawn.material;
  if (!(material instanceof THREE.MeshStandardMaterial || material instanceof THREE.MeshLambertMaterial) ||
      !material.visible || material.transparent || material.opacity !== 1 || !material.depthWrite || !material.depthTest ||
      material.wireframe || material.alphaMap || material.alphaTest || material.clippingPlanes?.length ||
      material.side === THREE.BackSide || material.displacementMap) return false;
  for (let node: THREE.Object3D | null = drawn; node; node = node.parent) if (!node.visible) return false;
  const w = wall.matrixWorld.elements;
  if (w[0] <= 0 || w[5] <= 0 || w[10] <= 0 || w[1] || w[2] || w[4] || w[6] || w[8] || w[9]) return false;
  const { width, height, depth } = wall.geometry.parameters;
  const eye = camera.matrixWorld.elements;
  const offset = w[12] - eye[12];
  const half = width * w[0] * 0.5;
  if (offset > 0 ? body.min.x <= w[12] + half : body.max.x >= w[12] - half) return false;
  if (Math.abs(offset) <= half) return false;
  const hy = height * w[5] * 0.5 - 0.04;
  const hz = depth * w[10] * 0.5 - 0.04;
  const inv = camera.matrixWorldInverse.elements;
  // Project all corners to the near face. Reject clipped panels, grazing
  // angles and partial coverage. The projected box is convex.
  for (let i = 0; i < 8; ++i) {
    const x = (i & 1 ? body.min : body.max).x - eye[12];
    const y = (i & 2 ? body.min : body.max).y - eye[13];
    const z = (i & 4 ? body.min : body.max).z - eye[14];
    const t = (offset - Math.sign(offset) * half) / x;
    if (!(t > 0 && t < 1) || -(inv[2] * x + inv[6] * y + inv[10] * z) * t <= camera.near + 0.04 ||
        Math.abs(eye[13] + y * t - w[13]) > hy || Math.abs(eye[14] + z * t - w[14]) > hz) return false;
  }
  return true;
}

export interface TenantView {
  camera?: THREE.PerspectiveCamera;
  trackPhonePart?: (mesh: THREE.Mesh) => void;
  readonly frustum: THREE.Frustum;
}

// Test only the active color camera. Shadow cameras and picking keep their
// own bounds, and shared draw ranges never need to be touched.
export function installTenantVisibility(group: THREE.Group, room: TenantRoom, view: TenantView): void {
  group.traverse(mesh => {
    if (!(mesh instanceof THREE.SkinnedMesh) || mesh.morphTargetInfluences?.length ||
        mesh.bindMode !== THREE.AttachedBindMode || !mesh.geometry.attributes.skinWeight ||
        mesh.onBeforeRender !== THREE.Object3D.prototype.onBeforeRender ||
        mesh.onAfterRender !== THREE.Object3D.prototype.onAfterRender) return;
    const measure = poseBounds(mesh);
    const positions = mesh.geometry.attributes.position;
    const intersects = mesh.intersectsFrustum;
    mesh.intersectsFrustum = frustum => {
      if (!intersects.call(mesh, frustum)) return false;
      const camera = view.camera;
      if (!(frustum instanceof THREE.Frustum) || !camera || !room.interiorCulled || !room.frontWallGroup.visible || Math.abs(room.door.currentAngle) > 0.001 ||
          group.position.z >= -3.65 || mesh.geometry.attributes.position !== positions) return true;
      for (let i = 0; i < 6; i++) {
        if (!frustum.planes[i].equals(view.frustum.planes[i])) return true;
      }
      const body = measure();
      return body.isEmpty() || !(behindRoomPanel(room.leftWallMesh, camera, body) ||
          behindRoomPanel(room.rightWallMesh, camera, body));
    };
  });
}
