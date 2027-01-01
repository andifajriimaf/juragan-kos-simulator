import {
  BU_DEWI_CLOSE_HOUR,
  canStartWarungVisit,
  isBuDewiOpenTime,
  isBuDewiPreparing,
} from '../game/economy/businessHours.ts';
import type { AnimatedFbxCharacter } from './characters/types';
import type { BuDewiWalkHost } from './buDewiWalkSystem';

export type StallPhase = 'closed' | 'setup' | 'open' | 'last' | 'packing';

function smooth(x: number) {
  const t = Math.min(1, Math.max(0, x));
  return t * t * (3 - 2 * t);
}

// Packing uses animation time so even a fast-forward to the 23.30 clock cap can finish.
export class WarungShift {
  phase: StallPhase = 'closed';
  elapsed = 0;
  lamp = 0;
  lid = 0;
  heat = false;
  admit = false;
  approachSpeed = 1.35;
  private lastDay = -1;
  private previous = -1;

  update(dt: number, day: number, hour: number, host: BuDewiWalkHost, occupied: boolean) {
    const fresh = this.lastDay !== day || hour < this.previous;
    // The approach must leave time for prep even at the 3x clock speed.
    if (dt > 0 && !fresh && hour > this.previous) {
      this.approachSpeed = Math.min(2.45, Math.max(1.35, (((hour - this.previous) * 45) / dt) * 0.82));
    }
    this.lastDay = day;
    this.previous = hour;
    const rig = host.buDewiRig;
    const open = isBuDewiOpenTime(hour);
    const setup = isBuDewiPreparing(hour);
    if (fresh) {
      this.phase = 'closed';
      this.elapsed = 0;
      if (rig) {
        host.buDewiWalkState = 'away';
        rig.group.visible = false;
        rig.setWalking(false);
      }
    }
    // Loading a save during service should not replay the walk from the edge of the map.
    if (open && rig && host.buDewiWalkState !== 'present') {
      const end = host.buDewiRoute.length - 1;
      const spot = host.buDewiRoute[end];
      host.buDewiRouteIdx = end;
      host.buDewiWalkState = 'present';
      rig.group.position.set(spot.x, spot.y, spot.z);
      rig.group.rotation.y = Math.PI;
      rig.group.visible = true;
      rig.setWalking(false);
    }
    const present = host.buDewiWalkState === 'present';
    let next: StallPhase = 'closed';
    if (setup) next = 'setup';
    else if (open) next = 'open';
    else if (hour >= BU_DEWI_CLOSE_HOUR && present && this.phase !== 'closed') {
      if (occupied) next = 'last';
      else if (this.phase !== 'packing' || this.elapsed < 6) next = 'packing';
    }
    if (next !== this.phase) {
      this.phase = next;
      this.elapsed = 0;
    }
    const before = this.elapsed;
    if (present) this.elapsed += dt;
    this.admit = open && canStartWarungVisit(hour);
    const t = this.elapsed;
    this.lid = setup
      ? smooth((t - 2.6) / 1.5)
      : next === 'packing'
        ? 1 - smooth((t - 0.45) / 1.55)
        : open || next === 'last'
          ? 1
          : 0;
    this.heat = present && (open || (setup && t > 4.2));
    this.lamp = open
      ? smooth((hour - 17) / 1.25)
      : next === 'last'
        ? 1
        : next === 'packing'
          ? 1 - smooth((t - 3.6) / 2.4)
          : 0;
    if (present && rig && (setup || next === 'packing')) this.tidy(rig, dt, before, setup);
    return next !== 'closed';
  }

  private tidy(rig: AnimatedFbxCharacter, dt: number, before: number, setup: boolean) {
    const t = this.elapsed;
    const wipe = setup ? 0 : 2.6;
    const cover = setup ? 2.4 : 0;
    if (before <= wipe && t > wipe) rig.playGesture?.('wipe', 2.3);
    if (before <= cover && t > cover) rig.playGesture?.('serve_coffee', 2.2);
    const yaw = t >= wipe && t < wipe + 2.3 ? 2.04 : Math.PI + 0.38;
    const d = yaw - rig.group.rotation.y;
    rig.group.rotation.y += Math.atan2(Math.sin(d), Math.cos(d)) * Math.min(1, dt * 6);
  }
}
