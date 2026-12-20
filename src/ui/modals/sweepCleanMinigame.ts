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
  const ac = new AbortController();
  let cleanedCount = 0;
  let dragging = false;
  let finished = false;
  let finishTimer: number | null = null;

  const spotsHtml = spots
    .map(
      (s) =>
        `<div id="sweep-spot-${s.id}" class="sweep-spot" style="left:${s.xPct}%;top:${s.yPct}%;" aria-hidden="true">${s.icon}</div>`
    )
    .join('');

  host.openModal(
    title,
    `
      <div style="font-size:12px;color:#44403c;margin-bottom:6px;line-height:1.35;">${desc}</div>
      <div style="font-size:11.5px;color:#15803d;font-weight:700;margin-bottom:6px;text-align:center;">
        Usap layar atau ketuk <strong>4 titik kotoran</strong> (+0,03★ bonus sapu manual)!
      </div>
      <div id="sweep-pad" class="sweep-pad">
        ${spotsHtml}
        <div id="sweep-broom" class="sweep-broom" aria-hidden="true">🧹</div>
      </div>
      <div class="sweep-progress-track">
        <div id="sweep-bar-fill" class="sweep-progress-fill" style="width:0%;"></div>
      </div>
      <div class="btn-row" style="gap:6px;align-items:center;">
        <div id="sweep-status" style="flex:1;font-size:11.5px;font-weight:700;color:#0f766e;">
          Bersihkan kotoran: 0 / ${spots.length}
        </div>
        <button id="btn-sweep-skip" class="btn-secondary" style="font-size:12px;padding:7px 12px;">
          Lewati (Cepat)
        </button>
      </div>
    `
  );

  const pad = document.getElementById('sweep-pad') as HTMLElement | null;
  const broom = document.getElementById('sweep-broom') as HTMLElement | null;
  const bar = document.getElementById('sweep-bar-fill') as HTMLElement | null;
  const statusEl = document.getElementById('sweep-status') as HTMLElement | null;
  const skipBtn = document.getElementById('btn-sweep-skip') as HTMLButtonElement | null;

  const finish = (manual: boolean) => {
    if (finished) return;
    finished = true;
    if (finishTimer !== null) {
      window.clearTimeout(finishTimer);
      finishTimer = null;
    }
    ac.abort();
    host.closeModal();
    host.recordWeeklyProgress('repair_or_clean', 1);
    if (manual) {
      host.clampRating(0.03, 'cleanliness');
    }
    onDone(manual);
  };

  const handlePointerAt = (clientX: number, clientY: number) => {
    if (finished || !pad || !host.modalOpen) return;
    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

    if (broom) {
      broom.style.left = `${xPct.toFixed(1)}%`;
      broom.style.top = `${yPct.toFixed(1)}%`;
      broom.classList.add('active');
    }

    const newlyCleaned = sweepSpotsAtPoint(xPct, yPct, spots, 18);
    if (newlyCleaned.length === 0) return;

    sfx.playSweep();
    for (const s of newlyCleaned) {
      cleanedCount += 1;
      sfx.playComboStep(cleanedCount);
      const el = document.getElementById(`sweep-spot-${s.id}`);
      if (el) {
        el.textContent = '✨';
        el.classList.add('cleaned');
      }
    }

    const pct = Math.round((cleanedCount / spots.length) * 100);
    if (bar) bar.style.width = `${pct}%`;
    if (statusEl) {
      statusEl.textContent =
        cleanedCount >= spots.length
          ? '✨ Kinclong sempurna! (+0,03★ Bonus)'
          : `Bersihkan kotoran: ${cleanedCount} / ${spots.length}`;
    }

    if (cleanedCount >= spots.length) {
      sfx.playCash();
      finishTimer = window.setTimeout(() => finish(true), 140);
    }
  };

  if (pad) {
    pad.addEventListener(
      'pointerdown',
      (ev: PointerEvent) => {
        dragging = true;
        try {
          pad.setPointerCapture(ev.pointerId);
        } catch {
          // Ignore browsers that reject pointer capture on synthetic events
        }
        handlePointerAt(ev.clientX, ev.clientY);
      },
      { signal: ac.signal }
    );
    pad.addEventListener(
      'pointermove',
      (ev: PointerEvent) => {
        if (!dragging) return;
        handlePointerAt(ev.clientX, ev.clientY);
      },
      { signal: ac.signal }
    );
    const stopDrag = () => {
      dragging = false;
      broom?.classList.remove('active');
    };
    pad.addEventListener('pointerup', stopDrag, { signal: ac.signal });
    pad.addEventListener('pointercancel', stopDrag, { signal: ac.signal });
  }

  skipBtn?.addEventListener(
    'click',
    () => {
      sfx.playSweep();
      finish(false);
    },
    { signal: ac.signal }
  );
}
