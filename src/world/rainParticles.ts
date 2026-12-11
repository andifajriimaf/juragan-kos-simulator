import * as THREE from 'three';

/** Falling rain streaks drawn as a single LineSegments object. */
export class RainParticles {
  readonly group = new THREE.Group();
  private geo: THREE.BufferGeometry | null = null;
  private velocities: Float32Array | null = null;
  private maxVerts = 0;

  build(scene: THREE.Scene, count: number): void {
    const positions = new Float32Array(count * 6); // 2 vertices per streak
    const vels = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      const rx = (Math.random() - 0.32) * 54; // covers Blok A, Blok B, & road
      const ry = Math.random() * 14 + 0.5;
      const rz = (Math.random() - 0.42) * 32;
      positions[i * 6] = rx;
      positions[i * 6 + 1] = ry;
      positions[i * 6 + 2] = rz;
      positions[i * 6 + 3] = rx - 0.08;
      positions[i * 6 + 4] = ry - 0.55;
      positions[i * 6 + 5] = rz;
      vels[i] = 13 + Math.random() * 5;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    this.maxVerts = count * 2;
    const mat = new THREE.LineBasicMaterial({
      color: 0xdbeafe,
      transparent: true,
      opacity: 0.62,
    });
    const lines = new THREE.LineSegments(geo, mat);
    this.group.add(lines);
    this.group.visible = false;
    this.geo = geo;
    this.velocities = vels;
    scene.add(this.group);
  }

  /** Animate falling streaks; heavy rain draws every streak, normal rain draws 62%. */
  update(dt: number, heavyRain: boolean): void {
    if (!this.geo || !this.velocities) return;
    this.geo.setDrawRange(0, heavyRain ? this.maxVerts : Math.floor(this.maxVerts * 0.62));
    const posAttr = this.geo.getAttribute('position') as THREE.BufferAttribute;
    const arr = posAttr.array as Float32Array;
    for (let i = 0; i < this.velocities.length; i++) {
      const fall = this.velocities[i] * dt;
      arr[i * 6 + 1] -= fall;
      arr[i * 6 + 4] -= fall;
      if (arr[i * 6 + 1] < 0.2) {
        const ny = 12 + Math.random() * 4;
        arr[i * 6 + 1] = ny;
        arr[i * 6 + 4] = ny - 0.55;
      }
    }
    posAttr.needsUpdate = true;
  }

  /** Removes the rain lines from their parent and frees their geometry/material. */
  dispose(): void {
    this.group.parent?.remove(this.group);
    this.geo?.dispose();
    this.geo = null;
    this.velocities = null;
    this.group.traverse((o) => {
      const mat = (o as THREE.LineSegments).material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(mat)) mat.forEach((m) => m.dispose());
      else mat?.dispose();
    });
  }
}
