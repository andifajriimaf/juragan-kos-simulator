import { openChore } from './cozyChore.ts';
import { sfx } from '../../audio/index.ts';

export interface BrewCoffeeMinigameHost {
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
}

export function launchBrewCoffeeMinigame(
  host: BrewCoffeeMinigameHost,
  title: string,
  desc: string,
  onDone: () => void
): void {
  const { board, hint, meter, delay, signal, finish } = openChore(host, 'coffee', title, desc,
    '<button type="button">Mulai</button><i></i><b></b>', onDone);
  const start = board.querySelector('button')!;
  start.addEventListener('click', () => {
    start.hidden = true;
    hint.textContent = 'Menakar kopi dan gula aren…';
    board.classList.add('powder');
    meter.value = 0.2;
    sfx.playComboStep(1);
    delay(650, () => {
      hint.textContent = 'Menuang air panas…';
      board.classList.add('pour');
      meter.value = 0.55;
      sfx.playSizzle('fry');
    });
    delay(1350, () => {
      hint.textContent = 'Mengaduk kopi…';
      board.classList.add('stir');
      meter.value = 0.85;
      sfx.playComboStep(2);
    });
    delay(2350, () => finish());
  }, { once: true, signal });
}
