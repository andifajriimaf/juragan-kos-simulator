import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { FXAAShader } from 'three/examples/jsm/shaders/FXAAShader.js';
import { FullScreenQuad, Pass } from 'three/examples/jsm/postprocessing/Pass.js';

/**
 * Post-processing ringan untuk desktop & HP non-ringan:
 * - RenderPass (linear)
 * - UnrealBloomPass tipis → lampu taman, lampu teras, & jendela malam menyala
 * - GradeShader (saturasi + vignette tipis)
 * - OutputPass (tone map ACES + konversi sRGB, ikut renderer.toneMappingExposure)
 * - FXAA (penghalus tepi di layar)
 * - TemporalAA: saat kamera & dunia diam, kamera di-jitter subpiksel dan frame
 *   dirata-rata temporal (8 sampel) → tepi halus tanpa ghosting.
 * Di HP, MSAA & bloom lebih ringan supaya GPU tetap dingin.
 */
export interface PostProcessRig {
  render(): void;
  resize(width: number, height: number, pixelRatio: number): void;
  /** Tandai apakah kamera & dunia benar-benar diam (untuk temporal AA). */
  setStill(still: boolean): void;
  dispose(): void;
}

export interface PostProcessOptions {
  /** HP: MSAA dilewati & bloom lebih tipis. */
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

const FullscreenVert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const CopyFrag = /* glsl */ `
  uniform sampler2D tDiffuse;
  varying vec2 vUv;
  void main() {
    gl_FragColor = texture2D(tDiffuse, vUv);
  }
`;

const TemporalBlendFrag = /* glsl */ `
  uniform sampler2D tCurrent;
  uniform sampler2D tHistory;
  uniform float historyWeight;
  varying vec2 vUv;
  void main() {
    vec4 cur = texture2D(tCurrent, vUv);
    vec4 hist = texture2D(tHistory, vUv);
    gl_FragColor = mix(cur, hist, historyWeight);
  }
`;

/** Urutan Halton: sebaran sampel subpiksel yang merata untuk 16 frame pertama. */
function halton(index: number, base: number): number {
  let f = 1;
  let r = 0;
  let i = index;
  while (i > 0) {
    f /= base;
    r += f * (i % base);
    i = Math.floor(i / base);
  }
  return r;
}

/**
 * Akumulasi temporal (TAA sederhana): saat kamera diam, proyeksi di-jitter ±0,5 px
 * mengikuti urutan Halton dan frame dirata-rata dengan riwayat sehingga tepi objek
 * menjadi halus. Saat kamera/dunia bergerak, riwayat di-reset dan frame ditampilkan
 * apa adanya (tanpa ghosting). Pass ini adalah pass terakhir (render ke layar).
 */
class TemporalAAPass extends Pass {
  private readonly camera: THREE.PerspectiveCamera;
  private readonly blendMat: THREE.ShaderMaterial;
  private readonly copyMat: THREE.ShaderMaterial;
  private readonly quad: FullScreenQuad;
  private historyA: THREE.WebGLRenderTarget;
  private historyB: THREE.WebGLRenderTarget;
  private frames = 0;
  private still = false;
  private viewW: number;
  private viewH: number;

  constructor(camera: THREE.PerspectiveCamera, width: number, height: number) {
    super();
    this.camera = camera;
    this.needsSwap = false;
    this.viewW = width;
    this.viewH = height;
    this.historyA = new THREE.WebGLRenderTarget(width, height);
    this.historyB = new THREE.WebGLRenderTarget(width, height);
    this.blendMat = new THREE.ShaderMaterial({
      uniforms: {
        tCurrent: { value: null as THREE.Texture | null },
        tHistory: { value: null as THREE.Texture | null },
        historyWeight: { value: 0 },
      },
      vertexShader: FullscreenVert,
      fragmentShader: TemporalBlendFrag,
    });
    this.copyMat = new THREE.ShaderMaterial({
      uniforms: { tDiffuse: { value: null as THREE.Texture | null } },
      vertexShader: FullscreenVert,
      fragmentShader: CopyFrag,
    });
    this.quad = new FullScreenQuad(this.copyMat);
  }

  setStill(still: boolean, viewW: number, viewH: number): void {
    this.still = still;
    this.viewW = viewW;
    this.viewH = viewH;
    if (!still) this.frames = 0;
  }

  reset(): void {
    this.frames = 0;
    this.still = false;
  }

  setSize(width: number, height: number): void {
    this.historyA.setSize(width, height);
    this.historyB.setSize(width, height);
  }

