import { test } from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import { buildRoofRunoffStreams, updateRoofRunoff } from '../src/world/roofRunoff.ts';

function withFakeDocument<T>(run: () => T): T {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const context = new Proxy(Object.create(null) as object, {
    get: (target, property) => Reflect.get(target, property) ?? (() => undefined),
  }) as unknown as CanvasRenderingContext2D;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({ width: 0, height: 0, getContext: () => context }),
    },
  });
  try {
    return run();
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
}

test('cucuran air hujan dibuat sekali, berbagi satu material, dan tersembunyi saat cerah', () => {
  withFakeDocument(() => {
    const roofGroup = new THREE.Group();
    const refs = buildRoofRunoffStreams(roofGroup);

    // Grup menempel di grup atap supaya ikut naik saat Lantai 2 dibuka & ikut terpotong kamera.
    assert.equal(refs.group.parent, roofGroup);
    assert.equal(refs.group.name, 'kos-roof-runoff');
    assert.equal(refs.group.children.length, 3);
    assert.ok(refs.material.forceSinglePass);
    assert.equal(refs.group.children.reduce((n, child) => n + (child as THREE.Mesh).geometry.index!.count / 3, 0), 66);

    // Satu material bersama untuk semua cucuran; teksturnya dipakai bersama (shared).
    for (const child of refs.group.children) {
      const mesh = child as THREE.Mesh;
      assert.equal(mesh.material, refs.material);
    }
    assert.equal(refs.material.map?.userData.shared, true);

    // Awalnya (cuaca cerah) tidak terlihat sama sekali.
    assert.equal(refs.group.visible, false);
    assert.equal(refs.material.opacity, 0);

    // Saat hujan: muncul tanpa membuat material/mesh baru.
    const material = refs.material;
    const childCount = refs.group.children.length;
    updateRoofRunoff(refs, 1 / 60, true);
    assert.equal(refs.group.visible, true);
    assert.ok(refs.material.opacity > 0);
    assert.equal(refs.material, material);
    assert.equal(refs.group.children.length, childCount);

    // Saat cuaca cerah lagi: langsung disembunyikan.
    updateRoofRunoff(refs, 1 / 60, false);
    assert.equal(refs.group.visible, false);
    assert.equal(refs.material.opacity, 0);
  });
});

test('tekstur air mengalir saat hujan lalu berhenti saat cerah', () => {
  withFakeDocument(() => {
    const refs = buildRoofRunoffStreams(new THREE.Group());
    const map = refs.material.map;
    assert.ok(map);

    updateRoofRunoff(refs, 0.1, true);
    const first = map.offset.y;
    updateRoofRunoff(refs, 0.1, true);
    assert.notEqual(map.offset.y, first);

    const paused = map.offset.y;
    updateRoofRunoff(refs, 0.1, false);
    assert.equal(map.offset.y, paused);
  });
});

test('update aman dipanggil tanpa cucuran (atap belum dibangun)', () => {
  assert.doesNotThrow(() => updateRoofRunoff(null, 1 / 60, true));
  assert.doesNotThrow(() => updateRoofRunoff(null, 1 / 60, false));
});
