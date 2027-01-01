import * as THREE from 'three';
import type { StreetWalkerEntity } from './streetTrafficSystem';
import type { AnimatedFbxCharacter } from './characters/types';
import { COUNTER_Z, PAN_X, PAN_Z, SEATS, SEAT_X, warungMeal, warungParcel, warungUtensil } from './warungProps.ts';

type Step = 'approach' | 'order' | 'receive' | 'round' | 'aisle' | 'sit' | 'eat' | 'rise' | 'leave' | 'away';

function turn(root: THREE.Group, yaw: number, dt: number) {
  const delta = yaw - root.rotation.y;
  root.rotation.y += Math.atan2(Math.sin(delta), Math.cos(delta)) * Math.min(1, dt * 10);
}

function walk(rig: AnimatedFbxCharacter, x: number, z: number, dt: number, speed: number) {
  const pos = rig.group.position;
  const dx = x - pos.x,
    dz = z - pos.z,
    distance = Math.hypot(dx, dz);
  if (distance < 0.025) {
    pos.set(x, Math.max(0, Math.min(0.13, (20.09 - z) * 0.55)), z);
    rig.setWalking(false);
    return true;
  }
  rig.setWalking(true);
  turn(rig.group, Math.atan2(dx, dz), dt);
  const stride = Math.min(1, (dt * speed) / distance);
  pos.x += dx * stride;
  pos.z += dz * stride;
  pos.y = Math.max(0, Math.min(0.13, (20.09 - pos.z) * 0.55));
  return false;
}

class Guest {
  actor?: StreetWalkerEntity;
  step: Step = 'approach';
  timer = 0;
  takeaway = false;
  readonly meal = warungMeal();
  readonly spoon = warungUtensil(false);
  readonly bag = warungParcel();
  readonly z: number;
  constructor(parent: THREE.Group, z: number) {
    this.z = z;
    this.meal.position.set(5.485, 0.812, z);
    this.meal.visible = this.spoon.visible = this.bag.visible = false;
    parent.add(this.meal, this.spoon, this.bag);
  }
  next(step: Step) {
    this.step = step;
    this.timer = 0;
  }
  start(w: StreetWalkerEntity, takeaway: boolean) {
    this.actor = w;
    this.takeaway = takeaway;
    this.next('approach');
    w.pecelPhase = 'dining';
    w.spawnT = 1;
    w.kresekMesh.visible = false;
    const root = w.rig.group;
    root.scale.setScalar(1);
    root.visible = true;
    root.position.set(2.98, 0, 24.4);
    root.rotation.y = Math.PI;
  }
  release(rain: boolean) {
    if (!this.actor) return;
    const w = this.actor;
    w.rig.setSitting(false);
    w.rig.setCarrying(false);
    w.rig.setUmbrella(rain, w.umbrellaColor);
    w.rig.setWalking(true);
    w.rig.group.visible = false;
    w.rig.group.position.set(w.dir === 1 ? -29 : 29, 0.12, w.laneZ);
    w.pecelPhase = 'walk';
    w.pecelCooldown = 10;
    w.pecelTimer = 0;
    this.actor = undefined;
    this.meal.visible = this.bag.visible = this.spoon.visible = false;
  }
}

const ease = (v: number) => {
  const n = Math.min(1, Math.max(0, v));
  return n * n * (3 - 2 * n);
};

