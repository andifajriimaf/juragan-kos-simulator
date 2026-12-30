import * as THREE from 'three';

/** The interior shares a scene with the simulation, player and daylight. */
export class KosScene extends THREE.Scene {
  private readonly exterior = new Map<THREE.Object3D, boolean>();
  private room?: THREE.Object3D;

  get inOwnerRoom(): boolean { return this.room !== undefined; }

  override remove(...objects: THREE.Object3D[]): this {
    // A departing NPC or a rebuilt prop can leave the scene during a long stay.
    // Release the reference and undo our hiding before it can be reused.
    if (this.room) {
      for (const child of objects) {
        const visible = this.exterior.get(child);
        if (visible === undefined) continue;
        child.visible = visible;
        this.exterior.delete(child);
      }
    }
    return super.remove(...objects);
  }

  showOwnerRoom(room: THREE.Object3D, player: THREE.Object3D): void {
    this.room = room;
    room.visible = true;
    // Recheck direct children for level changes and async loads. Preserve the
    // original visibility of each root even across repeated calls.
    for (let i = 0; i < this.children.length; i++) {
      const child = this.children[i];
      if (child === room || child === player || child instanceof THREE.Light) continue;
      if (!this.exterior.has(child)) this.exterior.set(child, child.visible);
      child.visible = false;
    }
  }

  showExterior(): void {
    if (!this.room) return;
    this.room.visible = false;
    this.room = undefined;
    this.exterior.forEach((visible, child) => { child.visible = visible; });
    this.exterior.clear();
    // NPCs and other simulation objects may have moved while hidden. Refresh
    // before any picks, camera checks or shadow draws on the way out.
    this.updateMatrixWorld(true);
  }

  override updateMatrixWorld(force?: boolean): void {
    if (!this.room || force) return super.updateMatrixWorld(force);
    // Three normally descends into invisible subtrees before building its
    // render list. Only skip exterior roots hidden by the interior mode.
    this.updateWorldMatrix(false, false, true);
    for (let i = 0; i < this.children.length; i++) {
      const child = this.children[i];
      if (child.visible || !this.exterior.has(child)) child.updateMatrixWorld(true);
    }
  }
}
