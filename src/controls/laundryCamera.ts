import type { CameraPose, LaundryCamView } from './camera.ts';
import { LAUNDRY_BASIC_LOT, LAUNDRY_LOT } from '../world/laundryBounds.ts';

const DEG = Math.PI / 180;
const FOCUS_SECONDS = 1.8;
const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

interface Orbit {
  isoYaw: number;
  isoPitch: number;
  isoZoom: number;
  playerPos: { x: number; z: number };
  camera: { aspect: number };
  clearZoomTarget(): void;
  cancelAutoCamera(): void;
}

/** Own the indoor orbit only while inside. Station shots never overwrite the user's orbit. */
export class LaundryCamera {
  active = false;
  private luxury = false;
  private outsideYaw = 0;
  private outsidePitch = 0;
  private outsideZoom = 1;
  private yaw = 0;
  private pitch = 0;
  private zoom = 1;
  private remaining = 0;
  private shot: LaundryCamView = 'free';

  get view() { return this.shot; }
  set view(value: LaundryCamView) {
    this.shot = value;
    this.remaining = FOCUS_SECONDS;
  }

  update(o: Orbit, inside: boolean, luxury: boolean, dt: number) {
    if (!inside && !this.active) return;
    if (inside !== this.active) {
      o.clearZoomTarget();
      o.cancelAutoCamera();
      this.active = inside;
      if (!inside) {
        o.isoYaw = this.outsideYaw;
        o.isoPitch = this.outsidePitch;
        o.isoZoom = this.outsideZoom;
        this.view = 'free';
        return;
      }
      this.outsideYaw = o.isoYaw;
      this.outsidePitch = o.isoPitch;
      this.outsideZoom = o.isoZoom;
      this.view = 'overview';
    }
    const front = luxury ? 0 : -Math.PI / 2;
    if (this.shot === 'overview' || luxury !== this.luxury) {
      this.luxury = luxury;
      o.clearZoomTarget();
      o.isoYaw = front + 20 * DEG;
      o.isoPitch = 45 * DEG;
      o.isoZoom = 1;
      this.view = 'free';
    } else {
      if (this.shot !== 'free') {
        this.remaining -= dt;
        if (o.isoYaw !== this.yaw || o.isoPitch !== this.pitch || o.isoZoom !== this.zoom ||
            this.remaining <= 0) this.shot = 'free';
      }
      o.isoYaw = clamp(this.yaw + (o.isoYaw - this.yaw) * 0.62, front - 60 * DEG, front + 60 * DEG);
      o.isoPitch = clamp(this.pitch + (o.isoPitch - this.pitch) * 0.65, 35 * DEG, 55 * DEG);
      const zoom = clamp(o.isoZoom, 0.63, 1.35);
      if (zoom !== o.isoZoom) o.clearZoomTarget();
      o.isoZoom = zoom;
    }
    this.yaw = o.isoYaw;
    this.pitch = o.isoPitch;
    this.zoom = o.isoZoom;
  }

  pose(o: Orbit, out: CameraPose) {
    const lux = this.luxury;
    const room = lux ? LAUNDRY_LOT : LAUNDRY_BASIC_LOT;
    const p = o.playerPos;
    let x: number = room.centerX, z: number = room.centerZ, yaw = this.yaw;
    const focused = this.shot !== 'free';
    switch (this.shot) {
      case 'counter':
        x = lux ? 28.5 : 18.45;
        z = lux ? 1.2 : 2.55;
        yaw = (lux ? 24 : -55) * DEG;
        break;
      case 'machines':
        x = lux ? clamp(p.x, 27.75, 29.95) : 20.3;
        z = lux ? -2.5 : clamp(p.z, 1.55, 3.55);
        yaw = (lux ? 8 : -80) * DEG;
        break;
      case 'ironing':
        x = lux ? LAUNDRY_LOT.ironingWorldX : 19.23;
        z = lux ? LAUNDRY_LOT.ironingWorldZ : 4.33;
        yaw = (lux ? -38 : -115) * DEG;
        break;
      case 'rack':
        x = lux ? 24.5 : 20.3;
        z = lux ? -1.65 : p.z;
        yaw = (lux ? 36 : -78) * DEG;
        break;
    }
    const follow = focused ? 0.24 : clamp(0.3 + (1 - this.zoom) * 1.5, 0.12, 0.9);
    x += (p.x - x) * follow;
    z += (p.z - z) * follow;
    const distance = (focused ? (lux ? 8 : 6) : (lux ? 14.6 : 9.5) * this.zoom)
      * Math.max(1, 1.65 / Math.max(1, o.camera.aspect));
    const pitch = focused ? 38 * DEG : this.pitch;
    const horizontal = distance * Math.cos(pitch);
    out.look.set(x, 0.95, z);
    out.pos.set(x + Math.sin(yaw) * horizontal, 0.95 + distance * Math.sin(pitch), z + Math.cos(yaw) * horizontal);
    return out;
  }
}