// Guests borrow parked street rigs. Each slot owns its seat, food and spoon throughout the visit.
export class WarungVisits {
  readonly group = new THREE.Group();
  private readonly spatula = warungUtensil(true);
  private readonly guests = [new Guest(this.group, SEATS[0]), new Guest(this.group, SEATS[1])];
  private readonly target = new THREE.Vector3();
  private readonly hand = new THREE.Vector3();
  private cooldown = 0;
  private sequence = 0;
  private cursor = 0;
  private cooking = 0;
  private customer?: Guest;
  playerHere = false;
  get counterBusy() {
    if (this.customer?.step === 'order' || this.customer?.step === 'receive') return true;
    for (const g of this.guests)
      if (g.actor && (g.step === 'round' || (g.takeaway && g.step === 'leave'))) return true;
    return false;
  }
  get freeSeat() {
    return !this.guests[1].actor ? SEATS[1] : !this.guests[0].actor ? SEATS[0] : null;
  }
  get occupied() {
    return Boolean(this.guests[0].actor || this.guests[1].actor);
  }
  constructor() {
    this.group.name = 'Warung · pelayanan';
    this.group.add(this.spatula);
    this.group.visible = false;
  }
  private palm(rig: AnimatedFbxCharacter, out: THREE.Vector3) {
    if (!rig.getHandPosition?.('right', out)) out.set(-0.17, 1, 0.37);
    out.applyQuaternion(rig.group.quaternion).add(rig.group.position);
  }
  update(
    dt: number,
    dewi: AnimatedFbxCharacter | null,
    open: boolean,
    near: boolean,
    walkers: readonly StreetWalkerEntity[],
    rain: boolean,
    limit: number,
    talking: string | null,
    admit = true,
    cooking = true,
  ) {
    if (!dewi || !open || !near) {
      if (this.group.visible) {
        for (const g of this.guests) g.release(rain);
        this.group.visible = false;
        this.customer = undefined;
        this.cooldown = this.cooking = 0;
      }
      return;
    }
    this.group.visible = true;
    this.cooldown -= dt;
    this.cooking -= dt;
    if (!this.playerHere && admit && !this.customer && this.cooldown <= 0 && walkers.length) {
      this.cooldown = 0.6;
      let active = 0;
      for (const w of walkers) if (w.rig.group.visible) active++;
      const g = !this.guests[0].actor ? this.guests[0] : this.guests[1];
      if (!g.actor && active < limit && (limit > 2 || !this.guests[0].actor)) {
        for (let i = 0; i < walkers.length; i++) {
          const w = walkers[this.cursor++ % walkers.length];
          if (w.rig.group.visible || w.pecelPhase !== 'walk' || w.id === talking || w.swapping) continue;
          g.start(w, this.sequence++ % 3 === 2);
          this.customer = g;
          this.cooldown = 7.8;
          break;
        }
      }
    }
    for (const g of this.guests) {
      const w = g.actor;
      if (!w) continue;
      if (!w.rig.group.visible) {
        if (this.customer === g) this.customer = undefined;
        g.release(rain);
        continue;
      }
      const r = w.rig,
        root = r.group,
        speed = w.speed;
      const before = g.timer;
      g.timer += dt;
      const t = g.timer;
      r.setUmbrella(rain && (g.step === 'approach' || g.step === 'away'), w.umbrellaColor);
      switch (g.step) {
        case 'approach':
          if (walk(r, 2.98, this.playerHere ? COUNTER_Z + 0.68 : COUNTER_Z, dt, speed) && !this.playerHere)
            g.next('order');
          break;
        case 'order':
          if (walk(r, 4.57, COUNTER_Z, dt, speed)) {
            root.position.y = 0.12;
            turn(root, 0, dt);
            if (t > 2.0 && dewi.activeGesture !== 'fry') {
              dewi.playGesture?.('serve_coffee', 1.45);
              r.setCarrying(true);
              g.next('receive');
            }
          }
          break;
        case 'receive':
          turn(root, 0, dt);
          if (t >= 1.45) {
            this.customer = undefined;
            this.cooking = 0;
            g.next(g.takeaway ? 'leave' : 'round');
          }
          break;
        case 'round':
          if (walk(r, 6.54, COUNTER_Z - 0.13, dt, speed)) g.next('aisle');
          break;
        case 'aisle':
          if (walk(r, 6.54, g.z, dt, speed)) g.next('sit');
          break;
        case 'sit':
          if (walk(r, SEAT_X, g.z, dt, speed)) {
            root.rotation.y = -Math.PI / 2;
            r.setCarrying(false);
            r.setSitting(true);
            g.meal.visible = true;
            g.next('eat');
          }
          break;
        case 'eat':
          root.position.y = (0.456 - (r.seatContactY ?? 0.38)) * ease(t / 0.58);
          for (let bite = 1; bite < 11; bite += 3) if (before < bite && t >= bite) r.playGesture?.('eat', 2.05);
          if (t > 12.4) {
            r.setSitting(false);
            g.meal.visible = false;
            g.next('rise');
          }
          break;
        case 'rise':
          root.position.y = (0.456 - (r.seatContactY ?? 0.38)) * (1 - ease(t / 0.6));
          if (t > 0.72) g.next('leave');
          break;
        case 'leave':
          if (walk(r, g.takeaway ? 2.98 : 6.61, g.takeaway ? COUNTER_Z : g.z, dt, speed)) g.next('away');
          break;
        case 'away':
          if (walk(r, g.takeaway ? 2.98 : 6.61, 24.4, dt, speed)) {
            g.release(rain);
            continue;
          }
      }
      r.update(dt);
      g.spoon.visible = g.step === 'eat' && r.activeGesture === 'eat';
      if (g.spoon.visible) {
        this.palm(r, g.spoon.position);
        const lift = Math.sin((Math.PI * ((t - 1) % 3)) / 2.05) ** 3;
        g.spoon.rotation.set(0.32 - 0.83 * lift, -1.45, 0.02);
      }
      g.bag.visible =
        (g.step === 'receive' && g.timer > 0.18) ||
        g.step === 'round' ||
        g.step === 'aisle' ||
        g.step === 'sit' ||
        (g.takeaway && (g.step === 'away' || g.step === 'leave'));
      if (g.bag.visible) {
        this.palm(r, g.bag.position);
        if (g.step === 'receive') {
          this.palm(dewi, this.hand);
          g.bag.position.lerp(this.hand, 1 - ease((g.timer - 0.38) / 0.57));
        }
        g.bag.position.y += 0.05;
        g.bag.rotation.y = root.rotation.y;
      }
    }
    if ((!cooking && !this.customer) || (this.playerHere && !this.counterBusy)) {
      this.spatula.visible = false;
      return;
    }
    const serving = this.customer?.step === 'receive';
    turn(dewi.group, serving ? Math.PI : Math.PI + 0.38, dt);
    if (cooking && !serving && this.cooking <= 0 && !dewi.activeGesture) {
      dewi.playGesture?.('fry', 2.5);
      this.cooking = 3.15;
    }
    this.spatula.visible = dewi.activeGesture === 'fry' && this.cooking < 2.97 && this.cooking > 0.8;
    if (this.spatula.visible) {
      this.palm(dewi, this.spatula.position);
      this.target.set(
        PAN_X + 0.104 * Math.sin(this.cooking * 6),
        1.075,
        PAN_Z + 0.084 * Math.cos(this.cooking * 6),
      );
      this.spatula.scale.z = this.spatula.position.distanceTo(this.target) / 0.19;
      this.spatula.lookAt(this.target);
    }
  }
}
