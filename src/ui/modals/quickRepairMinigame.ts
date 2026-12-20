import { sfx } from '../../audio';
import { QUICK_REPAIR_DURATION_SEC } from '../../game/core/minigameBonuses';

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
  let progress = 0;
  let perfectHits = 0;
  let pos = 10;
  let dir = 1;
  let rafId = 0;
  let timeLeft = QUICK_REPAIR_DURATION_SEC;
  let lastTs = performance.now();
  let finished = false;

  const cleanup = () => {
    if (rafId) cancelAnimationFrame(rafId);
    rafId = 0;
  };

  host.openModal(
    title,
    `
        <div style="font-size:12px;color:#44403c;margin-bottom:6px;line-height:1.35;">${desc}</div>
        <div style="display:flex;justify-content:space-between;align-items:center;font-size:11.5px;font-weight:700;margin-bottom:4px;">
          <span style="color:#15803d;">Ketuk di <strong>Zona Hijau</strong> → Sempurna = Hemat 40% &amp; Lebih Awet!</span>
          <span id="repair-timer" style="color:#b45309;white-space:nowrap;">⏱ ${QUICK_REPAIR_DURATION_SEC.toFixed(1)} dtk</span>
        </div>
        <div id="repair-track" style="position:relative;height:30px;border-radius:999px;background:#cbd5e1;overflow:hidden;border:2px solid #94a3b8;margin-bottom:6px;">
          <div style="position:absolute;left:35%;width:30%;top:0;bottom:0;background:rgba(34,197,94,0.55);border-left:2px solid #15803d;border-right:2px solid #15803d;"></div>
          <div id="repair-needle" style="position:absolute;left:0;top:2px;bottom:2px;width:10px;border-radius:5px;background:#dc2626;box-shadow:0 0 6px rgba(220,38,38,0.8);will-change:transform;transform:translate3d(20px,0,0);"></div>
        </div>
        <div style="background:#e2e8f0;border-radius:999px;height:10px;overflow:hidden;margin-bottom:6px;">
          <div id="repair-bar-fill" style="height:100%;width:0%;background:linear-gradient(90deg,#f59e0b,#22c55e);transition:width 0.14s;"></div>
        </div>
        <div id="repair-feedback" style="text-align:center;font-size:11.5px;font-weight:700;min-height:16px;color:#0f766e;margin-bottom:6px;"></div>
        <div class="btn-row" style="gap:6px;flex-wrap:wrap;">
          <button id="btn-repair-tap" class="btn-success" style="flex:1;font-size:13.5px;padding:9px 10px;">
            🔧 Sambung / Putar! (0%)
          </button>
          <button id="btn-repair-instant" class="btn-secondary" style="font-size:12px;padding:9px 10px;">
            ⚡ Bayar Instan
          </button>
          ${
            host.staffHired
              ? `<button id="btn-repair-skip" class="btn-secondary" style="font-size:12px;padding:9px 10px;">Serahkan Kang Ujang</button>`
              : ''
          }
        </div>
      `
  );

  const track = document.getElementById('repair-track') as HTMLElement | null;
  const needle = document.getElementById('repair-needle') as HTMLElement | null;
  const bar = document.getElementById('repair-bar-fill') as HTMLElement | null;
  const timerEl = document.getElementById('repair-timer') as HTMLElement | null;
  const fb = document.getElementById('repair-feedback') as HTMLElement | null;
  const btn = document.getElementById('btn-repair-tap') as HTMLButtonElement | null;
  const instantBtn = document.getElementById('btn-repair-instant') as HTMLButtonElement | null;
  const skipBtn = document.getElementById('btn-repair-skip') as HTMLButtonElement | null;
  const trackW = Math.max(120, (track?.clientWidth || 260) - 8);

  const finishAction = (isPerfect: boolean) => {
    if (finished) return;
    finished = true;
    cleanup();
    host.closeModal();
    host.recordWeeklyProgress('repair_or_clean', 1);
    if (isPerfect) {
      host.clampRating(0.04);
    }
    onDone(isPerfect);
  };

  const tick = (now: number) => {
    if (finished || !host.modalOpen || !needle) {
      cleanup();
      return;
    }
    const dt = Math.min(0.05, (now - lastTs) / 1000);
    lastTs = now;
    timeLeft = Math.max(0, timeLeft - dt);
    if (timerEl) {
      timerEl.textContent = `⏱ ${timeLeft.toFixed(1)} dtk`;
    }
    if (timeLeft <= 0) {
      finishAction(false);
      return;
    }
    pos += dir * dt * 112;
    if (pos >= 96) {
      pos = 96;
      dir = -1;
    } else if (pos <= 4) {
      pos = 4;
      dir = 1;
    }
    const curTrackW = Math.max(120, (track?.clientWidth || trackW || 260) - 10);
    needle.style.transform = `translate3d(${((pos / 100) * curTrackW).toFixed(1)}px,0,0)`;
    rafId = requestAnimationFrame(tick);
  };
  rafId = requestAnimationFrame(tick);

  instantBtn?.addEventListener('click', () => {
    sfx.playClick();
    finishAction(false);
  });

  btn?.addEventListener('click', () => {
    const inZone = pos >= 36 && pos <= 64;
    if (inZone) {
      progress += 50;
      perfectHits += 1;
      sfx.playComboStep(perfectHits + 1);
      if (fb) {
        fb.style.color = '#15803d';
        fb.textContent = 'PAS SEMPURNA! Kerja super rapi!';
      }
    } else {
      progress += 34;
      sfx.playComboStep(1);
      if (fb) {
        fb.style.color = '#b45309';
        fb.textContent = 'Lumayan! Coba pas di zona hijau ya.';
      }
    }
    const pct = Math.min(100, Math.round(progress));
    if (bar) bar.style.width = `${pct}%`;
    if (btn) btn.textContent = `Kerjakan Sekarang! (${pct}%)`;
    if (progress >= 100) {
      finishAction(perfectHits >= 2);
    }
  });

  skipBtn?.addEventListener('click', () => {
    sfx.playClick();
    finishAction(false);
  });
}
