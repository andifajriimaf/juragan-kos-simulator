import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';

function record(value: unknown): Record<string, unknown> {
  assert.ok(value !== null && typeof value === 'object' && !Array.isArray(value));
  return value as Record<string, unknown>;
}

function records(value: unknown): Record<string, unknown>[] {
  assert.ok(Array.isArray(value));
  return value.map(record);
}

function integer(value: unknown): number {
  assert.ok(typeof value === 'number' && Number.isSafeInteger(value) && value >= 0);
  return value;
}

function readGlb(name: string): Record<string, unknown> {
  // The project's minimal node:fs declaration exposes string reads only.
  // Latin-1 maps every byte 1:1, avoiding a new dependency or global type shim.
  const raw = readFileSync(`public/models/props/${name}`, 'latin1');
  const bytes = Uint8Array.from(raw, char => char.charCodeAt(0));
  const header = new DataView(bytes.buffer);
  assert.equal(raw.slice(0, 4), 'glTF');
  assert.equal(header.getUint32(4, true), 2);
  assert.equal(header.getUint32(8, true), bytes.length);
  const len = header.getUint32(12, true);
  assert.equal(raw.slice(16, 20), 'JSON');
  assert.equal(raw.slice(24 + len, 27 + len), 'BIN');
  return record(JSON.parse(new TextDecoder().decode(bytes.subarray(20, 20 + len))));
}

const budgets = [
  { name: 'bed.glb', primitives: 10, triangles: 4744 },
  { name: 'fan_room.glb', primitives: 7, triangles: 4816 },
  { name: 'chair_eames.glb', primitives: 4, triangles: 2024 },
  { name: 'basin.glb', primitives: 10, triangles: 2624 },
] as const;

for (const budget of budgets) {
  test(`${budget.name} keeps its original topology and static primitive budget`, () => {
    const glb = readGlb(budget.name);
    const accessors = records(glb.accessors);
    const primitives = records(glb.meshes).flatMap(mesh => records(mesh.primitives));
    let triangles = 0;
    for (const primitive of primitives) {
      assert.equal(primitive.mode ?? 4, 4);
      const attrs = record(primitive.attributes);
      const index = integer(primitive.indices ?? attrs.POSITION);
      const accessor = accessors[index];
      assert.ok(accessor);
      triangles += integer(accessor.count) / 3;
    }
    assert.equal(triangles, budget.triangles);
    assert.ok(primitives.length <= budget.primitives);
  });
}

test('premium bed sheet remains a separately addressable mesh', () => {
  const glb = readGlb('bed.glb');
  const sheets = records(glb.nodes).filter(node => node.name === 'Plane001');
  assert.equal(sheets.length, 1);
  const mesh = records(glb.meshes)[integer(sheets[0]?.mesh)];
  assert.ok(mesh);
  const primitives = records(mesh.primitives);
  assert.equal(primitives.length, 1);
  const material = records(glb.materials)[integer(primitives[0]?.material)];
  assert.equal(material?.name, 'duvet_blue');
});

test('fan blades retain three distinct transparent primitives', () => {
  const glb = readGlb('fan_room.glb');
  const materials = records(glb.materials);
  const primitives = records(glb.meshes).flatMap(mesh => records(mesh.primitives));
  const blended = primitives.filter(primitive => materials[integer(primitive.material)]?.alphaMode === 'BLEND');
  assert.equal(blended.length, 3);
  for (const primitive of blended) {
    assert.equal(materials[integer(primitive.material)]?.name, 'fan_blades');
  }
});
