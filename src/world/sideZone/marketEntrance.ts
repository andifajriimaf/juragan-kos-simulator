import * as THREE from 'three';
import type { MarketShopId } from '../../types.ts';
import { getMarketShopCenterZ, getMarketShopFacing, MARKET_SIDEWALK_TOP_Y } from './marketGround.ts';

// Local X and height of a clear patch of wall on each shops.glb storefront.
// The electronics display has an extra backing panel 10 cm ahead of the wall.
const WALL_MOUNTS: Record<MarketShopId, readonly [number, number]> = {
  seed: [-0.95, 1.55],
  fishing: [-0.55, 1.55],
  furniture: [0, 1.17],
  electronics: [1.38, 1.56],
  sanitation: [-1.05, 1.55],
  decor_material: [-1.15, 1.65],
  pet: [0, 1.55],
};
const WALL_DEPTH = 1.56;
const DOOR_OFFSET_X = 3;
const DOOR_DEPTH = 1.49;
const STEP_HEIGHT = 0.25;
const WALK_SPEED = 1.3;
const TURN_SPEED = 7;
const INSIDE_DISTANCE = 0.65;
const SLIDE_SECONDS = 0.32;
export const NOTICE_DEPTH = 0.045;

/** The shop shell is solid. Reveal a shaded doorway over the baked door as the seller enters. */
function makeDoorway() {
  const geometry = new THREE.PlaneGeometry(1, 1);
  geometry.translate(0.5, 0.5, 0);
  geometry.setAttribute('color', new THREE.Float32BufferAttribute([
    0.012, 0.009, 0.008, 0.018, 0.013, 0.01,
    0.055, 0.034, 0.02, 0.085, 0.05, 0.026,
  ], 3));
  const door = new THREE.Mesh(geometry, new THREE.MeshBasicMaterial({ vertexColors: true }));
  door.visible = false;
  door.userData.noOcclusion = true;
  return door;
}

export class MarketEntrance {
  readonly shop: MarketShopId;
  readonly group: THREE.Group;
  readonly notice: THREE.Mesh;
  readonly doorway = makeDoorway();
  private readonly facing: 1 | -1;
  private doorX = 0;
  private doorZ = 0;
  private width = 0;
  private floor = MARKET_SIDEWALK_TOP_Y;
  private slide = 0;
  private ready = false;
  private closed = false;
  closing = false;

  constructor(shop: MarketShopId, group: THREE.Group, notice: THREE.Mesh) {
    this.shop = shop;
    this.group = group;
    this.notice = notice;
    this.facing = getMarketShopFacing(shop);
    this.doorway.rotation.y = this.facing === 1 ? 0 : Math.PI;
    group.add(this.doorway);
  }

  mountV4() {
    const center = getMarketShopCenterZ(this.shop) - this.group.position.z;
    const [x, y] = WALL_MOUNTS[this.shop];
    const depth = WALL_DEPTH + (this.shop === 'electronics' ? 0.1 : 0);
    this.notice.position.set(x, y, center + this.facing * (depth + NOTICE_DEPTH / 2));
    this.floor = STEP_HEIGHT;
    this.mountDoor(-this.facing * DOOR_OFFSET_X, center + this.facing * DOOR_DEPTH, 0.68, 2.18);
  }

  mountFallback() {
    // Procedural doors use a raised timber panel or a thin glass inset.
    const south = this.facing === -1;
    const inset = south || this.shop === 'electronics' ? 0.115 : 0.13;
    const surface = this.facing * ((south ? 2.6 : 2) + inset);
    this.notice.position.z = surface + this.facing * NOTICE_DEPTH / 2;
    this.notice.scale.x = south ? 1 : 0.84;
    this.mountDoor(this.notice.position.x, surface, south ? 1.4 : 1.15, 2.16);
  }

  private mountDoor(x: number, z: number, width: number, top: number) {
    this.doorX = this.group.position.x + x;
    this.doorZ = this.group.position.z + z * this.group.scale.z;
    this.width = width;
    // Clear the glazing, handle and lower trim of the static mesh.
    this.doorway.position.set(x - this.facing * width / 2, this.floor, z + this.facing * 0.145);
    this.doorway.scale.y = top - this.floor;
    this.ready = true;
    this.notice.visible = this.closed && !this.closing;
  }

  sync(open: boolean, animate: boolean) {
    this.closed = !open;
    this.closing = this.ready && !open && animate;
    if (!this.closing) this.setSlide(0);
    this.notice.visible = this.ready && this.closed && !this.closing;
  }

  private setSlide(value: number) {
    this.slide = value;
    this.doorway.visible = value > 0;
    this.doorway.scale.x = this.width * value * value * (3 - 2 * value);
  }

  /** Walk along the clear sidewalk first, then turn into the doorway past the displays. */
  advance(actor: THREE.Group, dt: number): boolean {
    const pos = actor.position;
    const dx = this.doorX - pos.x;
    const distance = (pos.z - this.doorZ) * this.facing;
    const yaw = dx !== 0 ? Math.sign(dx) * Math.PI / 2 : this.facing === 1 ? Math.PI : 0;
    const delta = yaw - actor.rotation.y;
    const turn = Math.atan2(Math.sin(delta), Math.cos(delta));
    actor.rotation.y += Math.sign(turn) * Math.min(Math.abs(turn), TURN_SPEED * dt);
    if (Math.abs(turn) > 0.55) return false;

    const step = WALK_SPEED * dt;
    if (dx !== 0) {
      pos.x = Math.abs(dx) <= step ? this.doorX : pos.x + Math.sign(dx) * step;
      return false;
    }
    if (distance > -INSIDE_DISTANCE) {
      if (distance < 1.25) this.setSlide(Math.min(1, this.slide + dt / SLIDE_SECONDS));
      pos.z -= this.facing * step;
      const rise = THREE.MathUtils.smoothstep(0.64 - distance, 0, 0.32);
      pos.y = MARKET_SIDEWALK_TOP_Y + rise * (this.floor - MARKET_SIDEWALK_TOP_Y);
      return false;
    }
    this.setSlide(Math.max(0, this.slide - dt / SLIDE_SECONDS));
    if (this.slide > 0) return false;
    this.sync(false, false);
    return true;
  }
}
