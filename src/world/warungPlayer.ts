import * as THREE from 'three';
import type { AnimatedFbxCharacter as Rig } from './characters/types';
import { WarungCamera, easeShot } from './warungCamera.ts';
import { COUNTER_Z, SEAT_X, SEATS, warungMeal, warungUtensil, warungCup } from './warungProps.ts';
import type { WarungVisits } from './warungVisits';

export type WarungAction = 'meal' | 'drink' | 'takeaway';
type Phase =
  | 'approach'
  | 'ready'
  | 'exchange'
  | 'round'
  | 'aisle'
  | 'sit'
  | 'dine'
  | 'rise'
  | 'back'
  | 'front'
  | 'return';
const counterX = 4.83;
const aisleX = 6.75;
function turn(root: THREE.Group, angle: number, dt: number) {
  const delta = angle - root.rotation.y;
  root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * (1 - Math.exp(-dt * 11));
}

// The controls keep the real position and orbit. Only the rendered figure moves during this visit.
export class WarungPlayer {
  active = false;
  private camera = new WarungCamera();
  private phase: Phase = 'approach';
  private time = 0;
  private rig!: Rig;
  private dewi!: Rig;
  private root!: THREE.Group;
  private visits!: WarungVisits;
  private overlay!: HTMLElement;
  private home = new THREE.Vector3();
  private yaw = 0;
  private dewiYaw = 0;
  private action?: WarungAction;
  private seat: number = SEATS[1];
  private table?: THREE.Mesh;
  private spoon?: THREE.Mesh;
  private cup?: THREE.Mesh;
  private hand = new THREE.Vector3();
  private other = new THREE.Vector3();
  private side = 0;
  private corner = false;
  private cameraReady = false;
  private carried = false;
  private bag?: THREE.Group;
  get stationary() {
    return this.active && this.phase === 'ready' && !this.action && this.time > 0.65 && this.cameraReady;
  }

