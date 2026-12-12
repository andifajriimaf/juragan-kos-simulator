export interface HudTourStep {
  selector: string;
  title: string;
  desc: string;
}

export const HUD_TOUR_STEPS: HudTourStep[] = [
  {
    selector: '#touch-sprint-btn',
    title: '1. Joystick Jalan, Putar Kamera & Cara Lari',
    desc: 'Geser sisi kiri layar untuk memunculkan Joystick (jalan santai), geser sisi kanan layar untuk putar kamera, dan cubit 2 jari untuk zoom. Mau lari? Ketuk tombol 🏃 Lari di kiri bawah (gaya PUBG) atau tahan Shift di PC!',
  },
  {
    selector: '#hud-objective',
    title: '2. Kotak Misi & Klaim Hadiah',
    desc: 'Kotak ini selalu memandu tugasmu sekarang. Kalau misi Bab selesai, kotak akan menyala hijau — ketuk langsung kotak ini untuk melihat 8 Bab Cerita & klaim hadiah uang!',
  },
  {
    selector: '#hud-topbar',
    title: '3. Jam, Reputasi Kos, Saldo & Energi',
    desc: 'Di atas ada jam harian, Level & Rating bintang kos, saldo uang, serta bar ⚡ Energi. Kalau energi menipis, ketuk ☕ untuk ngopi atau duduk santai gratis di kursi taman!',
  },
  {
    selector: '#btn-phone',
    title: '4. HP Juragan (Pusat Kendali & Status Kamar)',
    desc: 'Ketuk gambar HP di kanan bawah untuk cek Status Kamar Kos, belanja furnitur & renovasi, baca WA anak kos, Kalender Event, Tagihan Sewa, m-Banking, & Rival Prestasi!',
  },
  {
    selector: '#hud-dock',
    title: '5. Kamera & Tidur',
    desc: 'Ketuk Kamera untuk ganti sudut pandang (Diorama / Dekat), dekati objek atau NPC untuk interaksi, dan masuk ke Rumah Juragan di seberang jalan saat malam untuk tidur, ganti hari & pulihkan Energi 100% (chip 🌙 di dok cuma pengingat)!',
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
