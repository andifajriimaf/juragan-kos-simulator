import { test } from 'node:test';
import assert from 'node:assert/strict';
import { getKosRoofTexture } from '../src/world/stylized.ts';

const themes = ['klasik', 'minimalis', 'industrial', 'japandi', 'sultan'] as const;

test('tekstur genteng tiap tema dibuat sekali dan dibagi-pakai', () => {
  const originalDocument = Object.getOwnPropertyDescriptor(globalThis, 'document');
  const context = new Proxy(Object.create(null) as object, {
    get: (target, property) => {
      if (property === 'createLinearGradient') {
        return () => ({ addColorStop: () => undefined });
      }
      return Reflect.get(target, property) ?? (() => undefined);
    },
  }) as unknown as CanvasRenderingContext2D;
  Object.defineProperty(globalThis, 'document', {
    configurable: true,
    value: {
      createElement: () => ({ width: 0, height: 0, getContext: () => context }),
    },
  });

  try {
    const textures = themes.map((theme) => getKosRoofTexture(theme));
    assert.equal(new Set(textures).size, themes.length);
    textures.forEach((texture, index) => {
      assert.equal(getKosRoofTexture(themes[index]), texture);
      assert.equal(texture.userData.shared, true);
    });
  } finally {
    if (originalDocument) Object.defineProperty(globalThis, 'document', originalDocument);
    else Reflect.deleteProperty(globalThis, 'document');
  }
});
