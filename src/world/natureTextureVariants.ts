// Tekstur ini sudah diperkecil sebelum distribusi. Jangan mengubah URL model,
// buffer, tekstur desktop, atau PNG milik paket lain.
const MOBILE_PNG = new Set([
  'Bark_NormalTree.png', 'Bark_NormalTree_Normal.png',
  'Bark_DeadTree.png', 'Bark_DeadTree_Normal.png',
  'Leaves.png', 'Leaves_NormalTree_C.png', 'Leaves_TwistedTree_C.png',
  'Leaf_Pine_C.png', 'Flowers.png', 'Grass.png', 'Mushrooms.png',
  'PathRocks_Diffuse.png', 'Rocks_Diffuse.png',
]);

/** Dijalankan pada JSON lokal parser sebelum Three.js memulai unduhan gambar. */
export function selectNatureTextures(path: string, json: unknown, maxSize: number): void {
  if (maxSize !== 256 && maxSize !== 512) return;
  if (!/(?:^|\/)models\/props\/nature-pack\/$/.test(path)) return;
  if (!json || typeof json !== 'object' || !('images' in json) || !Array.isArray(json.images)) return;
  for (const entry of json.images as unknown[]) {
    if (!entry || typeof entry !== 'object' || !('uri' in entry)) continue;
    const name = entry.uri;
    if (typeof name !== 'string' || !MOBILE_PNG.has(name)) continue;
    if (maxSize === 512 && name === 'Grass.png') continue; // Sumber aslinya sudah 512 px.
    entry.uri = `${maxSize}/${name}`;
  }
}
