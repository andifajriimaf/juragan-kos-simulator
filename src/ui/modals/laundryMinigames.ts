import { sfx } from '../../audio/index.ts';
import type { LaundryState } from '../../types.ts';
import { escapeHtml } from '../html.ts';

export type StainBottleId = 'water' | 'degreaser' | 'enzyme' | 'ink';

export interface StainBottleDef {
  readonly id: StainBottleId;
  readonly name: string;
  readonly sublabel: string;
  readonly capColor: string;
  readonly ringColor: string;
}

export interface StainCaseDef {
  readonly id: string;
  readonly label: string;
  readonly bottleId: StainBottleId;
  readonly spotColor: string;
  readonly spotBorder: string;
}

export interface StainSpot {
  readonly id: number;
  readonly xPct: number;
  readonly yPct: number;
  readonly sizePx: number;
  cleaned: boolean;
}

export interface IronZone {
  readonly id: number;
  readonly xPct: number;
  readonly yPct: number;
  ironed: boolean;
}

export interface LaundryMinigameHost {
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
}

export const STAIN_BOTTLES: ReadonlyArray<StainBottleDef> = [
  { id: 'water', name: 'Air', sublabel: 'Makanan, Minuman', capColor: '#38bdf8', ringColor: '#0284c7' },
  { id: 'degreaser', name: 'Pembersih Lemak', sublabel: 'Minyak, Lemak', capColor: '#facc15', ringColor: '#ca8a04' },
  { id: 'enzyme', name: 'Enzim', sublabel: 'Tanah, Debu', capColor: '#4ade80', ringColor: '#16a34a' },
  { id: 'ink', name: 'Pena Tinta', sublabel: 'Tinta, Lem', capColor: '#a855f7', ringColor: '#7e22ce' },
];

export const STAIN_CASES: ReadonlyArray<StainCaseDef> = [
  {
    id: 'ketchup',
    label: 'Saus Tomat (Ketchup)',
    bottleId: 'water',
    spotColor: 'rgba(185, 28, 28, 0.85)',
    spotBorder: 'rgba(239, 68, 68, 0.5)',
  },
  {
    id: 'coffee',
    label: 'Kopi Susu',
    bottleId: 'water',
    spotColor: 'rgba(120, 53, 15, 0.82)',
    spotBorder: 'rgba(180, 83, 9, 0.45)',
  },
  {
    id: 'oil',
    label: 'Minyak Goreng / Kuah',
    bottleId: 'degreaser',
    spotColor: 'rgba(202, 138, 4, 0.78)',
    spotBorder: 'rgba(234, 179, 8, 0.5)',
  },
  {
    id: 'mud',
    label: 'Tanah / Lumpur',
    bottleId: 'enzyme',
    spotColor: 'rgba(101, 67, 33, 0.85)',
    spotBorder: 'rgba(132, 204, 22, 0.35)',
  },
  {
    id: 'ink',
    label: 'Tinta Pulpen',
    bottleId: 'ink',
    spotColor: 'rgba(30, 58, 138, 0.88)',
    spotBorder: 'rgba(99, 102, 241, 0.5)',
  },
];

const STAIN_SPOT_LAYOUT: ReadonlyArray<{ readonly xPct: number; readonly yPct: number; readonly sizePx: number }> = [
  { xPct: 33, yPct: 34, sizePx: 34 },
  { xPct: 50, yPct: 58, sizePx: 40 },
  { xPct: 65, yPct: 38, sizePx: 32 },
  { xPct: 48, yPct: 32, sizePx: 28 },
];

const IRON_ZONE_LAYOUT: ReadonlyArray<{ readonly xPct: number; readonly yPct: number }> = [
  { xPct: 24, yPct: 46 },
  { xPct: 42, yPct: 36 },
  { xPct: 58, yPct: 36 },
  { xPct: 42, yPct: 64 },
  { xPct: 58, yPct: 64 },
  { xPct: 76, yPct: 46 },
];

export function pickStainCase(rng: () => number = Math.random): StainCaseDef {
  const idx = Math.floor(Math.max(0, Math.min(0.9999, rng())) * STAIN_CASES.length);
  return STAIN_CASES[idx] ?? STAIN_CASES[0];
}