  render(
    renderer: THREE.WebGLRenderer,
    _writeBuffer: THREE.WebGLRenderTarget,
    readBuffer: THREE.WebGLRenderTarget
  ): void {
    const quad = this.quad;
    if (!this.still) {
      this.camera.clearViewOffset();
      this.copyMat.uniforms.tDiffuse.value = readBuffer.texture;
      quad.material = this.copyMat;
      renderer.setRenderTarget(null);
      quad.render(renderer);
      return;
    }

    const n = this.frames;
    const jx = halton(n + 1, 2) - 0.5;
    const jy = halton(n + 1, 3) - 0.5;
    this.camera.setViewOffset(this.viewW, this.viewH, jx, jy, this.viewW, this.viewH);

    const readHist = this.historyA;
    const writeHist = this.historyB;
    // 8 sampel subpiksel: cukup untuk tepi halus, tapi tetap pendek agar animasi
    // idle (napas/gestur) tidak ikut kabur.
    const capped = Math.min(7, n);
    const weight = capped === 0 ? 0 : capped / (capped + 1);

    this.blendMat.uniforms.tCurrent.value = readBuffer.texture;
    this.blendMat.uniforms.tHistory.value = readHist.texture;
    this.blendMat.uniforms.historyWeight.value = weight;
    quad.material = this.blendMat;

    // Hasil blend ditulis ke layar & ke riwayat (target berbeda) — tanpa feedback loop.
    renderer.setRenderTarget(writeHist);
    quad.render(renderer);
    renderer.setRenderTarget(null);
    quad.render(renderer);

    this.historyA = writeHist;
    this.historyB = readHist;
    this.frames = capped + 1;
  }

  dispose(): void {
    this.historyA.dispose();
    this.historyB.dispose();
    this.blendMat.dispose();
    this.copyMat.dispose();
    this.quad.dispose();
  }
}

export function createPostProcess(
  renderer: THREE.WebGLRenderer,
  scene: THREE.Scene,
  camera: THREE.PerspectiveCamera,
  options: PostProcessOptions = {}
): PostProcessRig {
  const mobile = options.mobile === true;
  const size = renderer.getSize(new THREE.Vector2());
  const pixelRatio = renderer.getPixelRatio();
  let viewW = Math.max(1, Math.round(size.x * pixelRatio));
  let viewH = Math.max(1, Math.round(size.y * pixelRatio));

  // Render target HDR + MSAA 4× (desktop). Di HP tanpa MSAA supaya hemat bandwidth.
  const rt = new THREE.WebGLRenderTarget(viewW, viewH, {
    type: THREE.HalfFloatType,
    samples: mobile ? 0 : 4,
  });

  const composer = new EffectComposer(renderer, rt);
  composer.setPixelRatio(pixelRatio);
  composer.setSize(size.x, size.y);

  composer.addPass(new RenderPass(scene, camera));

  // Bloom tipis: hanya piksel paling terang (lampur/jendela) yang mekar.
  // Di HP kekuatan & radiusnya lebih kecil supaya GPU tetap adem.
  const bloomPass = new UnrealBloomPass(
    new THREE.Vector2(size.x, size.y),
    mobile ? 0.12 : 0.16,
    mobile ? 0.32 : 0.4,
    0.86
  );
  composer.addPass(bloomPass);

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

  const temporalPass = new TemporalAAPass(camera, viewW, viewH);
  composer.addPass(temporalPass);

  return {
    render() {
      // Count the entire frame, including shadow, bloom and fullscreen passes.
      const info = renderer.info;
      const autoReset = info.autoReset;
      info.autoReset = false;
      info.reset();
      try {
        composer.render();
      } finally {
        info.autoReset = autoReset;
      }
    },
    resize(w: number, h: number, dpr: number) {
      viewW = Math.max(1, Math.round(w * dpr));
      viewH = Math.max(1, Math.round(h * dpr));
      composer.setPixelRatio(dpr);
      composer.setSize(Math.max(1, w), Math.max(1, h));
      setFxaaResolution(w, h, dpr);
      temporalPass.reset();
    },
    setStill(still: boolean) {
      temporalPass.setStill(still, viewW, viewH);
      // FXAA already outputs the complete image. No redundant fullscreen copy
      // while moving; clear temporal jitter before drawing the next scene.
      temporalPass.enabled = still;
      if (!still && camera.view?.enabled) camera.clearViewOffset();
    },
    dispose() {
      // EffectComposer disposes its own buffers/copy pass, not user passes.
      // Each bloom/AA/history target must be released on map switches.
      for (const pass of composer.passes) pass.dispose();
      composer.dispose();
    },
  };
}
