import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';

/**
 * Post-processing ringan untuk desktop (bukan untuk HP / mode Grafis Ringan):
 * - color grading halus (saturasi + kontras lembut)
 * - vignette tipis agar fokus ke tengah layar
 * Urutan: RenderPass (linear) → GradeShader (linear) → OutputPass (tone map ACES +
 * konversi sRGB, memakai renderer.toneMapping / toneMappingExposure yang sudah ada).
 */
export interface PostProcessRig {
  render(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

const GradeShader = {
  uniforms: {
    tDiffuse: { value: null as THREE.Texture | null },
    saturation: { value: 1.05 },
    vignetteStrength: { value: 0.22 },
    /// Sedikit dinginkan bayangan, hangatkan cahaya — kesan foto, bukan plastik.
    toneWarmth: { value: 0.012 },
  },
  vertexShader: /* glsl */ `
    varying vec2 vUv;
    void main() {
      vUv = uv;
      gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    }
  `,
  fragmentShader: /* glsl */ `
    uniform sampler2D tDiffuse;
    uniform float saturation;
    uniform float vignetteStrength;
    uniform float toneWarmth;
    varying vec2 vUv;

    void main() {
      vec4 texel = texture2D(tDiffuse, vUv);
      vec3 col = texel.rgb;

      // Saturasi berbasis luminans (resep Rec.709)
      float luma = dot(col, vec3(0.2126, 0.7152, 0.0722));
      col = mix(vec3(luma), col, saturation);

      // Grading suhu sangat tipis: hanya menggeser sedikit kanal merah/biru
      col.r += luma * toneWarmth;
      col.b -= luma * toneWarmth * 0.6;

      // Vignette radial (mulai redup di 55% radius)
      vec2 d = vUv - vec2(0.5);
      float r2 = dot(d, d);
      float vig = 1.0 - vignetteStrength * smoothstep(0.18, 0.62, r2);
      col *= vig;

      gl_FragColor = vec4(max(col, 0.0), texel.a);
    }
  `,
};

export function createPostProcess(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.Camera
): PostProcessRig {
  const size = renderer.getSize(new THREE.Vector2());
  const pixelRatio = renderer.getPixelRatio();
  const width = Math.max(1, Math.round(size.x * pixelRatio));
  const height = Math.max(1, Math.round(size.y * pixelRatio));

  // Render target HDR + MSAA (WebGL2) supaya hasil post-process tetap tanpa gerigi.
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: 4,
  });

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(size.x, size.y);

  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const gradePass = new ShaderPass(GradeShader);
  composer.addPass(gradePass);

  const outputPass = new OutputPass();
  composer.addPass(outputPass);

  return {
    render: () => composer.render(),
    resize(w: number, h: number, dpr: number) {
      composer.setPixelRatio(dpr);
      composer.setSize(Math.max(1, w), Math.max(1, h));
    },
    dispose() {
      composer.dispose();
      rt.dispose();
    },
  };
}
