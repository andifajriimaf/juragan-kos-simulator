import { sfx } from '../../audio/index.ts';
import { openChore, targets, type Chore } from './cozyChore.ts';

export interface QuickRepairMinigameHost {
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

export function launchQuickRepairMinigame(
  host: QuickRepairMinigameHost,
  title: string,
  desc: string,
  onDone: (perfect?: boolean) => void
): void {
  const kind = repairScene(title);
  const game = openChore(host, kind, title, desc, artwork[kind], manual => {
    if (manual) host.clampRating(0.04);
    onDone(manual);
  });
  const { board, meter, hint, signal, drag, finish } = game;
  const tool = board.querySelector('i')!;
  if (kind === 'jug') {
    let started = 0;
    let frame = 0;
    function stop() {
      cancelAnimationFrame(frame);
      board.classList.remove('flowing');
    }
    signal.addEventListener('abort', stop, { once: true });
    function fill(now: number) {
      meter.value = Math.min(1, Math.max(0, now - started) / 1650);
      tool.style.transform = 'scaleY(' + meter.value + ')';
      if (meter.value < 1) frame = requestAnimationFrame(fill);
      else { stop(); finish(); }
    }
    drag((x, y, start) => {
      if (!start || x < 25 || x > 79 || y > 45) return;
      sfx.playWaterPlant();
      started = performance.now() - meter.value * 1650;
      board.classList.add('flowing');
      frame = requestAnimationFrame(fill);
    }, stop);
  } else if (kind === 'wifi') {
    let plugged = false;
    drag((x, y, start) => {
      if (!plugged && y > 43 && y < 94 && x > 55 && x < 100 && (start || x < 69)) {
        plugged = true;
        meter.value = 0.5;
        sfx.playClick();
        board.classList.add('plugged');
        hint.textContent = 'Tekan tombol daya untuk menyalakan WiFi';
      } else if (plugged && start && Math.hypot(x - 44, (y - 71)/2) < 11) {
        finish();
      }
    });
  } else if (kind === 'bulb') {
    let angle = 0;
    drag((x, y, start) => {
      const next = Math.atan2(y - 61, (x - 50)*2);
      if (start) {
        if (Math.hypot(x - 50, (y - 61)/2) > 22) { angle = NaN; return; }
        meter.value += 1/3;
        sfx.playClick();
      } else if (Number.isFinite(angle)) {
        const delta = Math.atan2(Math.sin(next-angle), Math.cos(next-angle));
        meter.value += Math.abs(delta) / (2*Math.PI);
      } else return;
      angle = next;
      tool.style.transform = 'translateY(' + (1-meter.value)*16 + '%) rotate(' + (1-meter.value)*-18 + 'deg)';
      if (meter.value >= 0.999) finish();
    });
  } else if (kind === 'ac') {
    const patches = board.querySelectorAll('b');
    let cleaned = 0;
    drag((x, y) => {
      if (x < 14 || x > 84 || y < 19 || y > 73) return;
      tool.style.left = x + '%';
      tool.style.top = y + '%';
      patches.forEach((patch, i) => {
        if (patch.hidden || Math.abs(x - (26 + i*12)) > 9) return;
        patch.hidden = true;
        sfx.playSweep();
        meter.value = ++cleaned / patches.length;
        if (cleaned === patches.length) finish();
      });
    });
  } else {
    let count = 0;
    board.querySelectorAll('button').forEach((btn, i) => {
      btn.addEventListener('click', () => {
        btn.disabled = true;
        tool.style.top = [17, 42, 68][i] + '%';
        tool.animate([{ transform: 'rotate(-12deg)' }, { transform: 'rotate(12deg)' }], 280);
        sfx.playComboStep(++count);
        meter.value = count / 3;
        if (count === 3) finish();
      }, { once: true, signal });
    });
  }
}

type Repair = Exclude<Chore, 'water' | 'sweep' | 'coffee'>;
export function repairScene(title: string): Repair {
  if (title.includes('Router')) return 'wifi';
  if (title.includes('Galon')) return 'jug';
  if (title.includes('Bohlam')) return 'bulb';
  if (title.includes('Perbaiki AC')) return 'ac';
  return 'screws';
}

const artwork: Record<Repair, string> = {
  bulb: '<i><svg viewBox="0 0 100 104"><path fill="#fff2b9" stroke="#be7726" stroke-width="4" d="M29 1h42v13a46 46 0 1 1-42 0Z"/><path d="M40 3l3 55q-18-20-13 1t20-1q16-22 20 1t-14 0l5-56" fill="none" stroke="#eda12d" stroke-width="5"/></svg></i>',
  ac: Array.from({ length: 5 }, (_, i) => `<b style="left:${20+i*12}%"></b>`).join('') + '<i></i>',
  wifi: '<i></i><b></b>',
  jug: '<i></i><b></b>',
  screws: targets(3, 'Baut') + '<i></i>',
};
