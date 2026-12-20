import { sfx } from '../../audio';

export interface BrewCoffeeMinigameHost {
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  recordWeeklyProgress(
    kind: 'collect_rent' | 'jastip_warung' | 'repair_or_clean' | 'resolve_drama',
    delta?: number
  ): void;
}

interface BrewStep {
  readonly phase: 'powder' | 'pour' | 'stir';
  readonly status: string;
  readonly fillPct: number;
  readonly liquidColor: string;
  readonly showSteam: boolean;
  readonly showSpoon: boolean;
  readonly showCrema: boolean;
}

const BREW_STEPS: readonly BrewStep[] = [
  {
    phase: 'powder',
    status: 'Menakar bubuk kopi tubruk dan gula aren…',
    fillPct: 12,
    liquidColor: '#451a03',
    showSteam: false,
    showSpoon: false,
    showCrema: false,
  },
  {
    phase: 'pour',
    status: 'Menuang air panas perlahan ke dalam cangkir…',
    fillPct: 72,
    liquidColor: '#3b1d0b',
    showSteam: true,
    showSpoon: false,
    showCrema: false,
  },
  {
    phase: 'stir',
    status: 'Mengaduk kopi sampai rata dan harum…',
    fillPct: 86,
    liquidColor: '#6b3416',
    showSteam: true,
    showSpoon: true,
    showCrema: true,
  },
];

/** Animasi seduh kopi otomatis: satu ketukan memulai proses meracik, menuang, mengaduk, lalu menyajikan. */
export function launchBrewCoffeeMinigame(
  host: BrewCoffeeMinigameHost,
  title: string,
  desc: string,
  onDone: () => void
): void {
  let started = false;
  let finished = false;
  let doneTimer = 0;

  host.openModal(
    title,
    `
      <div style="font-size:12px;color:#44403c;margin-bottom:8px;line-height:1.35;">${desc}</div>
      <div id="coffee-brew-stage" class="coffee-brew-stage" data-phase="idle" aria-live="polite">
        <div class="coffee-kettle" aria-hidden="true"><span class="coffee-kettle-body"></span></div>
        <div class="coffee-water-stream" aria-hidden="true"></div>
        <div class="coffee-powder" aria-hidden="true"><span></span><span></span><span></span><span></span></div>
        <div id="coffee-steam" class="coffee-steam hidden" aria-hidden="true">
          <span></span><span></span><span></span>
        </div>
        <div class="coffee-recipient" aria-hidden="true">
          <span class="coffee-recipient-head"></span>
          <span class="coffee-recipient-body"></span>
          <span class="coffee-recipient-heart">♥</span>
        </div>
        <div class="coffee-mug-wrap">
          <div id="coffee-spoon" class="coffee-spoon hidden" aria-hidden="true"></div>
          <div class="coffee-mug">
            <div id="coffee-liquid" class="coffee-liquid" style="height:0%;background:#451a03;">
              <div id="coffee-crema" class="coffee-crema hidden"></div>
            </div>
          </div>
          <div class="coffee-mug-handle"></div>
        </div>
        <div class="coffee-saucer"></div>
      </div>
      <div id="coffee-step-dots" class="coffee-step-dots">
        <span class="active">1. Racik</span>
        <span>2. Seduh</span>
        <span>3. Aduk</span>
      </div>
      <div id="coffee-brew-status" style="text-align:center;font-size:12px;font-weight:700;color:#78350f;min-height:18px;margin-bottom:8px;">
        Tekan mulai, lalu biarkan Barista meracik kopi untuk penyewa.
      </div>
      <button id="btn-coffee-brew-step" class="btn-primary" style="width:100%;font-size:13.5px;padding:10px 12px;">
        ☕ Mulai Meracik Kopi
      </button>
    `
  );

  const stageEl = document.getElementById('coffee-brew-stage') as HTMLElement | null;
  const liquidEl = document.getElementById('coffee-liquid') as HTMLElement | null;
  const cremaEl = document.getElementById('coffee-crema') as HTMLElement | null;
  const steamEl = document.getElementById('coffee-steam') as HTMLElement | null;
  const spoonEl = document.getElementById('coffee-spoon') as HTMLElement | null;
  const statusEl = document.getElementById('coffee-brew-status') as HTMLElement | null;
  const btn = document.getElementById('btn-coffee-brew-step') as HTMLButtonElement | null;
  const dots = Array.from(document.querySelectorAll<HTMLElement>('#coffee-step-dots span'));

  const renderStepVisual = (idx: number) => {
    const cfg = BREW_STEPS[idx];
    if (!cfg) return;
    if (stageEl) stageEl.dataset.phase = cfg.phase;
    if (liquidEl) {
      liquidEl.style.height = `${cfg.fillPct}%`;
      liquidEl.style.background = cfg.liquidColor;
    }
    steamEl?.classList.toggle('hidden', !cfg.showSteam);
    spoonEl?.classList.toggle('hidden', !cfg.showSpoon);
    spoonEl?.classList.toggle('stirring', cfg.showSpoon);
    cremaEl?.classList.toggle('hidden', !cfg.showCrema);
    if (statusEl) statusEl.textContent = cfg.status;
    dots.forEach((dot, i) => {
      dot.classList.toggle('done', i < idx);
      dot.classList.toggle('active', i === idx);
    });
  };

  const finishServing = () => {
    if (!host.modalOpen || finished) return;
    finished = true;
    if (stageEl) stageEl.dataset.phase = 'serve';
    steamEl?.classList.remove('hidden');
    if (cremaEl) cremaEl.classList.remove('hidden');
    if (spoonEl) {
      spoonEl.classList.remove('hidden');
      spoonEl.classList.remove('stirring');
    }
    dots.forEach((dot) => {
      dot.classList.add('done');
      dot.classList.remove('active');
    });
    if (statusEl) {
      statusEl.style.color = '#15803d';
      statusEl.textContent = 'Kopi hangat siap — diantar ke penyewa!';
    }
    if (btn) btn.textContent = '✨ Kopi siap disajikan';
    sfx.playBell();
    doneTimer = window.setTimeout(() => {
      window.clearTimeout(doneTimer);
      if (!host.modalOpen) return;
      host.closeModal();
      host.recordWeeklyProgress('repair_or_clean', 1);
      onDone();
    }, 760);
  };

  btn?.addEventListener('click', () => {
    if (started || finished || !host.modalOpen) return;
    started = true;
    if (btn) {
      btn.disabled = true;
      btn.textContent = 'Sedang meracik kopi…';
    }
    sfx.playComboStep(1);
    renderStepVisual(0);

    window.setTimeout(() => {
      if (!host.modalOpen || finished) return;
      sfx.playSizzle('fry');
      sfx.playComboStep(2);
      renderStepVisual(1);
      window.setTimeout(() => {
        if (!host.modalOpen || finished) return;
        renderStepVisual(2);
        window.setTimeout(finishServing, 1_050);
      }, 1_050);
    }, 850);
  });
}
