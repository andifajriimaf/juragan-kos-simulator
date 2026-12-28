import * as THREE from 'three';

/**
 * Snapshot parameter langit untuk membangun environment map PMREM prosedural.
 * Semua field direuse sebagai scratch object dari KosWorld agar nol alokasi per frame.
 */
export interface SkyEnvParams {
  top: THREE.Color;
  horizon: THREE.Color;
  ground: THREE.Color;
  sunDir: THREE.Vector3;
  sunStrength: number;
  warmBounceStrength: number;
}

/**
 * Cek murni apakah perubahan warna langit / arah matahari cukup signifikan untuk
 * membangun ulang PMREM (ambang lebar supaya hanya berjalan beberapa kali per hari in-game).
 */
export function shouldRebuildEnvMap(
  prevTopR: number,
  prevTopG: number,
  prevTopB: number,
  nextTopR: number,
  nextTopG: number,
  nextTopB: number,
  prevHorR: number,
  prevHorG: number,
  prevHorB: number,
  nextHorR: number,
  nextHorG: number,
  nextHorB: number,
  sunDotDelta: number,
  prevSunStrength: number,
  nextSunStrength: number,
  prevGroundR = 0,
  prevGroundG = 0,
  prevGroundB = 0,
  nextGroundR = prevGroundR,
  nextGroundG = prevGroundG,
  nextGroundB = prevGroundB,
  prevWarmBounce = 0,
  nextWarmBounce = prevWarmBounce
): boolean {
  const dTop =
    Math.abs(nextTopR - prevTopR) + Math.abs(nextTopG - prevTopG) + Math.abs(nextTopB - prevTopB);
  const dHor =
    Math.abs(nextHorR - prevHorR) + Math.abs(nextHorG - prevHorG) + Math.abs(nextHorB - prevHorB);
  const dGround =
    Math.abs(nextGroundR - prevGroundR) +
    Math.abs(nextGroundG - prevGroundG) +
    Math.abs(nextGroundB - prevGroundB);
  const dStrength = Math.abs(nextSunStrength - prevSunStrength);
  const dWarm = Math.abs(nextWarmBounce - prevWarmBounce);
  return dTop > 0.16 || dHor > 0.16 || dGround > 0.16 || sunDotDelta > 0.35 || dStrength > 0.35 || dWarm > 0.2;
}

const ENV_VERTEX_SHADER = /* glsl */ `
  varying vec3 vWorldPos;
  void main() {
    vWorldPos = position;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

export const ENV_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 bottomColor;
  uniform vec3 sunDir;
  uniform float sunStrength;
  uniform float warmBounce;
  varying vec3 vWorldPos;

  void main() {
    float vLen = length(vWorldPos);
    vec3 dir = vLen > 1e-5 ? vWorldPos / vLen : vec3(0.0, 1.0, 0.0);
    float h = dir.y;
    float upH = max(clamp(h, 0.0, 1.0), 1e-4);
    float downH = max(clamp(-h, 0.0, 1.0), 1e-4);
    vec3 col = h >= 0.0
      ? mix(horizonColor, topColor, pow(upH, 0.56))
      : mix(horizonColor, bottomColor, pow(downH, 0.48));

    // Pita awan lembut (tanpa tekstur) supaya pantulan di air, keramik, & logam terasa organik.
    float cloudBand = smoothstep(0.06, 0.52, h) * (1.0 - smoothstep(0.55, 0.94, h));
    float cloudWave = 0.5 + 0.5 * sin(dir.x * 5.2 + dir.z * 3.1) * cos(dir.z * 4.4 - dir.x * 2.3);
    col += mix(horizonColor, vec3(1.0, 0.98, 0.95), 0.5) * cloudBand * cloudWave * 0.14 * (0.25 + 0.75 * sunStrength);

    // Cahaya matahari & Mie glow di sekitar azimuth matahari (redup otomatis saat malam/hujan).
    // Guard pow(0.0, y) agar tidak menghasilkan NaN pada GPU Metal/Adreno/Mali (RGBA16F).
    float sunDot = max(dot(dir, sunDir), 0.0);
    float sunSafe = max(sunDot, 1e-4);
    float sunMask = step(1e-4, sunDot);
    col += vec3(1.0, 0.94, 0.82) * (pow(sunSafe, 28.0) * sunMask) * 1.65 * sunStrength;
    col += vec3(1.0, 0.84, 0.62) * (pow(sunSafe, 5.0) * sunMask) * 0.28 * sunStrength;

    // Pendar hangat lampu teras/jendela di pita horizon rendah saat senja & malam.
    float lanternBand = exp(-abs(h - 0.02) * 10.0);
    float lanternAz = 0.65 + 0.35 * sin(dir.x * 3.0 + dir.z * 2.0);
    col += vec3(1.0, 0.76, 0.44) * lanternBand * lanternAz * 0.38 * warmBounce;

    col = clamp(col, vec3(0.0), vec3(4.0));
    gl_FragColor = vec4(col, 1.0);
  }
`;

