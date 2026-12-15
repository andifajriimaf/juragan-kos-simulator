import * as THREE from 'three';
import type { GameState } from '../types';

/**
 * Lightweight Day-1 / Level-1 atmosphere helper:
 * Floating golden 3D waypoint arrow over the nearest active trash spot or broken Room 103 door.
 * Zero per-frame allocations; hides automatically as soon as Level 1 tasks are done.
 */
export class IntroAtmosphere {
  readonly group = new THREE.Group();
  private readonly waypointGroup = new THREE.Group();
  private waypointBaseY = 1.35;
  private waypointActive = false;

  constructor() {
    this.group.name = 'intro_atmosphere';

    // Floating 3D Golden Waypoint Arrow (cone tip + stem + halo ring)
    const arrowMat = new THREE.MeshStandardMaterial({
      color: 0xfbbf24,
      emissive: 0xd97706,
      emissiveIntensity: 0.55,
      roughness: 0.3,
      metalness: 0.25,
    });
    const tip = new THREE.Mesh(new THREE.ConeGeometry(0.18, 0.34, 6), arrowMat);
    tip.rotation.x = Math.PI;
    tip.position.y = 0;
    const stem = new THREE.Mesh(new THREE.CylinderGeometry(0.065, 0.065, 0.28, 6), arrowMat);
    stem.position.y = 0.28;
    const halo = new THREE.Mesh(
      new THREE.TorusGeometry(0.24, 0.025, 6, 18),
      new THREE.MeshBasicMaterial({ color: 0xfef08a, transparent: true, opacity: 0.8 })
    );
    halo.rotation.x = Math.PI / 2;
    halo.position.y = -0.18;
    this.waypointGroup.add(tip, stem, halo);
    this.waypointGroup.visible = false;
    this.group.add(this.waypointGroup);
  }

  sync(state: GameState): void {
    const isLevel1 = (state.story?.claimedChapters?.length ?? 0) === 0;
    const activeTrash = state.trashSpots.find((t) => t.active);
    const room103Broken = Boolean(state.rooms[2]?.lampBroken);

    if (!isLevel1) {
      this.waypointActive = false;
      this.waypointGroup.visible = false;
      return;
    }

    if (activeTrash) {
      this.waypointActive = true;
      this.waypointBaseY = 1.15;
      this.waypointGroup.position.set(activeTrash.x, this.waypointBaseY, activeTrash.z);
      this.waypointGroup.visible = true;
    } else if (room103Broken) {
      // Point cleanly above Kamar 103 entrance door (rightmost room on Blok A 1st floor)
      this.waypointActive = true;
      this.waypointBaseY = 2.68;
      this.waypointGroup.position.set(3.5, this.waypointBaseY, 0.85);
      this.waypointGroup.visible = true;
    } else {
      this.waypointActive = false;
      this.waypointGroup.visible = false;
    }
  }

  update(_dt: number, elapsed: number): void {
    if (this.waypointActive) {
      this.waypointGroup.position.y = this.waypointBaseY + Math.sin(elapsed * 3.6) * 0.14;
      this.waypointGroup.rotation.y = elapsed * 1.8;
    }
  }
}
