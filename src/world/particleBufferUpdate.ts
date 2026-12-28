import type { BufferAttribute } from 'three';

const ranges = new WeakMap<BufferAttribute, {start: number; count: number}>();

/** Only upload the buffer prefix the renderer can draw. Full capacity and
 * all positions/visual quality are retained for higher graphics presets. */
export function updateParticleBuffer(attribute: BufferAttribute, activeCount: number): void {
  const count = Math.min(attribute.count, Math.max(0, activeCount));
  if (!(count > 0)) return;
  let range = ranges.get(attribute);
  if (!range) { range = { start: 0, count: 0 }; ranges.set(attribute, range); }
  range.count = count * attribute.itemSize;
  attribute.updateRanges[0] = range;
  attribute.updateRanges.length = 1;
  attribute.needsUpdate = true;
}
