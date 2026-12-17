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
  readonly label: string;
  readonly status: string;
  readonly fillPct: number;
  readonly liquidColor: string;
  readonly showSteam: boolean;
  readonly showSpoon: boolean;
  readonly showCrema: boolean;
}

const BREW_STEPS: readonly BrewStep[] = [
  {
    label: '🥄 1/3 · Tuang Bubuk Kopi & Gula',
    status: 'Cangkir siap! Masukkan bubuk kopi tubruk & gula aren dulu.',
    fillPct: 0,
    liquidColor: '#451a03',
    showSteam: false,
    showSpoon: false,
    showCrema: false,
  },
  {
    label: '🫖 2/3 · Tuang Air Panas Mendidih',
    status: 'Bubuk kopi & gula sudah masuk! Sekarang seduh pakai air panas.',
    fillPct: 24,
    liquidColor: '#3b1d0b',
    showSteam: false,
    showSpoon: false,
    showCrema: false,
  },
  {
    label: '🌀 3/3 · Aduk Kopi Hingga Harum',
    status: 'Uap hangat mulai naik! Aduk rata biar aromanya makin mantap.',
    fillPct: 76,
    liquidColor: '#5c2d14',
    showSteam: true,
    showSpoon: true,
    showCrema: false,
  },
];

/** Mini-game khusus Seduh Kopi Panas (3 langkah barista: tuang kopi, seduh air panas, aduk) — beda dari bar perbaikan saklar. */
export function launchBrewCoffeeMinigame(
  host: BrewCoffeeMinigameHost,
  title: string,
  desc: string,
  onDone: () => void
): void {
  let step = 0;
  let finished = false;
  let doneTimer = 0;

  host.openModal(
    title,
    `
      <div style="font-size:12px;color:#44403c;margin-bottom:8px;line-height:1.35;">${desc}</div>
      <div class="coffee-brew-stage" aria-live="polite">
        <div id="coffee-steam" class="coffee-steam hidden" aria-hidden="true">
          <span></span><span></span><span></span>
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
        <span class="active">1. Kopi</span>
        <span>2. Seduh</span>
        <span>3. Aduk</span>
      </div>
      <div id="coffee-brew-status" style="text-align:center;font-size:12px;font-weight:700;color:#78350f;min-height:18px;margin-bottom:8px;">
        ${BREW_STEPS[0].status}
      </div>
      <button id="btn-coffee-brew-step" class="btn-primary" style="width:100%;font-size:13.5px;padding:10px 12px;">
        ${BREW_STEPS[0].label}
      </button>
    `
  );

  const liquidEl = document.getElementById('coffee-liquid') as HTMLElement | null;
  const cremaEl = document.getElementById('coffee-crema') as HTMLElement | null;
  const steamEl = document.getElementById('coffee-steam') as HTMLElement | null;
  const spoonEl = document.getElementById('coffee-spoon') as HTMLElement | null;
  const statusEl = document.getElementById('coffee-brew-status') as HTMLElement | null;
  const btn = document.getElementById('btn-coffee-brew-step') as HTMLButtonElement | null;
  const dots = Array.from(document.querySelectorAll<HTMLElement>('#coffee-step-dots span'));

  const renderStepVisual = (idx: number) => {
    const cfg = BREW_STEPS[Math.min(idx, BREW_STEPS.length - 1)];
    if (liquidEl) {
      liquidEl.style.height = `${cfg.fillPct}%`;
      liquidEl.style.background = cfg.liquidColor;
    }
    steamEl?.classList.toggle('hidden', !cfg.showSteam);
    spoonEl?.classList.toggle('hidden', !cfg.showSpoon);
    cremaEl?.classList.toggle('hidden', !cfg.showCrema);
    if (statusEl) statusEl.textContent = cfg.status;
    if (btn) btn.textContent = cfg.label;
    dots.forEach((d, i) => {
      d.classList.toggle('done', i < idx);
      d.classList.toggle('active', i === idx);
    });
  };

  btn?.addEventListener('click', () => {
    if (finished || !host.modalOpen) return;
    step += 1;
    if (step === 1) {
      sfx.playClick();
      renderStepVisual(1);
    } else if (step === 2) {
      sfx.playSizzle('fry');
      renderStepVisual(2);
    } else {
      finished = true;
      sfx.playBell();
      if (liquidEl) {
        liquidEl.style.height = '86%';
        liquidEl.style.background = '#6b3416';
      }
      steamEl?.classList.remove('hidden');
      cremaEl?.classList.remove('hidden');
      spoonEl?.classList.remove('hidden');
      spoonEl?.classList.add('stirring');
      dots.forEach((d) => {
        d.classList.add('done');
        d.classList.remove('active');
      });
      if (statusEl) {
        statusEl.style.color = '#15803d';
        statusEl.textContent = '☕ Kopi panas harum siap disajikan!';
      }
      if (btn) {
        btn.disabled = true;
        btn.textContent = '✨ Menyajikan Kopi...';
      }
      doneTimer = window.setTimeout(() => {
        window.clearTimeout(doneTimer);
        if (!host.modalOpen) return;
        host.closeModal();
        host.recordWeeklyProgress('repair_or_clean', 1);
        onDone();
      }, 420);
    }
  });
}
