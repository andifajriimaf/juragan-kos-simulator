import {test} from 'node:test';
import assert from 'node:assert/strict';
import {expansionRows} from '../src/world/sideZone/expansionGarden.ts';

test('expansion rows use two reusable geometries within the mobile triangle budget', () => {
  const {beds, leaves, mat} = expansionRows();
  try {
    let triangles = 0;
    for (const geo of [beds, leaves]) {
      const position = geo.getAttribute('position');
      assert.equal(geo.getAttribute('color').count, position.count);
      assert.equal(geo.getAttribute('normal').count, position.count);
      for (const n of position.array) assert.ok(Number.isFinite(n));
      triangles += position.count / 3;
      geo.computeBoundingBox();
      assert.ok(geo.boundingBox!.min.x > -11 && geo.boundingBox!.max.x < 11);
      assert.ok(geo.boundingBox!.min.z > -.5 && geo.boundingBox!.max.z < .5);
    }
    assert.ok(triangles < 1600, String(triangles));
  } finally {
    beds.dispose();
    leaves.dispose();
    mat.dispose();
  }
});
