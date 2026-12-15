import * as THREE from 'three';

interface GlintEntry {
  sprite: THREE.Sprite;
  baseX: number;
  baseY: number;
  baseZ: number;
  phase: number;
  speed: number;
  maxScale: number;
  floor2Only: boolean;
}

const GLINT_SPECS: ReadonlyArray<{
  x: number;
  y: number;
  z: number;
  phase: number;
  speed: number;
  maxScale: number;
  floor2Only: boolean;
}> = [
  // Roof ridge & eaves (Floor 2 height)
  { x: -4.4, y: 7.15, z: -2.2, phase: 0.0, speed: 1.55, maxScale: 0.42, floor2Only: true },
  { x: -1.5, y: 7.35, z: -2.6, phase: 1.3, speed: 1.35, maxScale: 0.46, floor2Only: true },
  { x: 1.8, y: 7.3, z: -2.4, phase: 2.6, speed: 1.65, maxScale: 0.44, floor2Only: true },
  { x: 4.5, y: 7.1, z: -2.1, phase: 3.9, speed: 1.45, maxScale: 0.42, floor2Only: true },
  // Floor 2 facade & balcony
  { x: -3.2, y: 5.45, z: -0.95, phase: 0.8, speed: 1.25, maxScale: 0.34, floor2Only: true },
  { x: 0.2, y: 4.25, z: -0.72, phase: 2.1, speed: 1.5, maxScale: 0.38, floor2Only: true },
  { x: 3.5, y: 5.35, z: -0.95, phase: 4.4, speed: 1.3, maxScale: 0.34, floor2Only: true },
  // Floor 1 pillars, veranda & front fence
  { x: -4.6, y: 2.65, z: -0.75, phase: 0.4, speed: 1.4, maxScale: 0.34, floor2Only: false },
  { x: -1.8, y: 2.85, z: -0.72, phase: 1.9, speed: 1.6, maxScale: 0.36, floor2Only: false },
  { x: 1.8, y: 2.85, z: -0.72, phase: 3.2, speed: 1.35, maxScale: 0.36, floor2Only: false },
  { x: 4.6, y: 2.65, z: -0.75, phase: 4.9, speed: 1.5, maxScale: 0.34, floor2Only: false },
  { x: 0.0, y: 1.55, z: 5.75, phase: 2.7, speed: 1.2, maxScale: 0.32, floor2Only: false },
];

function makeGoldStarTexture(): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const size = 64;
  const c = document.createElement('canvas');
  c.width = size;
  c.height = size;
  const ctx = c.getContext('2d');
  if (!ctx) return null;

  const mid = size / 2;
  // Soft warm golden halo
  const grad = ctx.createRadialGradient(mid, mid, 1, mid, mid, mid);
  grad.addColorStop(0.0, 'rgba(255, 252, 232, 1.0)');
  grad.addColorStop(0.22, 'rgba(253, 224, 71, 0.85)');
  grad.addColorStop(0.55, 'rgba(245, 158, 11, 0.25)');
  grad.addColorStop(1.0, 'rgba(245, 158, 11, 0.0)');
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  // Crisp 4-point star glint
  ctx.fillStyle = 'rgba(255, 253, 240, 0.96)';
  ctx.beginPath();
  ctx.moveTo(mid, 3);
  ctx.quadraticCurveTo(mid + 3, mid - 3, size - 3, mid);
  ctx.quadraticCurveTo(mid + 3, mid + 3, mid, size - 3);
  ctx.quadraticCurveTo(mid - 3, mid + 3, 3, mid);
  ctx.quadraticCurveTo(mid - 3, mid - 3, mid, 3);
  ctx.closePath();
  ctx.fill();

  const tex = new THREE.CanvasTexture(c);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Lightweight golden shimmer + slow star-glint FX exclusively for the Kos Sultan theme.
 * Uses 1 shared 64x64 CanvasTexture and 1 shared SpriteMaterial with zero per-frame allocations.
 */