export function createStainSpots(rng: () => number = Math.random): StainSpot[] {
  return STAIN_SPOT_LAYOUT.map((base, id) => ({
    id,
    xPct: Math.max(24, Math.min(76, Math.round(base.xPct + (rng() - 0.5) * 8))),
    yPct: Math.max(24, Math.min(74, Math.round(base.yPct + (rng() - 0.5) * 8))),
    sizePx: base.sizePx,
    cleaned: false,
  }));
}

export function scrubStainAtPoint(
  xPct: number,
  yPct: number,
  spots: readonly StainSpot[],
  selectedBottle: StainBottleId | null,
  requiredBottle: StainBottleId,
  radiusPct = 15
): { readonly wrongBottle: boolean; readonly hit: StainSpot[] } {
  const r2 = radiusPct * radiusPct;
  const inRange: StainSpot[] = [];
  for (const s of spots) {
    if (s.cleaned) continue;
    const dx = xPct - s.xPct;
    const dy = yPct - s.yPct;
    if (dx * dx + dy * dy <= r2) {
      inRange.push(s);
    }
  }
  if (inRange.length === 0) return { wrongBottle: false, hit: [] };
  if (selectedBottle !== requiredBottle) {
    return { wrongBottle: true, hit: [] };
  }
  for (const s of inRange) {
    s.cleaned = true;
  }
  return { wrongBottle: false, hit: inRange };
}

export function createIronZones(): IronZone[] {
  return IRON_ZONE_LAYOUT.map((z, id) => ({
    id,
    xPct: z.xPct,
    yPct: z.yPct,
    ironed: false,
  }));
}

export function ironZonesAtPoint(
  xPct: number,
  yPct: number,
  zones: readonly IronZone[],
  radiusPct = 15
): IronZone[] {
  const hit: IronZone[] = [];
  const r2 = radiusPct * radiusPct;
  for (const z of zones) {
    if (z.ironed) continue;
    const dx = xPct - z.xPct;
    const dy = yPct - z.yPct;
    if (dx * dx + dy * dy <= r2) {
      z.ironed = true;
      hit.push(z);
    }
  }
  return hit;
}

/** Panduan 1 baris langkah aktif saat Juragan berada di dalam ruang Laundry. */
export function getLaundryStepGuide(laundry: LaundryState): string {
  const held = laundry.held;
  if (held) {
    if (!held.clean) {
      if (held.stainCleaned === false) {
        return `📋 Bersihkan noda pakaian ${held.customerName} di Papan Cek Noda`;
      }
      return `📋 Masukkan pakaian ${held.customerName} ke Mesin Cuci yang kosong`;
    }
    if (held.ironed === false) {
      return `📋 Setrika kemeja ${held.customerName} di Meja Setrika Uap`;
    }
    return `📋 Serahkan pakaian rapi ke ${held.customerName} di meja konter`;
  }
  if (laundry.machines.some((m) => m.status === 'prep_wash')) {
    return '📋 Tuang detergen & nyalakan mesin cuci';
  }
  if (laundry.machines.some((m) => m.status === 'washed')) {
    return '📋 Pindahkan cucian ke mesin pengering atas';
  }
  if (laundry.machines.some((m) => m.status === 'done')) {
    return '📋 Ambil cucian kering dari mesin';
  }
  if (laundry.customers.some((c) => c.status === 'waiting_dropoff')) {
    return '📋 Terima pakaian kotor dari pelanggan di konter';
  }
  if (laundry.machines.some((m) => m.status === 'washing' || m.status === 'drying')) {
    return '📋 Tunggu mesin cuci / pengering selesai...';
  }
  return '📋 Siap melayani pelanggan di ruang Laundry';
}

function shirtSvgMarkup(): string {
  return `
    <svg class="lmini-shirt-svg" viewBox="0 0 260 155" aria-hidden="true">
      <path d="M84,22 L106,12 L130,24 L154,12 L176,22 L226,56 L210,82 L178,64 L178,144 L82,144 L82,64 L50,82 L34,56 Z"
        fill="#f8fafc" stroke="#cbd5e1" stroke-width="3" stroke-linejoin="round"/>
      <path d="M106,12 L130,36 L154,12" fill="none" stroke="#94a3b8" stroke-width="2.5"/>
      <line x1="130" y1="36" x2="130" y2="144" stroke="#e2e8f0" stroke-width="2"/>
      <circle cx="130" cy="54" r="2.6" fill="#94a3b8"/>
      <circle cx="130" cy="76" r="2.6" fill="#94a3b8"/>
      <circle cx="130" cy="98" r="2.6" fill="#94a3b8"/>
      <circle cx="130" cy="120" r="2.6" fill="#94a3b8"/>
      <rect x="144" y="46" width="22" height="24" rx="3" fill="none" stroke="#cbd5e1" stroke-width="2"/>
    </svg>
  `;
}