/**
 * Fallback ringan untuk material logam (`metalness` tinggi) ketika `scene.environment === null`
 * (mis. mode ringan / context WebGL terbatas). Tanpa envMap, permukaan metalik di PBR Three.js
 * kehilangan refleksi spekular lingkungan dan tampak hitam pekat; helper ini men-clamp `metalness`
 * ke <= maxMetalness dan otomatis memulihkan nilai asli begitu `scene.environment` tersedia lagi.
 */
export function syncSceneMetalnessFallback(scene: THREE.Scene, maxMetalness = 0.25): void {
  const hasEnv = scene.environment !== null;
  scene.traverse((obj) => {
    const mesh = obj as THREE.Mesh;
    if (!mesh.material) return;
    const mats = Array.isArray(mesh.material) ? mesh.material : [mesh.material];
    for (let i = 0; i < mats.length; i++) {
      const m = mats[i] as THREE.MeshStandardMaterial;
      if (typeof m.metalness !== 'number' || !Number.isFinite(m.metalness)) continue;
      if (!hasEnv) {
        if (m.metalness > maxMetalness) {
          if (typeof m.userData.origMetalness !== 'number') {
            m.userData.origMetalness = m.metalness;
          }
          m.metalness = maxMetalness;
          m.userData.clampedMetalness = maxMetalness;
        }
      } else if (typeof m.userData.origMetalness === 'number') {
        // Pulihkan nilai asli hanya jika belum ditimpa oleh tema/sinkronisasi lain (mis. tema Sultan).
        const clamped = typeof m.userData.clampedMetalness === 'number' ? m.userData.clampedMetalness : maxMetalness;
        if (Math.abs(m.metalness - clamped) < 1e-4) {
          m.metalness = m.userData.origMetalness;
        }
        delete m.userData.origMetalness;
        delete m.userData.clampedMetalness;
      }
    }
  });
}

const DEFAULT_MAX_CACHED_ENV_PHASES = 6;

/**
 * Kunci kuantisai kasar fase langit untuk cache PMREM.
 * Hari ke-2, ke-3, dst. langsung mengambil tekstur dari cache (0 ms, nol stall GPU).
 */
export function quantizeSkyEnvKey(sky: SkyEnvParams): string {
  const q = (v: number, step: number) => Math.round(v / step);
  return (
    `${q(sky.top.r, 0.08)},${q(sky.top.g, 0.08)},${q(sky.top.b, 0.08)}|` +
    `${q(sky.horizon.r, 0.08)},${q(sky.horizon.g, 0.08)},${q(sky.horizon.b, 0.08)}|` +
    `${q(sky.ground.r, 0.08)},${q(sky.ground.g, 0.08)},${q(sky.ground.b, 0.08)}|` +
    `${q(sky.sunDir.x, 0.25)},${q(sky.sunDir.y, 0.25)},${q(sky.sunDir.z, 0.25)}|` +
    `${q(sky.sunStrength, 0.25)}|${q(sky.warmBounceStrength, 0.2)}`
  );
}

