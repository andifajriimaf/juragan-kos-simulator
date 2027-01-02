import { OWNER_ROOM_ORIGIN_X as ox, OWNER_ROOM_ORIGIN_Z as oz, ownerRoomSize } from '../game/core/ownerRoom.ts';
import type { OwnerLayout } from './ownerLayout';

type Point = { x: number; z: number };
type Floor = Pick<OwnerLayout, 'house' | 'items' | 'colliders'>;

// Rebuild only on entry or layout changes. All destinations must be reachable from the door.
export function catRoute(layout: Floor) {
  const size = ownerRoomSize(layout.house);
  const stride = 0.3, cols = Math.floor((size.right + 2.7) / stride) + 1;
  const rows = Math.floor((1.65 - size.back) / stride) + 1;
  const from = new Int16Array(cols * rows).fill(-1);
  const queue = new Int16Array(from.length);
  const x = (i: number) => (i % cols - 10) * stride;
  const z = (i: number) => 2.1 - Math.floor(i / cols) * stride;
  function clear(i: number, margin = .29) {
    const px = ox + x(i), pz = oz + z(i);
    for (const b of layout.colliders) {
      if (px > b.minX - margin && px < b.maxX + margin && pz > b.minZ - margin && pz < b.maxZ + margin) return false;
    }
    return true;
  }
  let count = 0, root = -1, best = Infinity;
  for (let i = 0; i < from.length; i++) {
    const d = (x(i) + .9) ** 2 + (z(i) - 1.5) ** 2;
    if (d < best && clear(i)) { root = i; best = d; }
  }
  if (root < 0) return;
  from[root] = root;
  queue[count++] = root;
  function visit(i: number, parent: number) {
    if (i < 0 || i >= from.length || from[i] !== -1 || !clear(i)) return;
    from[i] = parent;
    queue[count++] = i;
  }
  for (let j = 0; j < count; j++) {
    const i = queue[j];
    if (i % cols) visit(i - 1, i);
    if (i % cols < cols - 1) visit(i + 1, i);
    visit(i - cols, i);
    visit(i + cols, i);
  }
  function nearest(target: Point, avoid?: Point, bedSpace = false) {
    let result = root, distance = Infinity;
    for (let k = 0; k < count; k++) {
      const i = queue[k];
      if (avoid && (x(i) - avoid.x) ** 2 + (z(i) - avoid.z) ** 2 < .85 ** 2) continue;
      if (bedSpace && (!clear(i,.43) || Math.abs(x(i)) < .8 && z(i) > .9)) continue;
      const d = (x(i) - target.x) ** 2 + (z(i) - target.z) ** 2;
      if (d < distance) { distance = d; result = i; }
    }
    return result;
  }
  const point = (i: number) => ({ x: x(i), z: z(i) });
  const bed = nearest(layout.items.find(a => a.id === 'bed' || a.sku === 'bed' || a.sku === 'queenBed') ?? { x: -2, z: -1 }, undefined, true);
  const sofa = nearest(layout.items.find(a => a.id === 'sofa' || a.sku === 'sofa') ??
    layout.items.find(a => a.id === 'rug') ?? { x: 1.7, z: -.6 });
  const bowl = nearest({ x: 1.5, z: 1.8 }, point(bed));
  const eat = nearest({ x: x(bowl), z: z(bowl) - .3 });
  const door = nearest({ x: -1.2, z: 1.5 });
  const greeting = nearest({ x: -2.1, z: 1.5 });
  function path(start: number, end: number) {
    const chain = (i: number) => {
      const list = [i];
      while (i !== root) { i = from[i]; list.push(i); }
      return list;
    };
    const a = chain(start), b = chain(end);
    while (a.length > 1 && b.length > 1 && a[a.length - 2] === b[b.length - 2]) { a.pop(); b.pop(); }
    b.pop();
    return a.concat(b.reverse()).slice(1).map(point);
  }
  return { bed, sofa, bowl, eat, door, greeting, point, path };
}
