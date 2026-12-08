import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

/** Creates a standard GLTFLoader for un-quantized .glb assets. */
export function createGltfLoader(): GLTFLoader {
  return new GLTFLoader();
}
