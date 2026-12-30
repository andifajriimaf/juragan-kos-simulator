import assert from 'node:assert/strict';
import { test } from 'node:test';
import { FISHING_CATCHES } from '../src/game/sideZone/fishingRules.ts';
import { fishingCatchPortrait } from '../src/ui/modals/fishingCatchPortrait.ts';
import { GAME_FORMS, makeTailOutline } from '../src/world/fishForms.ts';

test('kartu tiap spesies memiliki profil sendiri, rongsokan tetap memakai ikon barang', () => {
  const bodies = new Set<string>();
  for (const spec of Object.values(FISHING_CATCHES)) {
    const html = fishingCatchPortrait(spec);
    if (spec.isTrash) {
      assert.ok(html.includes(spec.emoji));
      assert.doesNotMatch(html, /<svg/);
      continue;
    }
    const body = html.match(/<path d="([^"]+)" fill="url\(#fi-\w+-skin\)"/)?.[1];
    assert.ok(body && !bodies.has(body), spec.name);
    bodies.add(body);
    assert.ok(html.includes(`id="fi-${spec.id}-tail"`));
    assert.ok(!html.includes(spec.emoji));
  }
  assert.equal(bodies.size, 4);
});

test('ekor lele membulat, patin bercabang lebih dalam dari nila', () => {
  const notch = (kind: 'lele' | 'patin' | 'nila') => {
    const outline = makeTailOutline(GAME_FORMS[kind]);
    const [x, y] = outline[Math.floor(outline.length / 2)];
    assert.ok(Math.abs(y) < 1e-6);
    return x - Math.min(...outline.map(([px]) => px));
  };
  assert.equal(notch('lele'), 0);
  assert.ok(notch('patin') > notch('nila') && notch('nila') > 0);
});