/** Minigame 1: Papan Pengamatan Noda — pilih 1 dari 4 botol warna lalu sikat noda di kemeja! */
export function launchLaundryStainMinigame(
  host: LaundryMinigameHost,
  customerName: string,
  onDone: (cleanedManually: boolean) => void
): void {
  const stainCase = pickStainCase();
  const spots = createStainSpots();
  const ac = new AbortController();
  let selectedBottle: StainBottleId | null = null;
  let cleanedCount = 0;
  let dragging = false;
  let finished = false;
  let finishTimer: number | null = null;
  let lastWrongAt = 0;

  const bottlesHtml = STAIN_BOTTLES.map(
    (b) => `
      <button type="button" class="lmini-bottle-btn" data-stain-bottle="${b.id}" style="--cap:${b.capColor};--ring:${b.ringColor};">
        <span class="lmini-bottle-cap"></span>
        <span class="lmini-bottle-body"></span>
        <span class="lmini-bottle-name">${escapeHtml(b.name)}</span>
        <span class="lmini-bottle-sub">${escapeHtml(b.sublabel)}</span>
      </button>
    `
  ).join('');

  const spotsHtml = spots
    .map(
      (s) => `
        <div id="lstain-spot-${s.id}" class="lmini-stain-spot"
          style="left:${s.xPct}%;top:${s.yPct}%;width:${s.sizePx}px;height:${s.sizePx}px;background:radial-gradient(circle, ${stainCase.spotColor} 45%, ${stainCase.spotBorder} 100%);"
          aria-hidden="true"></div>
      `
    )
    .join('');

  host.openModal(
    `🧼 Papan Pengamatan Noda — ${escapeHtml(customerName)}`,
    `
      <div class="lmini-bottles-row" id="lmini-bottles">${bottlesHtml}</div>
      <div id="lstain-pad" class="lmini-pad">
        ${shirtSvgMarkup()}
        ${spotsHtml}
        <div id="lstain-brush" class="lmini-tool-cursor" aria-hidden="true">🪥</div>
      </div>
      <div class="lmini-prompt" id="lstain-prompt">
        Pilih botol: <strong>${escapeHtml(stainCase.label)}</strong> lalu sikat nodanya!
      </div>
      <div class="sweep-progress-track">
        <div id="lstain-bar" class="sweep-progress-fill" style="width:0%;"></div>
      </div>
      <div class="btn-row" style="gap:6px;align-items:center;">
        <div id="lstain-status" style="flex:1;font-size:11.5px;font-weight:700;color:#0f766e;">
          Noda bersih: 0 / ${spots.length} (+Rp 2.000 tip manual)
        </div>
        <button type="button" id="btn-lstain-skip" class="btn-secondary" style="font-size:12px;padding:6px 11px;">
          Lewati (Cepat)
        </button>
      </div>
    `
  );

  const pad = document.getElementById('lstain-pad') as HTMLElement | null;
  const brush = document.getElementById('lstain-brush') as HTMLElement | null;
  const bar = document.getElementById('lstain-bar') as HTMLElement | null;
  const promptEl = document.getElementById('lstain-prompt') as HTMLElement | null;
  const statusEl = document.getElementById('lstain-status') as HTMLElement | null;
  const skipBtn = document.getElementById('btn-lstain-skip') as HTMLButtonElement | null;
  const bottlesWrap = document.getElementById('lmini-bottles') as HTMLElement | null;

  const finish = (manual: boolean) => {
    if (finished) return;
    finished = true;
    if (finishTimer !== null) {
      window.clearTimeout(finishTimer);
      finishTimer = null;
    }
    ac.abort();
    host.closeModal();
    onDone(manual);
  };

  bottlesWrap?.addEventListener(
    'click',
    (ev) => {
      const btn = (ev.target as HTMLElement | null)?.closest<HTMLButtonElement>('[data-stain-bottle]');
      if (!btn) return;
      const id = btn.dataset.stainBottle as StainBottleId;
      selectedBottle = id;
      sfx.playClick();
      bottlesWrap.querySelectorAll('.lmini-bottle-btn').forEach((el) => {
        el.classList.toggle('selected', el === btn);
      });
      const def = STAIN_BOTTLES.find((b) => b.id === id);
      if (promptEl && def) {
        promptEl.innerHTML = `Botol aktif: <strong>${escapeHtml(def.name)}</strong> — usap noda <strong>${escapeHtml(stainCase.label)}</strong>!`;
      }
    },
    { signal: ac.signal }
  );

  const handlePointerAt = (clientX: number, clientY: number) => {
    if (finished || !pad || !host.modalOpen) return;
    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

    if (brush) {
      brush.style.left = `${xPct.toFixed(1)}%`;
      brush.style.top = `${yPct.toFixed(1)}%`;
      brush.classList.add('active');
    }

    const res = scrubStainAtPoint(xPct, yPct, spots, selectedBottle, stainCase.bottleId, 16);
    if (res.wrongBottle) {
      const now = performance.now();
      if (now - lastWrongAt > 650) {
        lastWrongAt = now;
        sfx.playAlert();
        if (promptEl) {
          promptEl.innerHTML = selectedBottle
            ? `<span style="color:#dc2626;">Botol kurang cocok untuk <strong>${escapeHtml(stainCase.label)}</strong>! Coba botol lain.</span>`
            : `<span style="color:#d97706;">Pilih dulu botol pembersih di atas untuk <strong>${escapeHtml(stainCase.label)}</strong>!</span>`;
        }
      }
      return;
    }

    if (res.hit.length === 0) return;
    sfx.playSweep();
    for (const s of res.hit) {
      cleanedCount += 1;
      const el = document.getElementById(`lstain-spot-${s.id}`);
      if (el) {
        el.classList.add('cleaned');
        el.textContent = '✨';
      }
    }
    const pct = Math.round((cleanedCount / spots.length) * 100);
    if (bar) bar.style.width = `${pct}%`;
    if (statusEl) {
      statusEl.textContent =
        cleanedCount >= spots.length
          ? 'Kinclong! Noda bersih 100% ✨'
          : `Noda bersih: ${cleanedCount} / ${spots.length} (+Rp 2.000 tip manual)`;
    }
    if (cleanedCount >= spots.length) {
      sfx.playCash();
      finishTimer = window.setTimeout(() => finish(true), 280);
    }
  };

  if (pad) {
    pad.addEventListener(
      'pointerdown',
      (e) => {
        dragging = true;
        pad.setPointerCapture?.(e.pointerId);
        handlePointerAt(e.clientX, e.clientY);
      },
      { signal: ac.signal }
    );
    pad.addEventListener(
      'pointermove',
      (e) => {
        if (!dragging) return;
        handlePointerAt(e.clientX, e.clientY);
      },
      { signal: ac.signal }
    );
    const stopDrag = () => {
      dragging = false;
    };
    pad.addEventListener('pointerup', stopDrag, { signal: ac.signal });
    pad.addEventListener('pointercancel', stopDrag, { signal: ac.signal });
  }

  skipBtn?.addEventListener(
    'click',
    () => {
      sfx.playClick();
      finish(false);
    },
    { signal: ac.signal }
  );
}

