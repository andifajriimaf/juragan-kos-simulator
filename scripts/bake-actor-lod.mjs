// Run with node scripts/bake-actor-lod.mjs after changing a character GLB.
// Only index buffers are generated. Never rewrite the source model or animations.
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';

const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(parser => ({
  name: 'geometry-only',
  beforeRoot() {
    for (const mesh of parser.json.meshes) {
      for (const primitive of mesh.primitives) delete primitive.material;
    }
  },
}));

function simplify(geo, pet) {
  const { position, normal, uv, skinIndex, skinWeight } = geo.attributes;
  const indices = new Uint32Array(geo.index.array);
  const positions = new Float32Array(position.count * 3);
  const attrs = new Float32Array(position.count * 8);
  for (let i = 0; i < position.count; i++) {
    for (let j = 0; j < 3; j++) {
      positions[i * 3 + j] = position.getComponent(i, j);
      attrs[i * 8 + j] = normal.getComponent(i, j);
    }
    attrs[i * 8 + 3] = uv?.getX(i) ?? 0;
    attrs[i * 8 + 4] = uv?.getY(i) ?? 0;
    // Preserve joint transitions without treating bone IDs as spatial coordinates.
    for (let j = 0; j < 4; j++) {
      const bone = skinIndex.getComponent(i, j);
      const weight = skinWeight.getComponent(i, j);
      for (let k = 0; k < 3; k++) attrs[i * 8 + 5 + k] += weight * Math.sin((bone + 1) * (k + 1) * 2.4);
    }
  }
  // Keep the layered eyes, highlights and muzzle intact on the two pet rigs.
  const lock = pet ? Uint8Array.from({ length: position.count }, (_, i) =>
    Number(position.getY(i) > 0.26 && position.getZ(i) > 0.25)) : null;
  const target = Math.min(indices.length, 3 * Math.max(160, Math.round(indices.length * 0.38 / 3)));
  const [lod] = MeshoptSimplifier.simplifyWithAttributes(
    indices, positions, 3, attrs, 8,
    [0.025, 0.025, 0.025, 0.16, 0.16, 0.08, 0.08, 0.08], lock, target, 0.012, ['Regularize']
  );
  if (!lod.length || lod.some(v => v >= position.count)) throw new Error('Invalid LOD');
  return lod;
}

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
await mkdir('public/models/lod', { recursive: true });
for (const folder of ['characters', 'npcs', 'smooth', 'warga', 'pets', 'market-v4']) {
  for (const file of (await readdir('public/models/' + folder)).sort()) {
    if (!file.endsWith('.glb') || file === 'shops.glb') continue;
    const source = await readFile('public/models/' + folder + '/' + file);
    const { scene } = await loader.parseAsync(source.buffer.slice(source.byteOffset, source.byteOffset + source.length), '');
    const chunks = [];
    let before = 0, after = 0;
    scene.traverse(mesh => {
      if (!mesh.isSkinnedMesh) return;
      const geo = mesh.geometry;
      const lod = simplify(geo, folder === 'pets');
      const bytes = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(lod.buffer, lod.byteOffset, lod.byteLength), lod.length, 4);
      const header = Buffer.alloc(16);
      header.writeUInt32LE(geo.attributes.position.count, 0);
      header.writeUInt32LE(geo.index.count, 4);
      header.writeUInt32LE(lod.length, 8);
      header.writeUInt32LE(bytes.length, 12);
      chunks.push(header, bytes);
      before += geo.index.count / 3;
      after += lod.length / 3;
    });
    if (!chunks.length) throw new Error('Missing skin ' + file);
    const data = Buffer.concat(chunks);
    await writeFile('public/models/lod/' + folder + '-' + file.replace('.glb', '.bin'), data);
    console.log(folder, file, before, after, data.length);
  }
}
