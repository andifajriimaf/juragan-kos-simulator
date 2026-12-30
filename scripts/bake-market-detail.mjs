// node --experimental-strip-types scripts/bake-market-detail.mjs
// Rebuild after editing the market GLBs or axle merging. Index data only.
import { readFile, readdir, writeFile } from 'node:fs/promises';
import { MeshoptEncoder, MeshoptSimplifier } from 'meshoptimizer';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { marketAxles } from '../src/world/sideZone/marketAxles.ts';

await Promise.all([MeshoptEncoder.ready, MeshoptSimplifier.ready]);
const loader = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
loader.register(parser => ({
  name: 'geometry-only',
  beforeRoot() {
    for (const mesh of parser.json.meshes) {
      for (const primitive of mesh.primitives) delete primitive.material;
    }
  },
}));
async function read(path) {
  const data = await readFile('public/models/' + path + '.glb');
  return (await loader.parseAsync(Uint8Array.from(data).buffer, '')).scene;
}

const chunks = [];
function bake(key, mesh, fraction, error) {
  const { position, normal, uv, skinIndex, skinWeight, color } = mesh.geometry.attributes;
  const indices = new Uint32Array(mesh.geometry.index.array);
  if (position.count > 65536) throw Error(key);
  const pos = new Float32Array(position.count * 3);
  const features = new Float32Array(position.count * 11);
  for (let i = 0; i < position.count; i++) {
    for (let j = 0; j < 3; j++) {
      pos[i*3+j] = position.getComponent(i, j);
      features[i*11+j] = normal?.getComponent(i, j) ?? 0;
      features[i*11+3+j] = color?.getComponent(i, j) ?? 0;
    }
    features[i*11+6] = uv?.getX(i) ?? 0;
    features[i*11+7] = uv?.getY(i) ?? 0;
    // Same joint weighting as bake-actor-lod. Keep hands and clothing attached.
    if (skinIndex) for (let j = 0; j < 4; j++) {
      const bone = skinIndex.getComponent(i, j), weight = skinWeight.getComponent(i, j);
      for (let k = 0; k < 3; k++) features[i*11+8+k] += weight * Math.sin((bone+1)*(k+1)*2.4);
    }
  }
  const [lod] = MeshoptSimplifier.simplifyWithAttributes(indices, pos, 3, features, 11,
    [.02,.02,.02,.12,.12,.12,.12,.12,.08,.08,.08], null,
    3*Math.ceil(indices.length*fraction/3), error, ['Regularize']);
  if (!lod.length || lod.length >= indices.length || lod.some(i => i >= position.count)) throw Error(key);
  const bytes = MeshoptEncoder.encodeIndexBuffer(new Uint8Array(lod.buffer, lod.byteOffset, lod.byteLength), lod.length, 4);
  const header = Buffer.alloc(20);
  [key.length, position.count, indices.length, lod.length, bytes.length].forEach((v,i) => header.writeUInt32LE(v,i*4));
  chunks.push(header, Buffer.from(key), bytes);
  console.log(key, indices.length/3, lod.length/3);
}

for (const file of (await readdir('public/models/market-v4')).sort()) {
  if (!file.endsWith('.glb')) continue;
  const id = file.slice(0,-4);
  const scene = await read('market-v4/' + id);
  scene.traverse(mesh => {
    if (mesh.isSkinnedMesh) bake(id, mesh, .16, .023);
    else if (id === 'shops' && mesh.isMesh && !mesh.name.endsWith('_glow')) bake(mesh.name, mesh, .5, .006);
  });
}
for (const id of ['mpv', 'van']) {
  const scene = await read('vehicles/cozy-' + id);
  bake(id, scene.getObjectByName('Body'), .44, .008);
  const axles = marketAxles(['FL','FR','BL','BR'].map(name => scene.getObjectByName('Wheel_' + name)));
  if (axles.length !== 2) throw Error('Unmerged axles');
  axles.forEach((wheel,i) => bake(id + i, wheel, .38, .012));
}
await writeFile('public/models/lod/market-detail-v1.bin', Buffer.concat(chunks));