/** Minigame 2: Setrika Uap — geser setrika di atas kemeja kusut sampai licin 100%! */
export function launchLaundryIronMinigame(
  host: LaundryMinigameHost,
  customerName: string,
  onDone: (ironedManually: boolean) => void
): void {
  const zones = createIronZones();
  const ac = new AbortController();
  let ironedCount = 0;
  let dragging = false;
  let finished = false;
  let finishTimer: number | null = null;

  const zonesHtml = zones
    .map(
      (z) =>
        `<div id="liron-zone-${z.id}" class="lmini-wrinkle-zone" style="left:${z.xPct}%;top:${z.yPct}%;" aria-hidden="true">〰️</div>`
    )
    .join('');

  host.openModal(
    `💨 Setrika Kemeja — ${escapeHtml(customerName)}`,
    `
      <div class="lmini-iron-bar-wrap">
        <div class="lmini-iron-bar-track">
          <div id="liron-bar" class="lmini-iron-bar-fill" style="width:0%;"></div>
        </div>
        <span id="liron-pct" class="lmini-iron-pct">0%</span>
      </div>
      <div id="liron-pad" class="lmini-pad lmini-iron-pad">
        ${shirtSvgMarkup()}
        ${zonesHtml}
        <div id="liron-cursor" class="lmini-tool-cursor lmini-iron-cursor" aria-hidden="true">
          <span class="lmini-iron-body"></span>
        </div>
      </div>
      <div class="btn-row" style="gap:6px;align-items:center;margin-top:6px;">
        <div id="liron-status" style="flex:1;font-size:11.5px;font-weight:700;color:#b45309;">
          Geser setrika di bagian kusut (0 / ${zones.length}) · +Rp 2.000 tip manual
        </div>
        <button type="button" id="btn-liron-skip" class="btn-secondary" style="font-size:12px;padding:6px 11px;">
          Lewati (Cepat)
        </button>
      </div>
    `
  );

  const pad = document.getElementById('liron-pad') as HTMLElement | null;
  const cursor = document.getElementById('liron-cursor') as HTMLElement | null;
  const bar = document.getElementById('liron-bar') as HTMLElement | null;
  const pctEl = document.getElementById('liron-pct') as HTMLElement | null;
  const statusEl = document.getElementById('liron-status') as HTMLElement | null;
  const skipBtn = document.getElementById('btn-liron-skip') as HTMLButtonElement | null;

  const finish = (manual: boolean) => {
    if (finished) return;
    finished = true;
    if (finishTimer !== null) {
      window.clearTimeout(finishTimer);
      finishTimer = null;
    }
    ac.abort();
    host.closeModal();
    onDone(manual);
  };

  const handlePointerAt = (clientX: number, clientY: number) => {
    if (finished || !pad || !host.modalOpen) return;
    const rect = pad.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;
    const xPct = Math.max(0, Math.min(100, ((clientX - rect.left) / rect.width) * 100));
    const yPct = Math.max(0, Math.min(100, ((clientY - rect.top) / rect.height) * 100));

    if (cursor) {
      cursor.style.left = `${xPct.toFixed(1)}%`;
      cursor.style.top = `${yPct.toFixed(1)}%`;
      cursor.classList.add('active');
    }

    const hit = ironZonesAtPoint(xPct, yPct, zones, 16);
    if (hit.length === 0) return;

    sfx.playSweep();
    for (const z of hit) {
      ironedCount += 1;
      const el = document.getElementById(`liron-zone-${z.id}`);
      if (el) {
        el.classList.add('ironed');
        el.textContent = '✨';
      }
    }
    const pct = Math.round((ironedCount / zones.length) * 100);
    if (bar) bar.style.width = `${pct}%`;
    if (pctEl) pctEl.textContent = `${pct}%`;
    if (statusEl) {
      statusEl.textContent =
        ironedCount >= zones.length
          ? 'Licin & rapi 100%! Siap diserahkan ke pelanggan ✨'
          : `Geser setrika di bagian kusut (${ironedCount} / ${zones.length}) · +Rp 2.000 tip manual`;
    }
    if (ironedCount >= zones.length) {
      sfx.playCash();
      finishTimer = window.setTimeout(() => finish(true), 280);
    }
  };

  if (pad) {
    pad.addEventListener(
      'pointerdown',
      (e) => {
        dragging = true;
        pad.setPointerCapture?.(e.pointerId);
        handlePointerAt(e.clientX, e.clientY);
      },
      { signal: ac.signal }
    );
    pad.addEventListener(
      'pointermove',
      (e) => {
        if (!dragging) return;
        handlePointerAt(e.clientX, e.clientY);
      },
      { signal: ac.signal }
    );
    const stopDrag = () => {
      dragging = false;
    };
    pad.addEventListener('pointerup', stopDrag, { signal: ac.signal });
    pad.addEventListener('pointercancel', stopDrag, { signal: ac.signal });
  }

  skipBtn?.addEventListener(
    'click',
    () => {
      sfx.playClick();
      finish(false);
    },
    { signal: ac.signal }
  );
}
