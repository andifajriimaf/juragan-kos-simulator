import { DefaultLoadingManager } from 'three';
import { installAssetLoadDiagnostics } from './assetLoadDiagnostics.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { polishGltfMaterials } from './gltfMaterialPolish';

installAssetLoadDiagnostics(DefaultLoadingManager);

/**
 * Creates a GLTFLoader with the meshopt decoder registered.
 * Sebagian .glb (karakter smooth, warung pecel) memakai EXT_meshopt_compression —
 * tanpa decoder ini GLTFLoader melempar "setMeshoptDecoder must be called before
 * loading compressed files" dan model jatuh ke fallback. Decoder WASM-nya butuh
 * izin 'wasm-unsafe-eval' di CSP (sudah ada di index.html).
 *
 * Setiap model yang selesai dimuat juga dipoles materialnya (anisotropi, envMapIntensity,
 * clamp roughness/metalness) supaya menyatu dengan pencahayaan PBR game.
 */
export function createGltfLoader(): GLTFLoader {
  const loader = new GLTFLoader();
  loader.setMeshoptDecoder(MeshoptDecoder);

  const origLoad = loader.load.bind(loader);
  loader.load = (url, onLoad, onProgress, onError) => {
    origLoad(
      url,
      (gltf) => {
        polishGltfMaterials(gltf.scene);
        onLoad(gltf);
      },
      onProgress,
      onError
    );
  };

  // Three.Loader.loadAsync already delegates to the wrapped load above.
  return loader;
}
