import type { BufferAttribute } from 'three';

// WebGL clears updateRanges after upload. Reuse a single range, including
// when several simulation ticks run before a draw or a draw is culled.
export class ActiveBuffer {
  private readonly range = { start: 0, count: 0 };

  upload(attribute: BufferAttribute, items: number): void {
    attribute.clearUpdateRanges();
    if (items < attribute.count) {
      this.range.count = items * attribute.itemSize;
      attribute.updateRanges.push(this.range);
    }
    attribute.needsUpdate = true;
  }
}
