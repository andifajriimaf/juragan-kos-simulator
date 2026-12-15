import * as THREE from 'three';
import type { GameState } from '../types';

interface LeafParticle {
  mesh: THREE.Mesh;
  baseX: number;
  baseZ: number;
  y: number;
  speed: number;
  phase: number;
  sway: number;
}

/**
 * Lightweight Day-1 / Level-1 atmosphere helper:
 * 1) Floating golden 3D waypoint arrow over the nearest active trash spot or broken Room 103 door.
 * 2) Gentle falling dry leaves in the abandoned yard while yard trash remains uncleaned.
 * Zero per-frame allocations; hides automatically as soon as Level 1 tasks are done.
 */
export class IntroAtmosphere {
  readonly group = new THREE.Group();
  private readonly waypointGroup = new THREE.Group();
  private readonly leavesGroup = new THREE.Group();
  private readonly leaves: LeafParticle[] = [];
  private waypointBaseY = 1.35;
  private waypointActive = false;
  private leavesActive = false;

  constructor() {
    this.group.name = 'intro_atmosphere';

    // 1. Floating 3D Golden Waypoint Arrow (cone tip + stem + halo ring)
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

    // 2. Dry drifting leaves for the abandoned Day-1 yard (14 tiny low-poly planes)
    const leafGeo = new THREE.PlaneGeometry(0.13, 0.08);
    const leafColors = [0x92400e, 0xa16207, 0x78350f, 0xb45309];
    const leafMats = leafColors.map(
      (c) => new THREE.MeshLambertMaterial({ color: c, side: THREE.DoubleSide })
    );
    for (let i = 0; i < 14; i++) {
      const mesh = new THREE.Mesh(leafGeo, leafMats[i % leafMats.length]);
      const baseX = -4.8 + ((i * 1.93) % 9.6);
      const baseZ = 1.0 + ((i * 1.37) % 4.4);
      const y = 0.3 + ((i * 0.71) % 3.2);
      mesh.position.set(baseX, y, baseZ);
      this.leavesGroup.add(mesh);
      this.leaves.push({
        mesh,
        baseX,
        baseZ,
        y,
        speed: 0.28 + (i % 4) * 0.08,
        phase: i * 0.9,
        sway: 0.25 + (i % 3) * 0.12,
      });
    }
    this.leavesGroup.visible = false;
    this.group.add(this.leavesGroup);
  }

  sync(state: GameState): void {
    const isLevel1 = (state.story?.claimedChapters?.length ?? 0) === 0;
    const activeTrash = state.trashSpots.find((t) => t.active);
    const room103Broken = Boolean(state.rooms[2]?.lampBroken);

    this.leavesActive = isLevel1 && Boolean(activeTrash);
    this.leavesGroup.visible = this.leavesActive;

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

  update(dt: number, elapsed: number): void {
    if (this.waypointActive) {
      this.waypointGroup.position.y = this.waypointBaseY + Math.sin(elapsed * 3.6) * 0.14;
      this.waypointGroup.rotation.y = elapsed * 1.8;
    }
    if (this.leavesActive) {
      for (let i = 0; i < this.leaves.length; i++) {
        const lf = this.leaves[i];
        lf.y -= lf.speed * dt;
        if (lf.y < 0.06) lf.y = 3.4;
        const p = elapsed * 1.5 + lf.phase;
        lf.mesh.position.set(
          lf.baseX + Math.sin(p) * lf.sway,
          lf.y,
          lf.baseZ + Math.cos(p * 0.8) * lf.sway * 0.7
        );
        lf.mesh.rotation.set(p * 1.1, p * 0.7, Math.sin(p) * 0.9);
      }
    }
  }
}
