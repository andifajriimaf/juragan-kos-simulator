// All times refer to the approved V2 edit. The simulation clock never advances here.
export const CUES = {
  wake: 20.82,
  desk: 24.15,
  letter: 25.8,
  leave: 31.65,
  outside: 35,
  greeting: 39.7,
} as const;
export type Step = 'arrival' | 'desk' | 'approach' | 'letter' | 'choices' | 'door' | 'departure' | 'greeting';

export const clamp = (x: number) => Math.max(0, Math.min(1, x));
export function ease(x: number) {
  const u = clamp(x);
  return u * u * (3 - 2 * u);
}

export class HomecomingTimeline {
  step: Step;
  time: number;
  private readonly reduced: boolean;
  private previousDelta = 0;
  constructor(selected: boolean, reduced: boolean) {
    this.reduced = reduced;
    this.step = selected ? 'door' : reduced ? 'desk' : 'arrival';
    this.time = selected ? CUES.leave : reduced ? CUES.wake : 0;
  }

  // One explicit interaction per objective. Skipping a shot cannot accept a choice.
  advance(from: Step) {
    if (from !== this.step) return;
    this.previousDelta = 0;
    switch (from) {
      case 'arrival':
        this.time = CUES.wake;
        this.step = 'desk';
        break;
      case 'desk':
        this.step = 'approach';
        break;
      case 'approach':
        this.time = CUES.letter;
        this.step = 'letter';
        break;
      case 'letter':
        this.step = 'choices';
        break;
      case 'choices':
        this.time = CUES.leave;
        this.step = 'door';
        break;
      case 'door':
        this.step = 'departure';
        break;
      case 'departure':
        this.time = CUES.greeting;
        this.step = 'greeting';
        break;
    }
  }

  tick(seconds: number) {
    const limit =
      this.step === 'arrival'
        ? CUES.wake
        : this.step === 'approach'
          ? CUES.letter
          : this.step === 'departure'
            ? CUES.greeting
            : 0;
    if (!limit) return;
    // Reject a single stall without stretching the entire film on a slow device.
    const delta = Math.max(0, Math.min(seconds, 0.25));
    this.time += Math.min(delta, Math.max(1 / 15, this.previousDelta));
    this.previousDelta = delta;
    if (this.reduced || this.time >= limit) this.advance(this.step);
  }
}

// Keep tracking the stop point once the driver pulls away.
export function arrivalCamera(t: number, out: number[]) {
  let i = 1;
  while (i < shots.length - 1 && t > shots[i][0]) i++;
  const a = shots[i - 1], b = shots[i];
  const blend = ease((t - a[0]) / (b[0] - a[0]));
  for (let j = 1; j < a.length; j++) out[j - 1] = a[j] + (b[j] - a[j]) * blend;
  const offset = approachOffset(t);
  out[0] += offset;
  out[3] += offset;
}

export function approachOffset(t: number) {
  return 13 * clamp(1 - t / 4.9) ** 2;
}

// Seconds, camera xyz, focus xyz, vertical field of view. Coordinates at the stop.
const shots = [
  [0, -3.497, 0.275, 13.97, -2.53, 0.48, 15.62, 26],
  [2.9, -2.28, 1.46, 13.17, -1.88, 1.46, 15.72, 31],
  [4.85, -1.14, 1.42, 12.65, -1.88, 1.18, 15.77, 34],
  [6.65, 0.48, 1.51, 14.42, -1.79, 1.28, 16.36, 34],
  [8.35, 0.55, 1.46, 14.88, -1.57, 1.34, 17.65, 35],
  [11, -1.79, 1.65, 16.58, -1.33, 1.73, 21.9, 37],
] as const;
