import * as THREE from 'three';

const FIREFLY_COUNT = 18;
const GLOW_TEXTURE_SIZE = 32;
const ANCHORS = [[5.65, -9.7], [5.8, -5.5], [5.75, 1.7]] as const;

function smoothstep(t: number): number {
  const v = Math.max(0, Math.min(1, t));
  return v * v * (3 - 2 * v);
}

/** Lampion menyala perlahan menjelang senja dan padam saat pagi. */
export function lakeEveningStrength(hour: number): number {
  if (!Number.isFinite(hour)) return 0;
  const h = ((hour % 24) + 24) % 24;
  if (h < 5) return 1;
  if (h < 7) return 1 - smoothstep((h - 5) / 2);
  return smoothstep((h - 17) / 2);
}

function createGlowTexture(): THREE.DataTexture {
  const data = new Uint8Array(GLOW_TEXTURE_SIZE ** 2 * 4);
  for (let y = 0; y < GLOW_TEXTURE_SIZE; y++) {
    for (let x = 0; x < GLOW_TEXTURE_SIZE; x++) {
      const radius = Math.hypot((x + 0.5) / 16 - 1, (y + 0.5) / 16 - 1);
      const core = Math.max(0, 1 - radius);
      const offset = (y * GLOW_TEXTURE_SIZE + x) * 4;
      data[offset] = 255;
      data[offset + 1] = 255;
      data[offset + 2] = 255;
      data[offset + 3] = Math.round(255 * core ** 2);
    }
  }
  const texture = new THREE.DataTexture(data, GLOW_TEXTURE_SIZE, GLOW_TEXTURE_SIZE);
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearFilter;
  texture.needsUpdate = true;
  return texture;
}

/** All lanterns use one material. Fireflies: one draw call, zero lights/shadows,
 * no per-frame allocations; geometry and texture are owned by the lake group. */
export class LakeEveningDecor {
  public readonly lanternMaterial = new THREE.MeshStandardMaterial({
    color: 0xfef3c7, emissive: 0xf59e0b, emissiveIntensity: 0.06, roughness: 0.3,
  });
  private readonly positions = new THREE.BufferAttribute(new Float32Array(FIREFLY_COUNT * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly colors = new THREE.BufferAttribute(new Float32Array(FIREFLY_COUNT * 3), 3)
    .setUsage(THREE.DynamicDrawUsage);
  private readonly material = new THREE.PointsMaterial({
    map: createGlowTexture(), size: 0.24, vertexColors: true, transparent: true,
    depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false,
  });
  public readonly points: THREE.Points<THREE.BufferGeometry, THREE.PointsMaterial>;
  private time = 0;
  private clear = true;

  constructor() {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', this.positions);
    geometry.setAttribute('color', this.colors);
    // Fixed bound covers every animated cluster, including its entire orbit.
    geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(5.75, 0.9, -4), 7.4);
    this.points = new THREE.Points(geometry, this.material);
    this.points.name = 'lake_evening_fireflies';
    this.points.visible = false;
  }

  public syncWeather(weather: 'sunny' | 'rain' | 'cloudy'): void {
    this.clear = weather === 'sunny';
    if (!this.clear) this.points.visible = false;
  }

  public update(dt: number, hour: number, ambientNear = true): void {
    const strength = lakeEveningStrength(hour);
    this.lanternMaterial.emissiveIntensity = 0.06 + strength * 1.24;
    const opacity = Math.max(0, (strength - 0.35) / 0.65) * 0.85;
    this.points.visible = ambientNear && this.clear && opacity > 0.01;
    if (!this.points.visible) return;
    this.material.opacity = opacity;
    this.time += Number.isFinite(dt) && dt > 0 && dt < 0.2 ? dt : 0.016;
    for (let i = 0; i < FIREFLY_COUNT; i++) {
      const [x, z] = ANCHORS[i % ANCHORS.length];
      const phase = i * 2.39996;
      const t = this.time * (0.35 + (i % 4) * 0.055) + phase;
      this.positions.setXYZ(i, x + Math.cos(t) * 0.55,
        0.72 + (i % 4) * 0.17 + 0.16 * Math.sin(t * 1.6),
        z + Math.sin(t * 0.84) * 0.75);
      const flash = 0.16 + 0.84 * Math.max(0, Math.sin(t * 2.4 + phase)) ** 2;
      this.colors.setXYZ(i, flash * 0.88, flash, flash * 0.36);
    }
    this.positions.needsUpdate = true;
    this.colors.needsUpdate = true;
  }
}
