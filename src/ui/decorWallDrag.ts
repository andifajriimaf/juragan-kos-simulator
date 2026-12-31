import type { Ray, Vector3 } from 'three';
import { resolveMount } from '../game/core/ownerMounts.ts';
import { faceFor, normalX, normalZ, wallPose, type WallFace } from '../game/core/ownerWallFaces.ts';
import type { Furniture, OwnerLayout } from '../world/ownerLayout';

// Keep the grab point under the finger. Only a deliberate "Pindah" tap
// selects a different face, so passing over a divider never steals a drag.
export function wallDrag(layout: OwnerLayout, origin: Vector3, ray: Ray, item: Furniture, transfer: boolean) {
  const pose = resolveMount(item,layout.items,layout.house);
  if (!pose) return;
  function hit(face: WallFace) {
    const nx = normalX[face.turn], nz = normalZ[face.turn];
    const dot = nx*ray.direction.x+nz*ray.direction.z;
    if (dot >= -.04) return;
    const x = ray.origin.x-origin.x-face.x, z = ray.origin.z-origin.z-face.z;
    const t = -(x*nx+z*nz)/dot;
    if (t < 0) return;
    return {t,face,u:(x+t*ray.direction.x)*nz-(z+t*ray.direction.z)*nx,
      y:ray.origin.y-origin.y+t*ray.direction.y};
  }
  let start: ReturnType<typeof hit>;
  if (transfer) {
    for (const key of ['back','left','right',...layout.partitions.flatMap(p=>[p.id+'+',p.id+'-'])]) {
      const face = faceFor(key,layout.items,layout.house);
      const h = face && hit(face);
      if (h && h.u >= h.face.min && h.u <= h.face.max && h.y >= 0 && h.y <= 3 &&
        (!start || h.t < start.t)) start = h;
    }
  } else {
    const key = pose.roomWall ?? pose.anchor?.split('@')[0];
    const face = key && faceFor(key,layout.items,layout.house);
    if (face) start = hit(face);
  }
  if (!start) return;
  const {face,u,y} = start;
  const du = transfer ? 0 : (pose.x-face.x)*normalZ[face.turn]-(pose.z-face.z)*normalX[face.turn]-u;
  const dy = transfer ? -(item.height??0)/2 : pose.y-y;
  return () => {
    const h = hit(face);
    if (!h) return;
    const offset = Math.max(face.min+item.width/2+.01,Math.min(face.max-item.width/2-.01,h.u+du));
    const bottom = Math.max(.18,Math.min(2.88-(item.height??0),h.y+dy));
    return wallPose(face,item,offset,bottom);
  };
}
