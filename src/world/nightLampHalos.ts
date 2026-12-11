import * as THREE from 'three';

/** Warm additive halo sprites around the porch street lamps at night. */
export class NightLampHalos {
  private mat: THREE.SpriteMaterial | null = null;
  private sprites: THREE.Sprite[] = [];

  add(scene: THREE.Scene, x: number, y: number, z: number, scale = 1.65): void {
    if (!this.mat) {
      const canvas = document.createElement('canvas');
      canvas.width = 64;
      canvas.height = 64;
      const ctx = canvas.getContext('2d');
      if (ctx) {
        const g = ctx.createRadialGradient(32, 32, 2, 32, 32, 31);
        g.addColorStop(0, 'rgba(255, 241, 200, 0.92)');
        g.addColorStop(0.35, 'rgba(255, 198, 108, 0.45)');
        g.addColorStop(1, 'rgba(255, 170, 64, 0)');
        ctx.fillStyle = g;
        ctx.fillRect(0, 0, 64, 64);
      }
      const tex = new THREE.CanvasTexture(canvas);
      tex.needsUpdate = true;
      this.mat = new THREE.SpriteMaterial({
        map: tex,
        color: 0xffd79a,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        opacity: 0,
      });
    }
    const sp = new THREE.Sprite(this.mat);
    sp.position.set(x, y, z);
    sp.scale.set(scale, scale, 1);
    sp.visible = false;
    scene.add(sp);
    this.sprites.push(sp);
  }

  /** Apply the current night lighting state to every halo. */
  set(opacity: number, lampOn: boolean): void {
    if (!this.mat) return;
    this.mat.opacity = opacity;
    for (const sp of this.sprites) {
      sp.visible = lampOn && opacity > 0.02;
    }
  }

  /** Removes every halo sprite and frees the shared gradient texture/material. */
  dispose(): void {
    for (const sp of this.sprites) sp.parent?.remove(sp);
    this.sprites = [];
    if (this.mat) {
      this.mat.map?.dispose();
      this.mat.dispose();
      this.mat = null;
    }
  }
}