export class SultanThemeFx {
  private readonly group = new THREE.Group();
  private readonly glints: GlintEntry[] = [];
  private texture: THREE.CanvasTexture | null = null;
  private material: THREE.SpriteMaterial | null = null;
  private active = false;
  private hasFloor2 = false;
  private attached = false;

  constructor(private readonly scene: THREE.Scene) {
    this.group.name = 'sultanThemeFx';
    this.group.visible = false;
  }

  private ensureBuilt(): void {
    if (this.attached) return;
    this.attached = true;
    this.texture = makeGoldStarTexture();
    if (!this.texture) return;
    this.material = new THREE.SpriteMaterial({
      map: this.texture,
      color: 0xfef08a,
      transparent: true,
      opacity: 0.92,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });
    for (const spec of GLINT_SPECS) {
      const sprite = new THREE.Sprite(this.material);
      sprite.position.set(spec.x, spec.y, spec.z);
      sprite.scale.setScalar(0.001);
      this.group.add(sprite);
      this.glints.push({
        sprite,
        baseX: spec.x,
        baseY: spec.y,
        baseZ: spec.z,
        phase: spec.phase,
        speed: spec.speed,
        maxScale: spec.maxScale,
        floor2Only: spec.floor2Only,
      });
    }
    this.scene.add(this.group);
  }

  public setState(
    active: boolean,
    hasFloor2: boolean,
    ribMat: THREE.MeshStandardMaterial | null,
    wallMat: THREE.MeshStandardMaterial | null
  ): void {
    this.hasFloor2 = hasFloor2;
    if (active) {
      this.ensureBuilt();
      if (!this.active) {
        this.active = true;
        if (ribMat) {
          ribMat.emissive.setHex(0xf59e0b);
          ribMat.emissiveIntensity = 0.22;
        }
        if (wallMat) {
          wallMat.emissive.setHex(0x8a6414);
          wallMat.emissiveIntensity = 0.04;
        }
      }
      this.group.visible = true;
    } else if (this.active) {
      this.active = false;
      this.group.visible = false;
      if (ribMat) {
        ribMat.emissive.setHex(0x000000);
        ribMat.emissiveIntensity = 0;
      }
      if (wallMat) {
        wallMat.emissive.setHex(0x000000);
        wallMat.emissiveIntensity = 0;
      }
    }
  }

  public update(
    elapsed: number,
    ribMat: THREE.MeshStandardMaterial | null,
    wallMat: THREE.MeshStandardMaterial | null
  ): void {
    if (!this.active) return;

    // Gentle golden shimmer pulse on roof ribs & champagne walls
    const pulse = 0.5 + 0.5 * Math.sin(elapsed * 1.9);
    if (ribMat) {
      ribMat.emissiveIntensity = 0.14 + pulse * 0.24;
    }
    if (wallMat) {
      wallMat.emissiveIntensity = 0.02 + pulse * 0.045;
    }

    // Slow sparkling star-glints (scale + subtle vertical float, zero allocations)
    for (let i = 0; i < this.glints.length; i++) {
      const g = this.glints[i];
      if (g.floor2Only && !this.hasFloor2) {
        g.sprite.visible = false;
        continue;
      }
      g.sprite.visible = true;
      const wave = Math.sin(elapsed * g.speed + g.phase);
      const twinkle = wave > 0.15 ? (wave - 0.15) / 0.85 : 0;
      const scale = twinkle * twinkle * g.maxScale;
      if (scale < 0.015) {
        g.sprite.visible = false;
      } else {
        g.sprite.scale.setScalar(scale);
        g.sprite.position.y = g.baseY + twinkle * 0.14;
      }
    }
  }

  public dispose(): void {
    if (this.attached) {
      this.scene.remove(this.group);
    }
    this.material?.dispose();
    this.texture?.dispose();
    this.material = null;
    this.texture = null;
    this.glints.length = 0;
    this.active = false;
    this.attached = false;
  }
}
