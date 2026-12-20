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

const ENV_FRAGMENT_SHADER = /* glsl */ `
  uniform vec3 topColor;
  uniform vec3 horizonColor;
  uniform vec3 bottomColor;
  uniform vec3 sunDir;
  uniform float sunStrength;
  uniform float warmBounce;
  varying vec3 vWorldPos;

  void main() {
    vec3 dir = normalize(vWorldPos);
    float h = dir.y;
    vec3 col = h >= 0.0
      ? mix(horizonColor, topColor, pow(clamp(h, 0.0, 1.0), 0.56))
      : mix(horizonColor, bottomColor, pow(clamp(-h, 0.0, 1.0), 0.48));

    // Pita awan lembut (tanpa tekstur) supaya pantulan di air, keramik, & logam terasa organik.
    float cloudBand = smoothstep(0.06, 0.52, h) * (1.0 - smoothstep(0.55, 0.94, h));
    float cloudWave = 0.5 + 0.5 * sin(dir.x * 5.2 + dir.z * 3.1) * cos(dir.z * 4.4 - dir.x * 2.3);
    col += mix(horizonColor, vec3(1.0, 0.98, 0.95), 0.5) * cloudBand * cloudWave * 0.14 * (0.25 + 0.75 * sunStrength);

    // Cahaya matahari & Mie glow di sekitar azimuth matahari (redup otomatis saat malam/hujan).
    float sunDot = max(dot(dir, sunDir), 0.0);
    col += vec3(1.0, 0.94, 0.82) * pow(sunDot, 28.0) * 1.65 * sunStrength;
    col += vec3(1.0, 0.84, 0.62) * pow(sunDot, 5.0) * 0.28 * sunStrength;

    // Pendar hangat lampu teras/jendela di pita horizon rendah saat senja & malam.
    float lanternBand = exp(-abs(h - 0.02) * 10.0);
    float lanternAz = 0.65 + 0.35 * sin(dir.x * 3.0 + dir.z * 2.0);
    col += vec3(1.0, 0.76, 0.44) * lanternBand * lanternAz * 0.38 * warmBounce;

    gl_FragColor = vec4(col, 1.0);
  }
`;

const MAX_CACHED_ENV_PHASES = 10;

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
 * Generator PMREM environment map prosedural yang ringan (tanpa file HDR eksternal).
 * Menyimpan cache per fase langit (pagi/siang/sore/malam/hujan) agar transisi hari berikutnya
 * tidak pernah memicu stall `pmrem.fromScene()` berulang, dan seluruh resource GPU di-dispose rapi.
 */
export class ProceduralEnvMap {
  private envRT: THREE.WebGLRenderTarget | null = null;
  private readonly envCache = new Map<string, THREE.WebGLRenderTarget>();
  private envScene: THREE.Scene | null = null;
  private envGeo: THREE.SphereGeometry | null = null;
  private envMat: THREE.ShaderMaterial | null = null;
  private pmrem: THREE.PMREMGenerator | null = null;

  private readonly builtTop = new THREE.Color(0x5ea9e8);
  private readonly builtHorizon = new THREE.Color(0xfff1dc);
  private readonly builtGround = new THREE.Color(0x9e8770);
  private readonly builtSunDir = new THREE.Vector3(0.5, 0.72, 0.48);
  private builtSunStrength = 1.0;
  private builtWarmBounce = 0;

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
    if (sky) {
      this.builtTop.copy(sky.top);
      this.builtHorizon.copy(sky.horizon);
      this.builtGround.copy(sky.ground);
      this.builtSunDir.copy(sky.sunDir).normalize();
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
    if (this.envCache.size > MAX_CACHED_ENV_PHASES) {
      const oldestKey = this.envCache.keys().next().value;
      if (oldestKey !== undefined && oldestKey !== cacheKey) {
        this.envCache.get(oldestKey)?.dispose();
        this.envCache.delete(oldestKey);
      }
    }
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
