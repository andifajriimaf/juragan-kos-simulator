import { isKosSidewalk } from '../game/core/streetLayout.ts';
import * as THREE from 'three';

/** Golden ground ring that highlights the currently targeted interactable. */
export class InteractionRing {
  private mesh: THREE.Mesh | null = null;
  private mat: THREE.MeshBasicMaterial | null = null;

  build(scene: THREE.Scene): void {
    const ringGeo = new THREE.RingGeometry(0.42, 0.56, 28);
    ringGeo.rotateX(-Math.PI / 2);
    this.mat = new THREE.MeshBasicMaterial({
      color: 0xfbbf24,
      transparent: true,
      opacity: 0.72,
      depthWrite: false,
      side: THREE.DoubleSide,
    });
    this.mesh = new THREE.Mesh(ringGeo, this.mat);
    this.mesh.visible = false;
    this.mesh.renderOrder = 2;
    scene.add(this.mesh);
  }

  setHighlight(worldPos: THREE.Vector3 | null): void {
    if (!this.mesh) return;
    if (!worldPos) {
      this.mesh.visible = false;
      return;
    }
    // Snap cleanly above the actual floor slab at (x, z, y) so the ring is never buried
    // underneath raised veranda tiles, room slabs, Blok B marble porch, or sidewalks.
    let floorY = 0.045;
    if (worldPos.y > 2.6) {
      floorY = worldPos.x > 7.8 ? 3.41 : 3.36;
    } else if (worldPos.z < -1.0 && worldPos.x > 9.8 && worldPos.x < 23.0) {
      floorY = 0.24;
    } else if (worldPos.z < -0.8 && worldPos.x > 5.75 && worldPos.x < 8.75) {
      floorY = 0.125;
    } else if (worldPos.z < -1.0 && worldPos.x >= -6.7 && worldPos.x <= 6.7) {
      floorY = worldPos.z < -3.5 ? 0.185 : 0.165;
    } else if (isKosSidewalk(worldPos.z)) {
      floorY = 0.145;
    }
    this.mesh.position.set(worldPos.x, floorY, worldPos.z);
    this.mesh.visible = true;
  }

  /** Soft pulse while the ring is visible. */
  update(elapsed: number): void {
    if (!this.mesh?.visible || !this.mat) return;
    const pulse = 1 + Math.sin(elapsed * 5.2) * 0.07;
    this.mesh.scale.set(pulse, 1, pulse);
    this.mat.opacity = 0.56 + Math.sin(elapsed * 5.2) * 0.18;
  }

  /** Removes the ring mesh and frees its geometry/material. */
  dispose(): void {
    if (!this.mesh) return;
    const mesh = this.mesh;
    this.mesh = null;
    this.mat = null;
    mesh.parent?.remove(mesh);
    mesh.geometry.dispose();
    (mesh.material as THREE.Material).dispose();
  }
}
