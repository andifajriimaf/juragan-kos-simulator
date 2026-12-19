import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';

/**
 * Post-processing ringan untuk desktop & HP non-ringan:
 * - RenderPass (linear)
 * - UnrealBloomPass tipis (desktop saja) → lampu taman, lampu teras, & jendela
 *   malam terlihat benar-benar menyala
 * - GradeShader (saturasi + vignette tipis)
 * - OutputPass (tone map ACES + konversi sRGB, ikut renderer.toneMappingExposure)
 * - FXAA (penghalus tepi di layar)
 * Di HP, bloom & MSAA dimatikan supaya GPU tetap dingin.
 */
export interface PostProcessRig {
  render(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  dispose(): void;
}

export interface PostProcessOptions {
  /** HP: bloom & MSAA dilewati — hanya grade + FXAA. */
  mobile?: boolean;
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
  camera: THREE.Camera,
  options: PostProcessOptions = {}
): PostProcessRig {
  const mobile = options.mobile === true;
  const size = renderer.getSize(new THREE.Vector2());
  const pixelRatio = renderer.getPixelRatio();
  const width = Math.max(1, Math.round(size.x * pixelRatio));
  const height = Math.max(1, Math.round(size.y * pixelRatio));

  // Render target HDR + MSAA 4× (desktop). Di HP tanpa MSAA supaya hemat bandwidth.
  const rt = new THREE.WebGLRenderTarget(width, height, {
    type: THREE.HalfFloatType,
    samples: mobile ? 0 : 4,
  });

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(size.x, size.y);

  composer.addPass(new RenderPass(scene, camera));

  if (!mobile) {
    // Bloom tipis: hanya piksel paling terang (lampur/jendela) yang mekar.
    const bloomPass = new UnrealBloomPass(new THREE.Vector2(size.x, size.y), 0.16, 0.4, 0.86);
    composer.addPass(bloomPass);
  }

  composer.addPass(new ShaderPass(GradeShader));

  // Tone mapping + konversi sRGB harus sebelum FXAA (FXAA bekerja di ruang layar).
  composer.addPass(new OutputPass());

  const fxaaPass = new ShaderPass(FXAAShader);
  const setFxaaResolution = (w: number, h: number, dpr: number): void => {
    const uniform = fxaaPass.material.uniforms['resolution'];
    if (uniform && uniform.value instanceof THREE.Vector2) {
      uniform.value.set(1 / Math.max(1, w * dpr), 1 / Math.max(1, h * dpr));
    }
  };
  setFxaaResolution(size.x, size.y, pixelRatio);
  composer.addPass(fxaaPass);

  return {
    render: () => composer.render(),
    resize(w: number, h: number, dpr: number) {
      composer.setPixelRatio(dpr);
      composer.setSize(Math.max(1, w), Math.max(1, h));
      setFxaaResolution(w, h, dpr);
    },
    dispose() {
      composer.dispose();
      rt.dispose();
    },
  };
}
