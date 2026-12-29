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
    title: 'Yuk, keliling kos!',
    desc: 'Geser sisi kiri untuk jalan, sisi kanan untuk putar kamera, cubit 2 jari untuk zoom. Ketuk 🏃 Lari lalu geser joystick untuk berlari. Lepas joystick untuk berhenti.',
    cardPlacement: 'top',
  },
  {
    selector: '#hud-objective',
    title: 'Mulai dari misi kecil',
    desc: 'Ketuk misi untuk melihat tugasmu. Dekati sampah, lalu ketuk Bersihkan Sampah. Saat misi berubah hijau, buka lagi untuk mengambil hadiah.',
  },
  {
    selector: '#hud-reputation-card',
    title: 'Jaga energi Juragan',
    desc: 'Ketuk profil untuk melihat level dan energi. Kalau lelah, ketuk ☕ untuk membeli kopi. Saat malam atau energi habis, tidur di kasur Rumah Juragan.',
  },
  {
    selector: '#hud-clock-card',
    title: 'Atur waktumu',
    desc: 'Ketuk jam untuk membuka Kalender Kos. Ketuk 1× untuk mempercepat waktu ke 2×, lalu 3×. Ketuk lagi untuk kembali ke 1×.',
  },
  {
    selector: '#hud-topbar .hud-right',
    title: 'Cek saldo dan kamar',
    desc: 'Ketuk saldo atau bintang untuk melihat reputasi. Ketuk angka kamar terisi di samping 🏠 untuk membuka Kamar Kos. Ketuk ⏸ untuk jeda.',
  },
  {
    selector: '#btn-phone',
    title: 'Kabar dari anak kos',
    desc: 'Buka HP Juragan untuk membaca WA, mengecek tagihan, atau belanja furnitur. Kalau ada pemberitahuan yang terlewat, ketuk Riwayat di dekat HP.',
    cardPlacement: 'top',
  },
  {
    selector: '#hud-dock',
    title: 'Tas, kamera, dan dekorasi',
    desc: 'Buka Tas untuk melihat hasil panen dan ikan. Ketuk Kamera untuk mengganti sudut pandang atau berfoto. Di Rumah Juragan, gunakan Dekor dan Furnitur untuk menata kamar.',
    cardPlacement: 'top',
  },
];

const HUD_TOUR_HIGHLIGHT_CLASS = 'hud-tour-highlight';
const HUD_TOUR_HIGHLIGHT_HOST_CLASS = 'hud-tour-highlight-host';

/** Wadah ber-stacking context yang harus naik di atas backdrop tur saat ikut disorot. */
const HIGHLIGHT_STACK_HOST_SELECTOR = '#hud-left-stack, #touch-controls, #hud-topbar';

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
  const progress = Array.from({ length: total }, (_, i) =>
    `<span class="${i <= index ? 'filled' : ''}"></span>`
  ).join('');
  return `
        <div class="hud-tour-card" role="dialog" aria-labelledby="hud-tour-heading" aria-describedby="hud-tour-copy">
          <div class="hud-tour-step">
            Panduan Awal (${index + 1}/${total})
            <div class="hud-tour-progress" aria-hidden="true">${progress}</div>
          </div>
          <div class="hud-tour-title" id="hud-tour-heading">${step.title}</div>
          <p class="hud-tour-desc" id="hud-tour-copy">${step.desc}</p>
          <div class="hud-tour-actions">
            <button type="button" class="btn-secondary" id="hud-tour-skip">Lewati Semua</button>
            <button type="button" class="btn-primary" id="hud-tour-next">${isLast ? 'Siap Main!' : 'Lanjut →'}</button>
          </div>
        </div>
      `;
}
