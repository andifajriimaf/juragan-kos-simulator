import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';

/**
 * Creates a GLTFLoader with the meshopt decoder registered.
 * Sebagian .glb (karakter smooth, warung pecel) memakai EXT_meshopt_compression —
 * tanpa decoder ini GLTFLoader melempar "setMeshoptDecoder must be called before
 * loading compressed files" dan model jatuh ke fallback. Decoder WASM-nya butuh
 * izin 'wasm-unsafe-eval' di CSP (sudah ada di index.html).
 */
export function createGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);
  return loader;
}
