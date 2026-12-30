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
  constructor(selected: boolean, reduced: boolean) {
    this.reduced = reduced;
    this.step = selected ? 'door' : reduced ? 'desk' : 'arrival';
    this.time = selected ? CUES.leave : reduced ? CUES.wake : 0;
  }

  // One explicit interaction per objective. Skipping a shot cannot accept a choice.
  advance(from: Step) {
    if (from !== this.step) return;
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
    this.time += Math.max(0, Math.min(seconds, 0.25));
    if (this.reduced || this.time >= limit) this.advance(this.step);
  }
}
