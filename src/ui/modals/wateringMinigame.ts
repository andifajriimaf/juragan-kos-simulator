// Mini-game menyiram tanaman: beda dari mini-game saklar/repair (jarum zona hijau).
// Pemain menekan tombol siram 3×; kaleng penyiram menunduk, aliran air jatuh ke
// tiap pot, dan tanaman tumbuh segar. Animasi memakai CSS keyframes, tanpa loop rAF.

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

const PLANT_EMOJI = ['🌱', '🌿', '🌷'] as const;

export function launchWateringMinigame(
  host: WateringMinigameHost,
  title: string,
  desc: string,
  onDone: (perfect?: boolean) => void
): void {
  const plantsHtml = PLANT_EMOJI.map(
    (emoji, i) =>
      `<div class="water-plant" data-water-plant="${i}"><span class="water-pot" aria-hidden="true"></span><span class="water-leaves" aria-hidden="true">${emoji}</span></div>`
  ).join('');

  host.openModal(
    title,
    `
      <div class="water-minigame">
        <div class="water-desc">${desc}</div>
        <div id="water-garden" class="water-garden" aria-hidden="true">
          <div class="water-sun"></div>
          <div class="water-cloud"></div>
          <div class="water-soil"></div>
          <div class="water-plants">${plantsHtml}</div>
          <div class="water-can">
            <svg viewBox="0 0 72 58" class="water-can-svg">
              <path d="M18 22h27a7 7 0 0 1 7 7v10a9 9 0 0 1-9 9H20a9 9 0 0 1-9-9V29a7 7 0 0 1 7-7Z" fill="#0ea5e9"/>
              <path d="M52 27 68 17" stroke="#0ea5e9" stroke-width="6" stroke-linecap="round"/>
              <path d="M21 22c0-8 6-14 14-14" fill="none" stroke="#0369a1" stroke-width="5" stroke-linecap="round"/>
              <path d="M15 31h32" stroke="#bae6fd" stroke-width="3" stroke-linecap="round" opacity="0.75"/>
            </svg>
          </div>
          <div class="water-drops">
            <span></span><span></span><span></span><span></span><span></span><span></span>
          </div>
          <div class="water-puddle"></div>
        </div>
        <div class="water-meter" role="progressbar" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
          <span id="water-bar-fill"></span>
        </div>
        <div id="water-feedback" class="water-feedback">Siram 3 tanaman sampai tanah lembap 🌿</div>
        <div class="btn-row" style="gap:6px;">
          <button id="btn-water-pour" class="btn-success water-pour-btn" type="button">
            💧 Siram Sekarang! (0/3)
          </button>
          ${
            host.staffHired
              ? `<button id="btn-water-skip" class="btn-secondary" type="button" style="font-size:12px;padding:9px 10px;">Serahkan Kang Ujang</button>`
              : ''
          }
        </div>
      </div>
    `
  );

  const garden = document.getElementById('water-garden');
  const bar = document.getElementById('water-bar-fill');
  const meter = document.querySelector<HTMLElement>('.water-meter');
  const fb = document.getElementById('water-feedback');
  const btn = document.getElementById('btn-water-pour') as HTMLButtonElement | null;
  const skipBtn = document.getElementById('btn-water-skip');

  let pours = 0;
  let finished = false;
  let finishTimer: number | null = null;

  const finish = (perfect: boolean) => {
    if (finished) return;
    finished = true;
    if (finishTimer !== null) {
      window.clearTimeout(finishTimer);
      finishTimer = null;
    }
    host.closeModal();
    host.recordWeeklyProgress('repair_or_clean', 1);
    if (perfect) host.clampRating(0.04);
    onDone(perfect);
  };

  const updateMeter = () => {
    const pct = Math.round((pours / 3) * 100);
    if (bar) bar.style.width = `${pct}%`;
    if (meter) meter.setAttribute('aria-valuenow', String(pct));
    if (btn) {
      btn.textContent = pours >= 3 ? '🌿 Tanaman Segar!' : `💧 Siram Sekarang! (${pours}/3)`;
      btn.disabled = pours >= 3;
    }
  };

  btn?.addEventListener('click', () => {
    if (finished || pours >= 3) return;
    pours += 1;
    sfx.playWaterPlant();
    sfx.playComboStep(pours);
    if (garden) {
      garden.classList.remove('pouring');
      // Restart animasi kaleng & tetesan pada setiap siraman.
      void garden.offsetWidth;
      garden.classList.add('pouring');
    }
    const plant = garden?.querySelector<HTMLElement>(`[data-water-plant="${pours - 1}"]`);
    if (plant) plant.classList.add('watered');
    updateMeter();
    if (fb) {
      fb.textContent =
        pours >= 3
          ? 'Tanaman segar & tanah lembap! Teras jadi asri 🌿'
          : pours === 2
            ? 'Bagus! Satu tanaman lagi untuk membuat teras asri.'
            : 'Tanah mulai lembap… siram tanaman berikutnya!';
    }
    if (pours >= 3) {
      sfx.playBell();
      finishTimer = window.setTimeout(() => finish(true), 650);
    }
  });

  skipBtn?.addEventListener('click', () => {
    sfx.playClick();
    finish(false);
  });
}