  begin(
    cam: THREE.PerspectiveCamera,
    overlay: HTMLElement,
    root: THREE.Group,
    rig: Rig,
    dewi: Rig,
    visits: WarungVisits,
    carried: boolean,
  ) {
    if (this.active) return;
    this.root = root;
    this.rig = rig;
    this.dewi = dewi;
    this.visits = visits;
    this.overlay = overlay;
    this.home.copy(root.position);
    this.yaw = root.rotation.y;
    this.dewiYaw = dewi.group.rotation.y;
    this.side = this.home.z > COUNTER_Z + 0.12 ? (this.home.x < 3 ? 2.44 : aisleX) : 0;
    this.corner = false;
    this.cameraReady = false;
    this.camera.begin(cam, typeof document !== 'undefined' && document.body.classList.contains('steady-camera'));
    this.carried = carried;
    this.active = visits.playerHere = true;
    this.action = undefined;
    this.bag = undefined;
    this.next('approach');
    overlay.dataset.warung = 'menu';
    rig.setWalking(false);
    rig.setUmbrella(false);
  }
  play(action: WarungAction, bag: THREE.Group | null) {
    if (!this.active || this.action || this.carried || this.phase === 'return') return false;
    if (action === 'takeaway' && !bag?.visible) return false;
    this.action = action;
    if (action === 'takeaway' && bag?.visible) {
      this.bag = bag;
      bag.visible = false;
      this.rig.setCarrying(false);
    }
    this.overlay.dataset.warung = 'play';
    return true;
  }
  private next(phase: Phase) {
    this.phase = phase;
    this.time = 0;
  }
  private walk(x: number, z: number, dt: number) {
    const pos = this.root.position;
    const dx = x - pos.x,
      dz = z - pos.z,
      dist = Math.hypot(dx, dz);
    const moving = dist > 0.025;
    this.rig.setWalking(moving);
    if (moving) {
      turn(this.root, Math.atan2(dx, dz), dt);
      const step = Math.min(1, (dt * 2.45) / dist);
      pos.x += dx * step;
      pos.z += dz * step;
    } else {
      pos.x = x;
      pos.z = z;
    }
    pos.y = THREE.MathUtils.clamp((20.09 - pos.z) * 0.55, 0, 0.13);
    return !moving;
  }
  leave() {
    if (!this.active || this.phase === 'return') return;
    this.clearFood();
    this.rig.setSitting(false);
    this.rig.setWalking(false);
    if (this.bag) {
      this.bag.visible = true;
      this.rig.setCarrying(true, 'one_hand');
    } else if (!this.carried) this.rig.setCarrying(false);
    this.corner = false;
    this.overlay.dataset.warung = 'exit';
    // A skip still takes the aisle, even when triggered halfway through sitting down.
    if (this.phase === 'dine') {
      this.next('rise');
      return;
    }
    if (this.phase === 'rise' || this.phase === 'back') return;
    if (this.phase === 'sit') {
      this.next('back');
      return;
    }
    if (this.phase === 'aisle') {
      this.next('front');
      return;
    }
    if (this.phase === 'front' && this.root.position.z > COUNTER_Z - 0.16) return;
    this.next('return');
  }
  private clearFood() {
    if (this.table) this.table.visible = false;
    if (this.spoon) this.spoon.visible = false;
    if (this.cup) this.cup.visible = false;
  }
  private prepareFood() {
    if (!this.table) {
      this.table = warungMeal(false);
      this.spoon = warungUtensil(false);
      this.cup = warungCup();
      this.visits.group.add(this.table, this.spoon, this.cup);
    }
    this.clearFood();
  }
  private serve() {
    const drink = this.action === 'drink';
    this.table!.position.set(5.485, 0.812, this.seat);
    this.table!.visible = !drink;
    this.table!.rotation.y = 0;
    this.cup!.visible = drink;
    this.rig.setCarrying(false);
    this.rig.setSitting(true);
    this.next('dine');
  }
  // Called before rig animation; gestures consume the same game delta as the camera.
  update(dt: number) {
    if (!this.active) return false;
    const before = this.time;
    this.time += dt;
    const t = this.time,
      r = this.rig,
      root = this.root;
    if (!this.visits.counterBusy) {
      const delta = root.position.x - this.dewi.group.position.x;
      turn(this.dewi.group, Math.atan2(delta, root.position.z - this.dewi.group.position.z), dt);
    }
    switch (this.phase) {
      case 'approach':
        if (this.side && !this.corner) {
          if (this.home.z > 22.6 && Math.abs(root.position.x - this.side) > 0.03) {
            this.walk(this.side, this.home.z, dt);
            break;
          }
          if (this.walk(this.side, COUNTER_Z - 0.32, dt)) this.corner = true;
          break;
        }
        if (this.visits.counterBusy) {
          r.setWalking(false);
          break;
        }
        if (this.walk(counterX, COUNTER_Z - 0.08, dt)) this.next('ready');
        break;
      case 'ready':
        turn(root, -0.18, dt);
        if (t > 0.28 && this.action && this.cameraReady) {
          const seat = this.visits.freeSeat;
          if (this.action !== 'takeaway' && seat === null) break;
          this.seat = seat ?? SEATS[1];
          if (this.action !== 'takeaway') this.prepareFood();
          this.dewi.playGesture?.('serve_coffee', 1.55);
          r.playGesture?.('serve_coffee', 1.55);
          this.next('exchange');
        }
        break;
      case 'exchange':
        if (t > 1.62) {
          if (this.action === 'takeaway') this.leave();
          else {
            r.setCarrying(true);
            this.next('round');
          }
        }
        break;
      case 'round':
        if (this.walk(aisleX, COUNTER_Z - 0.19, dt)) this.next('aisle');
        break;
      case 'aisle':
        if (this.walk(aisleX, this.seat, dt)) this.next('sit');
        break;
      case 'sit':
        if (this.walk(SEAT_X, this.seat, dt)) {
          root.rotation.y = -Math.PI / 2;
          this.serve();
        }
        break;
      case 'dine': {
        const drink = this.action === 'drink';
        root.position.y = (0.456 - (r.seatContactY ?? 0.38)) * easeShot(t / 0.58);
        if (before < 0.68 && t >= 0.68) r.playGesture?.(drink ? 'sip' : 'eat', drink ? 2.32 : 1.85);
        if (!drink && before < 2.78 && t >= 2.78) r.playGesture?.('eat', 1.85);
        if (t > (drink ? 3.28 : 4.88)) {
          this.clearFood();
          r.setSitting(false);
          this.next('rise');
        }
        break;
      }
      case 'rise':
        root.position.y = (0.456 - (r.seatContactY ?? 0.38)) * (1 - easeShot(t / 0.62));
        if (t > 0.68) this.next('back');
        break;
      case 'back':
        if (this.walk(aisleX, this.seat, dt)) this.next('front');
        break;
      case 'front':
        if (this.walk(aisleX, COUNTER_Z - 0.19, dt)) this.leave();
        break;
      case 'return':
        if (this.side && !this.corner) {
          if (this.walk(this.side, COUNTER_Z - 0.32, dt)) this.corner = true;
        } else if (this.side && this.home.z > 22.6 && root.position.z < this.home.z - 0.025) {
          this.walk(this.side, this.home.z, dt);
        } else if (this.walk(this.home.x, this.home.z, dt)) turn(root, this.yaw, dt);
        break;
    }
    const dining =
      this.phase === 'aisle' ||
      this.phase === 'sit' ||
      this.phase === 'dine' ||
      this.phase === 'rise' ||
      this.phase === 'back';
    const returning = this.phase === 'return';
    const progress = this.camera.update(dt, !this.action && !returning, dining, this.seat, returning);
    this.cameraReady = progress === 1;
    if (returning && progress === 0 && (this.time > 3.8 || root.position.distanceToSquared(this.home) < 0.035)) {
      this.reset();
      return true;
    }
    return false;
  }
  // Resolve palm positions only after both skeletons have advanced.
  props() {
    if (!this.active) return;
    const r = this.rig;
    if (
      this.action &&
      this.action !== 'takeaway' &&
      (this.phase === 'exchange' || this.phase === 'round' || this.phase === 'aisle' || this.phase === 'sit')
    ) {
      const dish = this.action === 'drink' ? this.cup! : this.table!;
      dish.visible = this.phase !== 'exchange' || this.time > 0.12;
      this.rig.getHandPosition?.('right', this.hand);
      this.rig.getHandPosition?.('left', this.other);
      this.hand.lerp(this.other, 0.5);
      this.root.localToWorld(this.hand);
      if (this.phase === 'exchange') {
        this.dewi.getHandPosition?.('right', this.other);
        this.other.applyQuaternion(this.dewi.group.quaternion).add(this.dewi.group.position);
        this.hand.lerp(this.other, 1 - easeShot((this.time - 0.39) / 0.59));
      }
      dish.position.copy(this.hand);
      dish.position.y += 0.04;
      if (this.action === 'drink') dish.rotation.set(0, this.root.rotation.y, 0);
      if (this.phase === 'sit') {
        const f = easeShot((aisleX - this.root.position.x) / (aisleX - SEAT_X));
        dish.position.lerp(this.other.set(5.485, this.action === 'drink' ? 0.887 : 0.812, this.seat), f);
      }
    }
    if (this.phase === 'exchange' && this.bag) {
      const t = this.time;
      const bag = this.bag;
      bag.visible = t > 0.12;
      this.dewi.getHandPosition?.('right', this.hand);
      this.hand.applyQuaternion(this.dewi.group.quaternion).add(this.dewi.group.position);
      this.root.worldToLocal(this.hand);
      r.getHandPosition?.('right', this.other);
      this.hand.lerp(this.other, easeShot((t - 0.39) / 0.59));
      bag.position.copy(this.hand);
      bag.position.y -= 0.305;
      bag.rotation.set(0, 0, 0.07 * Math.sin(t * 5));
      if (t > 1.15) r.setCarrying(true, 'one_hand');
    }
    if (this.phase !== 'dine') return;
    r.getHandPosition?.('right', this.hand);
    const t = this.time;
    if (this.action === 'drink') {
      const cup = this.cup!;
      const mix = easeShot((t - 0.48) / 0.48) * easeShot((3.16 - t) / 0.47);
      const sip = easeShot((t - 0.68) / 0.74) * easeShot((3 - t) / 0.74);
      this.hand.add(this.other.set(0.09, 0.046 + 0.03 * sip, 0.028 - 0.146 * sip));
      this.root.localToWorld(this.hand);
      cup.position.set(5.5, 0.887, this.seat).lerp(this.hand, mix);
      cup.rotation.set(0.1 * sip, -Math.PI / 2 + 0.92 * sip, -0.36 * sip);
    } else {
      const spoon = this.spoon!;
      spoon.visible = r.activeGesture === 'eat';
      if (spoon.visible) {
        this.root.localToWorld(this.hand);
        spoon.position.copy(this.hand);
        const lift = Math.sin(Math.PI * THREE.MathUtils.clamp((t - (t >= 2.78 ? 2.78 : 0.68)) / 1.85, 0, 1)) ** 3;
        // Turn the bowl inward as the wrist rises. Yaw first so the lift stays vertical.
        spoon.rotation.set(0.35 - 0.6 * lift, -1.45 + 1.53 * lift, 0, 'YXZ');
        spoon.translateZ(-0.04);
      }
    }
  }
  reset() {
    if (!this.active) return;
    this.clearFood();
    this.active = this.visits.playerHere = false;
    this.root.position.copy(this.home);
    this.root.rotation.y = this.yaw;
    this.dewi.group.rotation.y = this.dewiYaw;
    this.rig.setSitting(false);
    this.rig.setWalking(false);
    if (this.bag) {
      this.bag.visible = true;
      this.rig.setCarrying(true, 'one_hand');
    } else if (!this.carried) this.rig.setCarrying(false);
    this.camera.restore();
    delete this.overlay.dataset.warung;
  }
}
