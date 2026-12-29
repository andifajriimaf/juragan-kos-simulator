import { openChore } from './cozyChore.ts';
import { sfx } from '../../audio/index.ts';

export interface SweepCleanMinigameHost {
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
}

export interface SweepSpot {
  readonly id: number;
  readonly xPct: number;
  readonly yPct: number;
  readonly icon: string;
  cleaned: boolean;
}

const DEFAULT_SPOT_LAYOUT: ReadonlyArray<{ readonly xPct: number; readonly yPct: number; readonly icon: string }> = [
  { xPct: 22, yPct: 30, icon: '🍂' },
  { xPct: 74, yPct: 28, icon: '🧻' },
  { xPct: 34, yPct: 72, icon: '🥤' },
  { xPct: 76, yPct: 70, icon: '💨' },
];

/** Create 4 scattered dirt/trash spots with slight organic jitter inside safe pad margins. */
export function createSweepSpots(rng: () => number = Math.random): SweepSpot[] {
  return DEFAULT_SPOT_LAYOUT.map((base, idx) => ({
    id: idx,
    xPct: Math.max(14, Math.min(86, Math.round(base.xPct + (rng() - 0.5) * 14))),
    yPct: Math.max(20, Math.min(82, Math.round(base.yPct + (rng() - 0.5) * 14))),
    icon: base.icon,
    cleaned: false,
  }));
}

/** Check if a pointer position (in 0..100% pad coordinates) hits any uncleaned spot within radiusPct. */
export function sweepSpotsAtPoint(
  xPct: number,
  yPct: number,
  spots: readonly SweepSpot[],
  radiusPct = 17
): SweepSpot[] {
  const hit: SweepSpot[] = [];
  const r2 = radiusPct * radiusPct;
  for (const s of spots) {
    if (s.cleaned) continue;
    const dx = xPct - s.xPct;
    const dy = yPct - s.yPct;
    if (dx * dx + dy * dy <= r2) {
      s.cleaned = true;
      hit.push(s);
    }
  }
  return hit;
}

/**
 * Interactive 2–3 second swipe-to-sweep minigame (works with touch drag, mouse drag, or direct tap)
 * with a one-tap "Lewati (Cepat)" escape hatch.
 */
export function launchSweepCleanMinigame(
  host: SweepCleanMinigameHost,
  title: string,
  desc: string,
  onDone: (sweptManually: boolean) => void
): void {
  const spots = createSweepSpots();
  const debris = [
    '<path fill="#db7823" d="M4 37Q0 6 35 5Q34 38 4 37M31 39Q36 13 56 25Q53 50 31 39"/>',
    '<path fill="#fff9f0" d="M4 25L22 4L42 9L54 34L28 48L9 40Z"/><path fill="#ddd1c3" d="M4 25L26 27L42 9L33 34L28 48Z"/>',
    '<path fill="white" d="M13 13H46L42 49H18Z"/><path fill="#c64828" d="M14 20H45L44 34H16Z"/><path d="M30 14V5L44 2" fill="none"/>',
    '<path fill="#c9ad91" d="M10 40Q-7 20 14 19Q24-5 40 18Q62 18 50 40Z"/>',
  ];
  const art = spots.map(s => `<svg style="left:${s.xPct}%;top:${s.yPct}%" viewBox="0 0 60 52" stroke="#895333" stroke-width="3">${debris[s.id]}</svg>`).join('') + '<i></i>';
  const { board, drag, meter, finish } = openChore(host, 'sweep', title, desc, art, manual => {
    if (manual) host.clampRating(0.03, 'cleanliness');
    onDone(manual);
  });
  const broom = board.querySelector('i')!;
  const items = board.querySelectorAll('svg');
  let count = 0;
  drag((x, y) => {
    broom.style.left = x + '%';
    broom.style.top = y + '%';
    for (const spot of sweepSpotsAtPoint(x, y, spots)) {
      items[spot.id].classList.add('swept');
      sfx.playSweep();
      meter.value = ++count / spots.length;
    }
    if (count === spots.length) finish();
  });
}
