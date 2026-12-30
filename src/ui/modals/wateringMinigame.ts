import { openChore, targets } from './cozyChore.ts';
import { sfx } from '../../audio/index.ts';

export interface WateringMinigameHost {
  readonly staffHired: boolean;
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
  clampRating(delta: number): void;
}


export function launchWateringMinigame(
  host: WateringMinigameHost,
  title: string,
  desc: string,
  onDone: (perfect?: boolean) => void
): void {
  const { board, signal, meter, finish } = openChore(host, 'water', title, desc,
    targets(3, 'Siram pot') + '<i></i>', manual => {
      if (manual) host.clampRating(0.04);
      onDone(manual);
    });
  const can = board.querySelector('i')!;
  let count = 0;
  board.querySelectorAll('button').forEach((pot, i) => {
    pot.addEventListener('click', () => {
      pot.disabled = true;
      can.style.left = (28 + 31*i) + '%';
      can.animate([{ transform: 'rotate(0)' }, { transform: 'rotate(-32deg)' }, { transform: 'rotate(-15deg)' }], 440);
      sfx.playWaterPlant();
      sfx.playComboStep(++count);
      meter.value = count/3;
      if (count === 3) finish();
    }, { once: true, signal });
  });
}
