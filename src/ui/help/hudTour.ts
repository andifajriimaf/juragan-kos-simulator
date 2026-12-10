export interface HudTourStep {
  selector: string;
  title: string;
  desc: string;
}

export const HUD_TOUR_STEPS: HudTourStep[] = [
  {
    selector: '#hud-objective',
    title: '1. Kotak Misi & Klaim Hadiah',
    desc: 'Kotak ini selalu memandu tugasmu sekarang. Kalau misi Bab selesai, kotak akan menyala hijau — ketuk langsung kotak ini untuk melihat 8 Bab Cerita & klaim hadiah uang!',
  },
  {
    selector: '#hud-topbar',
    title: '2. Jam, Reputasi Kos, Saldo & Energi',
    desc: 'Di atas ada jam harian, Level & Rating bintang kos, saldo uang, serta bar ⚡ Energi. Kalau energi menipis, ketuk ☕ untuk ngopi atau duduk santai gratis di kursi taman!',
  },
  {
    selector: '#btn-phone',
    title: '3. HP Juragan (Pusat Kendali)',
    desc: 'Ketuk gambar HP di kanan bawah untuk belanja furnitur & renovasi, baca WA anak kos, cek Kalender Event, Tagihan Sewa, m-Banking, & Rival Prestasi!',
  },
  {
    selector: '#hud-dock',
    title: '4. Kamera, Zoom 2 Jari & Tidur',
    desc: 'Gunakan cubit 2 jari di layar (atau scroll mouse di PC) untuk Zoom In / Zoom Out kamera. Dekati objek atau NPC untuk interaksi, dan ketuk Tidur saat malam untuk ganti hari & pulihkan Energi 100%!',
  },
];

/** Card shown on top of the highlighted HUD element during the onboarding tour. */
export function renderHudTourCard(step: HudTourStep, index: number, total: number): string {
  const isLast = index === total - 1;
  return `
        <div class="hud-tour-card">
          <div class="hud-tour-step">Panduan Awal (${index + 1}/${total})</div>
          <div class="hud-tour-title">${step.title}</div>
          <p class="hud-tour-desc">${step.desc}</p>
          <div class="hud-tour-actions">
            <button type="button" class="btn-secondary" id="hud-tour-skip">Lewati</button>
            <button type="button" class="btn-primary" id="hud-tour-next">${isLast ? 'Siap Main!' : 'Lanjut →'}</button>
          </div>
        </div>
      `;
}
