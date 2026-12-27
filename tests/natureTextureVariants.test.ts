import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { selectNatureTextures } from '../src/world/natureTextureVariants.ts';
import { computeBudgetedTextureSize } from '../src/world/gltfTextureBudget.ts';

const path = './models/props/nature-pack/';
const root = resolve('public', path);
function pngSize(file: string) {
  const bytes = readFileSync(resolve(root, file), 'latin1').slice(0, 24);
  assert.equal(bytes.slice(1, 4), 'PNG');
  const header = new DataView(Uint8Array.from(bytes, (c) => c.charCodeAt(0)).buffer);
  return { width: header.getUint32(16), height: header.getUint32(20) };
}

test('varian HP tersedia dan sesuai anggaran tekstur setiap glTF alam', () => {
  const names = new Set<string>();
  for (const file of readdirSync(root, { withFileTypes: true })) {
    if (!file.isFile() || !file.name.endsWith('.gltf')) continue;
    const model: { images?: { uri: string }[] } = JSON.parse(readFileSync(resolve(root, file.name), 'utf8'));
    for (const image of model.images ?? []) names.add(image.uri);
  }
  assert.ok(names.has('Bark_NormalTree_Normal.png'));
  for (const uri of names) {
    const { width, height } = pngSize(uri);
    for (const budget of [0, 256, 512]) {
      const image = { uri };
      selectNatureTextures(path, { images: [image] }, budget);
      assert.deepEqual(pngSize(image.uri), computeBudgetedTextureSize(width, height, budget), uri);
      if (budget === 0) assert.equal(image.uri, uri);
    }
  }
});

test('URL relatif, subpath, gambar tertanam dan paket lain tetap aman', () => {
  const json = { images: [{ uri: 'Leaves.png' }, { uri: 'other.png' }, { bufferView: 2 }] };
  const initial = structuredClone(json);
  selectNatureTextures('./models/pets/', json, 256);
  selectNatureTextures(path, json, 128);
  assert.deepEqual(json, initial);
  selectNatureTextures('https://example.org/dev/models/props/nature-pack/', json, 256);
  selectNatureTextures(path, json, 256);
  assert.deepEqual(json.images, [{ uri: '256/Leaves.png' }, { uri: 'other.png' }, { bufferView: 2 }]);
});
