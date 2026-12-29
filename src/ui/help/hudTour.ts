export interface HudTourStep {
  selector: string;
  title: string;
  desc: string;
  /** Sisi kartu panduan; 'top' agar kartu tidak menutupi tombol HUD di bagian bawah. */
  cardPlacement?: 'top' | 'bottom';
}

export const HUD_TOUR_STEPS: HudTourStep[] = [
  {
    selector: '#touch-sprint-btn',
    title: '1. Jalan, Kamera & Tombol Lari',
    desc: 'Geser sisi kiri untuk jalan, sisi kanan untuk putar kamera, cubit 2 jari untuk zoom. Ketuk 🏃 Lari lalu geser joystick untuk berlari. Lepas joystick untuk berhenti.',
    cardPlacement: 'top',
  },
  {
    selector: '#hud-objective',
    title: '2. Misi & Hadiah',
    desc: 'Ikuti target di kotak ini; saat menyala hijau, ketuk langsung untuk klaim hadiah & naik level.',
  },
  {
    selector: '#hud-topbar',
    title: '3. Status & Energi',
    desc: 'Pantau jam, rating, saldo, dan ⚡ Energi. Ketuk ☕ atau duduk di kursi taman saat energi menipis; kalau stamina habis, pulang ke Rumah Juragan untuk tidur.',
  },
  {
    selector: '#btn-phone',
    title: '4. HP Juragan',
    desc: 'Pusat kelola kos: WA anak kos, Kamar Kos, Toko furnitur, Renovasi, Tagihan, hingga m-Banking.',
    cardPlacement: 'top',
  },
  {
    selector: '#hud-dock',
    title: '5. Kamera, Tas & Tidur di Rumah',
    desc: 'Ketuk 🎥 Kamera untuk ganti sudut pandang & mode foto, atau 🎒 Tas untuk hasil panen. Saat sore/malam (mulai 18.00) atau stamina habis, pulang ke Rumah Juragan di seberang jalan lalu tidur di kasur untuk ganti hari & pulihkan Energi 100%.',
    cardPlacement: 'top',
  },
];

const HUD_TOUR_HIGHLIGHT_CLASS = 'hud-tour-highlight';
const HUD_TOUR_HIGHLIGHT_HOST_CLASS = 'hud-tour-highlight-host';

/** Wadah ber-stacking context yang harus naik di atas backdrop tur saat ikut disorot. */
const HIGHLIGHT_STACK_HOST_SELECTOR = '#hud-left-stack, #touch-controls';

/** Pasang/lepas sorotan panduan pada elemen HUD beserta wadah stacking context-nya. */
export function setHudTourHighlight(target: HTMLElement | null, on: boolean): void {
  if (!target) return;
  target.classList.toggle(HUD_TOUR_HIGHLIGHT_CLASS, on);
  const hostEl = target.closest<HTMLElement>(HIGHLIGHT_STACK_HOST_SELECTOR);
  hostEl?.classList.toggle(HUD_TOUR_HIGHLIGHT_HOST_CLASS, on);
}

/** Card shown on top of the highlighted HUD element during the onboarding tour. */
export function renderHudTourCard(step: HudTourStep, index: number, total: number): string {
  const isLast = index === total - 1;
  return `
        <div class="hud-tour-card">
          <div class="hud-tour-step">Panduan Awal (${index + 1}/${total})</div>
          <div class="hud-tour-title">${step.title}</div>
          <p class="hud-tour-desc">${step.desc}</p>
          <div class="hud-tour-actions">
            <button type="button" class="btn-secondary" id="hud-tour-skip">Lewati Semua</button>
            <button type="button" class="btn-primary" id="hud-tour-next">${isLast ? 'Siap Main!' : 'Lanjut →'}</button>
          </div>
        </div>
      `;
}
