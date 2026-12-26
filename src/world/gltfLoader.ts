import * as THREE from 'three';
import { DefaultLoadingManager } from 'three';
import { installAssetLoadDiagnostics } from './assetLoadDiagnostics.ts';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { KTX2Loader } from 'three/examples/jsm/loaders/KTX2Loader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { polishGltfMaterials } from './gltfMaterialPolish';
import { getGltfTextureMaxSize } from './gltfTextureBudget.ts';
import { selectNatureTextures } from './natureTextureVariants.ts';

installAssetLoadDiagnostics(DefaultLoadingManager);

let ktx2Loader: KTX2Loader | null = null;

/**
 * Aktifkan dukungan KTX2/Basis (KHR_texture_basisu) untuk semua GLTFLoader.
 * Dipanggil sekali setelah renderer WebGL siap; transcoder diambil dari public/basis/.
 */
export function configureGltfKtx2Support(renderer: THREE.WebGLRenderer): void {
  if (ktx2Loader) return;
  ktx2Loader = new KTX2Loader().setTranscoderPath('./basis/').detectSupport(renderer);
}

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
  loader.register((parser) => ({
    name: 'KosKitaNatureTextures',
    beforeRoot() {
      selectNatureTextures(parser.options.path, parser.json, getGltfTextureMaxSize());
      return null;
    },
  }));
  loader.setMeshoptDecoder(MeshoptDecoder);
  if (ktx2Loader) loader.setKTX2Loader(ktx2Loader);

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
