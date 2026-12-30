const tabs = {
  kontrol: 'Kontrol',
  alur: 'Alur Main',
  etika: 'Anak Kos',
  ekspansi: 'Ekspansi',
};

export type HelpTab = keyof typeof tabs;
type GuideCard = readonly [icon: string, title: string, summary: string];

const guides: Record<HelpTab, GuideCard[]> = {
  kontrol: [
    ['👣', 'Jalan &amp; lari', 'Geser joystick atau ketuk tanah. Ketuk <b>Lari</b> untuk berlari dengan joystick. Di PC, pakai WASD dan Shift.'],
    ['📷', 'Kamera', 'Cubit layar untuk zoom. Ketuk <b>Kamera</b> untuk ganti sudut. Mode Foto ada di <b>Pengaturan → Kos &amp; Kamera</b>.'],
    ['👋', 'Sapa &amp; bereskan', 'Dekati penghuni, pintu, atau sampah. Ketuk langsung atau gunakan <b>Interaksi</b>.'],
    ['📱', 'HP &amp; jeda', 'Buka <b>HP → Kamar Kos</b> untuk cek kamar. Ketuk <b>⏸</b> untuk menyimpan atau mengatur permainan.'],
  ],
  alur: [
    ['🧹', 'Siapkan kamar', 'Bersihkan halaman dan perbaiki lampu. Pastikan kamar kosong punya <b>kasur</b> sebelum disewakan.'],
    ['🔑', 'Sambut penghuni', 'Temui calon penghuni di gerbang. Ajak ngobrol, lalu pilih kamar yang siap dihuni.'],
    ['🌱', 'Kejar Misi Level', 'Ketuk misi di layar untuk cek target. Buka <b>HP → Tugas &amp; Album</b> untuk melihat tugas lainnya.'],
    ['🌙', 'Saat malam tiba', 'Pulang ke <b>Rumah Juragan</b> di seberang jalan. Tidur di kasur untuk memulihkan energi dan berganti hari.'],
  ],
  etika: [
    ['🚪', 'Izin &amp; Privasi Kamar', 'Ketuk pintu dan tunggu izin sebelum masuk. Kalau penghuni ingin istirahat, beri mereka ruang.'],
    ['💬', 'Kenali anak kos', 'Sapa penghuni saat santai. Dengarkan curhat mereka supaya makin akrab.'],
    ['🛠️', 'Tanggapi keluhan', 'Cek pesan di <b>WhatsApp</b>. Kalau WiFi bermasalah, nyalakan ulang router yang menyala merah.'],
    ['🧾', 'Ingatkan soal sewa', 'Buka <b>HP → Tagihan</b> saat sewa jatuh tempo. Tagih baik-baik, lalu cek pembayaran di <b>m-Banking</b>.'],
  ],
  ekspansi: [
    ['🏘️', 'Lantai 2 &amp; Blok B', 'Buka <b>HP → Renovasi</b> untuk cek syarat perluasan. Sisihkan uang sewa untuk menambah kamar.'],
    ['🧺', 'Staf &amp; usaha', 'Rekrut bantuan lewat <b>Staf Kos</b>. Cek <b>Usaha Saya</b> untuk memantau usaha sampingan. Ketuk papan di samping pintu untuk membuka atau menutup laundry.'],
    ['🎣', 'Kebun &amp; danau', 'Beli bibit di <b>Pasar</b>, lalu tanam dan siram di kebun. Bawa pancing ke dermaga untuk mencari ikan.'],
    ['🪴', 'Rumah Juragan', 'Mampir ke pasar untuk memilih furnitur rumah. Perluas rumah saat tabungan sudah cukup.'],
  ],
};

export function renderHelpModalHtml(active: HelpTab): string {
  const current = Object.hasOwn(guides, active) ? active : 'ekspansi';
  const buttons = Object.entries(tabs).map(([id, label]) =>
    `<button type="button" class="settings-tab${current === id ? ' active' : ''}" data-help-tab="${id}" aria-pressed="${current === id}">${label}</button>`
  ).join('');
  const cards = guides[current].map(([icon, title, summary]) => `
    <section class="guide-card">
      <h3><span aria-hidden="true">${icon}</span>${title}</h3>
      <div>${summary}</div>
    </section>`).join('');

  return `<div class="settings-shell guide-book">
    <div class="settings-tabs">${buttons}</div>
    <div class="guide-grid">${cards}</div>
    <div class="guide-footer">
      <button id="btn-help-back-settings" class="btn-secondary">Pengaturan</button>
      <button id="btn-help-replay-tour" class="btn-primary">↺ Ulangi tur HUD</button>
    </div>
  </div>`;
}