/**
 * Cek apakah WebGL context mendukung render-to-texture HalfFloat/Float yang dibutuhkan
 * `THREE.PMREMGenerator.fromScene()`. Pada GPU mobile lama / WebGL terbatas tanpa ekstensi
 * ini, Three.js tetap mengembalikan texture (kosong/hitam) walau framebuffer gagal; jadi kita
 * harus mendeteksinya lebih awal agar `syncSceneMetalnessFallback` tetap aktif.
 */
export function supportsPmremHalfFloat(renderer: THREE.WebGLRenderer): boolean {
  const caps = renderer.capabilities as { isWebGL2?: boolean } | undefined;
  const ext = renderer.extensions as { has?: (name: string) => boolean } | undefined;
  if (!ext?.has) return true;
  if (caps?.isWebGL2) {
    return Boolean(ext.has('EXT_color_buffer_float') || ext.has('EXT_color_buffer_half_float'));
  }
  return Boolean(ext.has('EXT_color_buffer_half_float') || ext.has('WEBGL_color_buffer_float'));
}

/**
 * Generator PMREM environment map prosedural yang ringan (tanpa file HDR eksternal).
 * Menyimpan cache per fase langit (pagi/siang/sore/malam/hujan) agar transisi hari berikutnya
 * tidak pernah memicu stall `pmrem.fromScene()` berulang, dan seluruh resource GPU di-dispose rapi.
 */
export class ProceduralEnvMap {
  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly envCache = new Map<string, THREE.WebGLRenderTarget>();
  private maxCachedPhases: number;
  private envScene: THREE.Scene | null = null;
  private envGeo: THREE.SphereGeometry | null = null;
  private envMat: THREE.ShaderMaterial | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;

  constructor(maxCachedPhases = DEFAULT_MAX_CACHED_ENV_PHASES) {
    this.maxCachedPhases = Math.max(1, Math.floor(maxCachedPhases));
  }

  /**
   * Sesuaikan batas jumlah fase PMREM yang di-cache di VRAM (mis. 2–3 di mobile/iOS,
   * 6 di desktop). Bila cache saat ini melampaui batas baru, entry tertua langsung di-dispose.
   */
  public setMaxCachedPhases(limit: number): void {
    this.maxCachedPhases = Math.max(1, Math.floor(limit));
    this.trimCache(null);
  }

  public getMaxCachedPhases(): number {
    return this.maxCachedPhases;
  }

  public getCachedPhaseCount(): number {
    return this.envCache.size;
  }

  private trimCache(keepKey: string | null): void {
    for (const key of this.envCache.keys()) {
      if (this.envCache.size <= this.maxCachedPhases) break;
      if (key === keepKey) continue;
      const rt = this.envCache.get(key);
      if (rt && rt !== this.envRT) {
        rt.dispose();
        this.envCache.delete(key);
      }
    }
  }

  private readonly builtTop = new THREE.Color(0x5ea9e8);
  private readonly builtHorizon = new THREE.Color(0xfff1dc);
  private readonly builtGround = new THREE.Color(0x9e8770);
  private readonly builtSunDir = new THREE.Vector3(0.5, 0.72, 0.48);
  private builtSunStrength = 1.0;
  private builtWarmBounce = 0;

  /** Inspect the existing phase cache without generating or reallocating a texture. */
  public hasCachedPhase(sky: SkyEnvParams): boolean {
    return this.envCache.has(quantizeSkyEnvKey(sky));
  }

