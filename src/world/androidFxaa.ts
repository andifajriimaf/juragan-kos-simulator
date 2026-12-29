import * as THREE from 'three';
import { FullScreenQuad } from 'three/examples/jsm/postprocessing/Pass.js';
import type { PostProcessRig } from './postProcess.ts';

// FXAA arah pendek. Lima sampel untuk area datar, empat tambahan hanya di tepi.
// Input sudah melewati tone mapping dan konversi sRGB dari render langsung.
const fragmentShader = `
  uniform sampler2D frame;
  uniform vec2 pixel;
  varying vec2 vUv;
  float luma(vec3 rgb) { return dot(rgb, vec3(0.299, 0.587, 0.114)); }
  vec3 sampleAt(vec2 offset) { return texture2D(frame, vUv + offset).rgb; }

  void main() {
    vec3 center = sampleAt(vec2(0.0));
    float nw = luma(sampleAt(vec2(-pixel.x, pixel.y)));
    float ne = luma(sampleAt(pixel));
    float sw = luma(sampleAt(-pixel));
    float se = luma(sampleAt(vec2(pixel.x, -pixel.y)));
    float lo = min(luma(center), min(min(nw, ne), min(sw, se)));
    float hi = max(luma(center), max(max(nw, ne), max(sw, se)));
    if (hi - lo < max(0.05, hi * 0.125)) {
      gl_FragColor = vec4(center, 1.0);
      return;
    }
    vec2 tangent = vec2(nw + ne - sw - se, nw + sw - ne - se);
    float bias = max((nw + ne + sw + se) / 32.0, 1.0 / 128.0);
    vec2 span = clamp(tangent / (min(abs(tangent.x), abs(tangent.y)) + bias), -4.0, 4.0) * pixel;
    vec3 inner = 0.5 * (sampleAt(-span / 6.0) + sampleAt(span / 6.0));
    vec3 outer = 0.5 * inner + 0.25 * (sampleAt(-span * 0.5) + sampleAt(span * 0.5));
    float y = luma(outer);
    gl_FragColor = vec4(y < lo || y > hi ? inner : outer, 1.0);
  }
`;

export function createAndroidFxaa(
  renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.Camera
): PostProcessRig {
  const size = new THREE.Vector2();
  const pixel = new THREE.Vector2();
  const frame: { value: THREE.FramebufferTexture | null } = { value: null };
  const material = new THREE.ShaderMaterial({
    uniforms: { frame, pixel: { value: pixel } },
    vertexShader: `varying vec2 vUv;
      void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }`,
    fragmentShader,
    depthTest: false, depthWrite: false, toneMapped: false,
  });
  const screen = new FullScreenQuad(material);

  return {
    resize() {
      renderer.getDrawingBufferSize(size);
      size.clampScalar(1, Infinity);
      if (frame.value && frame.value.image.width === size.x && frame.value.image.height === size.y) return;
      frame.value?.dispose();
      frame.value = new THREE.FramebufferTexture(size.x, size.y);
      frame.value.minFilter = frame.value.magFilter = THREE.LinearFilter;
      pixel.set(1 / size.x, 1 / size.y);
    },
    render() {
      renderer.render(scene, camera);
      if (!frame.value) return;
      renderer.copyFramebufferToTexture(frame.value);
      // Pertahankan statistik dunia dan tambahkan satu segitiga layar penuh.
      const reset = renderer.info.autoReset;
      renderer.info.autoReset = false;
      try {
        screen.render(renderer);
      } finally {
        renderer.info.autoReset = reset;
      }
    },
    setStill() {}, // Tanpa riwayat frame atau jitter kamera.
    dispose() {
      frame.value?.dispose();
      frame.value = null;
      material.dispose();
      screen.dispose();
    },
  };
}
