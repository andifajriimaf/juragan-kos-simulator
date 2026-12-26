import test from 'node:test';
import assert from 'node:assert/strict';
import { VILLAGE_SHOTS } from '../src/ui/intro/villageCinematic.ts';
import { buildPakRtNameReactionText } from '../src/story/introDialogues.ts';

test('tur RT 04 memperkenalkan tiga area asli lalu kembali ke kos dalam 15–25 detik', () => {
  assert.deepEqual(VILLAGE_SHOTS.map(s => s.zone), ['left_lot', 'left_lot', 'market', 'kos']);
  const duration = VILLAGE_SHOTS.reduce((n, s) => n + s.seconds, 0);
  assert.ok(duration >= 15 && duration <= 25);
  for (const shot of VILLAGE_SHOTS) {
    assert.ok(shot.text.length <= 150);
    assert.notDeepEqual(shot.from, shot.to);
    assert.ok([...shot.from, ...shot.to, ...shot.look].every(Number.isFinite));
  }
});
test('dialog cinematic ringkas, versi kurangi animasi tetap memperkenalkan lokasi', () => {
  assert.match(buildPakRtNameReactionText('Kos Tes', 'Ayu', 'hemat', true), /kenalkan lingkungan/);
  const fallback = buildPakRtNameReactionText('Kos Tes', 'Ayu', 'hemat');
  assert.match(fallback, /belakang kos/);
  assert.match(fallback, /memancing/);
  assert.match(fallback, /Pasar RT 04/);
});

test('skip saat scene masih dimuat membersihkan overlay dan membatalkan callback terlambat', async () => {
  const { VillageCinematic } = await import('../src/ui/intro/villageCinematic.ts');
  const { PerspectiveCamera, Scene } = await import('three');
  class ElementStub {
    children: ElementStub[] = [];
    parent?: ElementStub;
    classList = new class extends Set<string> { remove(value: string) { this.delete(value); } }();
    style = { opacity: '' };
    dataset: Record<string, string> = {};
    onclick?: () => void;
    id = '';
    append(...nodes: ElementStub[]) {
      for (const node of nodes) { node.parent = this; this.children.push(node); }
    }
    remove() {
      if (this.parent) this.parent.children = this.parent.children.filter(n => n !== this);
    }
    setAttribute() {}
  }
  const body = new ElementStub();
  const oldDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const oldWindow = Object.getOwnPropertyDescriptor(globalThis, 'window');
  Object.defineProperty(globalThis, 'document', { configurable: true, value: { body, createElement: () => new ElementStub() } });
  Object.defineProperty(globalThis, 'window', { configurable: true, value: { setTimeout, clearTimeout } });
  // DOM & renderer substitutes, no GPU/audio required for this cancellation test.
  try {
    let resolveLoad: ((preview: { scene: InstanceType<typeof Scene>; update(dt: number): void }) => void) | undefined;
    let done = 0;
    const tour = new VillageCinematic({
      camera: new PerspectiveCamera(),
      renderer: { shadowMap: { needsUpdate: false } } as unknown as import('three').WebGLRenderer,
      load: () => new Promise(resolve => { resolveLoad = resolve; }),
      ambience: () => {},
      onDone: () => { done++; },
    });
    tour.start();
    const panel = body.children[1];
    const skip = panel.children[3].children[1];
    skip.onclick?.();
    skip.onclick?.();
    resolveLoad?.({ scene: new Scene(), update: () => {} });
    await Promise.resolve();
    assert.equal(done, 1);
    assert.equal(body.children.length, 0);
    assert.equal(body.classList.has('village-cinematic-active'), false);
  } finally {
    if (oldDocument) Object.defineProperty(globalThis, 'document', oldDocument);
    else Reflect.deleteProperty(globalThis, 'document');
    if (oldWindow) Object.defineProperty(globalThis, 'window', oldWindow);
    else Reflect.deleteProperty(globalThis, 'window');
  }
});