  public needsRefresh(sky: SkyEnvParams): boolean {
    if (!this.envRT) return true;
    const dSun = sky.sunDir.distanceTo(this.builtSunDir);
    return shouldRebuildEnvMap(
      this.builtTop.r,
      this.builtTop.g,
      this.builtTop.b,
      sky.top.r,
      sky.top.g,
      sky.top.b,
      this.builtHorizon.r,
      this.builtHorizon.g,
      this.builtHorizon.b,
      sky.horizon.r,
      sky.horizon.g,
      sky.horizon.b,
      dSun,
      this.builtSunStrength,
      sky.sunStrength,
      this.builtGround.r,
      this.builtGround.g,
      this.builtGround.b,
      sky.ground.r,
      sky.ground.g,
      sky.ground.b,
      this.builtWarmBounce,
      sky.warmBounceStrength
    );
  }

  public rebuild(renderer: THREE.WebGLRenderer, sky: SkyEnvParams | null): THREE.Texture | null {
    if (!supportsPmremHalfFloat(renderer)) {
      return null;
    }
    if (sky) {
      this.builtTop.copy(sky.top);
      this.builtHorizon.copy(sky.horizon);
      this.builtGround.copy(sky.ground);
      if (sky.sunDir.lengthSq() > 1e-8) {
        this.builtSunDir.copy(sky.sunDir).normalize();
      } else {
        this.builtSunDir.set(0.5, 0.72, 0.48).normalize();
      }
      this.builtSunStrength = sky.sunStrength;
      this.builtWarmBounce = sky.warmBounceStrength;
    }

    const cacheKey = sky
      ? quantizeSkyEnvKey(sky)
      : 'default';
    const cached = this.envCache.get(cacheKey);
    if (cached) {
      // LRU bump: pindahkan ke akhir agar fase yang sering dipakai tetap di cache.
      this.envCache.delete(cacheKey);
      this.envCache.set(cacheKey, cached);
      this.envRT = cached;
      return cached.texture;
    }

    if (!this.envScene) {
      this.envScene = new THREE.Scene();
      this.envGeo = new THREE.SphereGeometry(20, 12, 8);
      this.envMat = new THREE.ShaderMaterial({
        side: THREE.BackSide,
        uniforms: {
          topColor: { value: new THREE.Color(0x5ea9e8) },
          horizonColor: { value: new THREE.Color(0xfff1dc) },
          bottomColor: { value: new THREE.Color(0x9e8770) },
          sunDir: { value: new THREE.Vector3(0.5, 0.72, 0.48).normalize() },
          sunStrength: { value: 1.0 },
          warmBounce: { value: 0.0 },
        },
        vertexShader: ENV_VERTEX_SHADER,
        fragmentShader: ENV_FRAGMENT_SHADER,
      });
      this.envScene.add(new THREE.Mesh(this.envGeo, this.envMat));
    }

    const mat = this.envMat;
    if (!mat) return null;
    (mat.uniforms.topColor.value as THREE.Color).copy(this.builtTop);
    (mat.uniforms.horizonColor.value as THREE.Color).copy(this.builtHorizon);
    (mat.uniforms.bottomColor.value as THREE.Color).copy(this.builtGround);
    (mat.uniforms.sunDir.value as THREE.Vector3).copy(this.builtSunDir).normalize();
    mat.uniforms.sunStrength.value = this.builtSunStrength;
    mat.uniforms.warmBounce.value = this.builtWarmBounce;

    if (!this.pmrem) {
      this.pmrem = new THREE.PMREMGenerator(renderer);
      this.pmrem.compileEquirectangularShader();
    }

    const nextRT = this.pmrem.fromScene(this.envScene, 0.04);
    this.envCache.set(cacheKey, nextRT);
    this.envRT = nextRT;
    this.trimCache(cacheKey);
    return nextRT.texture;
  }

  public dispose(): void {
    for (const rt of this.envCache.values()) {
      rt.dispose();
    }
    this.envCache.clear();
    this.envRT = null;
    this.envGeo?.dispose();
    this.envGeo = null;
    this.envMat?.dispose();
    this.envMat = null;
    this.envScene = null;
    this.pmrem?.dispose();
    this.pmrem = null;
  }
}
