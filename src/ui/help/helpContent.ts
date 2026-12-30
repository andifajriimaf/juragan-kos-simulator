export type HelpTab = 'kontrol' | 'alur' | 'etika' | 'ekspansi';

/** Static guide content for the "Buku Panduan Juragan" modal. */
export function renderHelpModalHtml(active: HelpTab): string {
  const tabsHtml = `
      <div class="settings-tabs">
        <button class="settings-tab ${active === 'kontrol' ? 'active' : ''}" data-help-tab="kontrol">Kontrol</button>
        <button class="settings-tab ${active === 'alur' ? 'active' : ''}" data-help-tab="alur">Alur Main</button>
        <button class="settings-tab ${active === 'etika' ? 'active' : ''}" data-help-tab="etika">Anak Kos</button>
        <button class="settings-tab ${active === 'ekspansi' ? 'active' : ''}" data-help-tab="ekspansi">Ekspansi</button>
      </div>
    `;

  let bodyHtml = '';
  if (active === 'kontrol') {
    bodyHtml = `
        <div class="guide-grid">
          <div class="guide-card">
            <div class="guide-ico">🕹️</div>
            <div class="guide-title">Bergerak, Jalan &amp; Lari</div>
            <div class="guide-desc">Gunakan <b>WASD</b> (PC), <b>Joystick sisi kiri</b> (HP), atau <b>tap tanah</b> untuk jalan santai. Ketuk <b>🏃 Lari</b> lalu geser joystick untuk berlari. Lepas joystick untuk berhenti. Ketuk lagi untuk kembali berjalan. Di PC, tahan <b>Shift</b> sambil bergerak.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">🔍</div>
            <div class="guide-title">Kamera &amp; Zoom</div>
            <div class="guide-desc"><b>Cubit 2 jari</b> di layar HP atau <b>scroll mouse</b> di PC untuk Zoom In/Out. Tombol <b>Kamera</b> ganti Diorama / Dekat, dan tombol <b>📷 Foto</b> membekukan waktu + menyembunyikan HUD untuk kamera bebas (Esc untuk keluar).</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">👆</div>
            <div class="guide-title">Interaksi Objek</div>
            <div class="guide-desc">Klik langsung pintu, saklar, sampah, anak kos, atau tekan <b>E</b> / tombol <b>Interaksi</b> saat dekat.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">📱</div>
            <div class="guide-title">HP Juragan &amp; Jeda</div>
            <div class="guide-desc">Ketuk ikon <b>HP</b> (atau <b>P</b>) untuk Toko Online, WA, &amp; m-Banking. Ketuk <b>⚙ / Esc</b> untuk Jeda &amp; Simpan.</div>
          </div>
        </div>
      `;
  } else if (active === 'alur') {
    bodyHtml = `
        <div class="guide-steps">
          <div class="guide-step">
            <span class="guide-num">1</span>
            <div>
              <strong>Rapikan Kosan Awal</strong>
              <p>Sapu tumpukan sampah di halaman/teras dan perbaiki lampu rusak di Kamar 103 agar kosan layak huni.</p>
            </div>
          </div>
          <div class="guide-step">
            <span class="guide-num">2</span>
            <div>
              <strong>Lengkapi Furnitur &amp; Cat Kamar</strong>
              <p>Buka <b>HP → Toko Online</b> untuk beli Kasur, Kipas, Meja, Lemari, AC, hingga Cat Tembok, atau beli furnitur &amp; cat luar di <b>Pasar RT 04</b> supaya nilai sewa naik.</p>
            </div>
          </div>
          <div class="guide-step">
            <span class="guide-num">3</span>
            <div>
              <strong>Wawancara Calon Anak Kos</strong>
              <p>Temui calon penghuni di gerbang depan (08.00–20.00) dan tempatkan ke kamar yang sudah punya kasur.</p>
            </div>
          </div>
          <div class="guide-step">
            <span class="guide-num">4</span>
            <div>
              <strong>Tagih Sewa via WA &amp; Cek m-Banking</strong>
              <p>Saat jatuh tempo atau menunggak, tagih lewat <b>WhatsApp / Tagihan Kos</b> di HP — anak kos akan transfer langsung ke <b>m-Banking</b>!</p>
              <p><b>Nunggak maksimal 15 hari</b> (hitungannya tampil di kartu tagihan, mis. <b>Nunggak 6/15 hr</b>). Lewat dari itu penghuni dipersilakan keluar dan deposit 1 bulan jadi pengaman. Kalau ditagih baik-baik, dia janji bayar <b>besok</b> — kalau tidak ditepati, dia langsung keluar hari itu.</p>
            </div>
          </div>
          <div class="guide-step">
            <span class="guide-num">5</span>
            <div>
              <strong>Kejar Misi Level 1–100</strong>
              <p>Ketuk bar misi di kiri atas untuk melihat checklist centang (✓) tiap level dan klaim bonus modal + reputasi.</p>
            </div>
          </div>
        </div>
      `;
  } else if (active === 'etika') {
    bodyHtml = `
        <div class="guide-grid">
          <div class="guide-card">
            <div class="guide-ico">🚪</div>
            <div class="guide-title">Izin &amp; Privasi Kamar</div>
            <div class="guide-desc">Ketuk pintu dulu sebelum masuk kamar berpenghuni. Membuka <b>WC</b> atau menekan <b>saklar lampu</b> juga wajib izin penghuni.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">🌙</div>
            <div class="guide-title">Jam Istirahat &amp; Tidur</div>
            <div class="guide-desc">Jika penghuni mau tidur atau minta privasi, ia akan memberi tahu <b>Bu/Pak Kos</b> agar kamu keluar kamar dulu.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">💬</div>
            <div class="guide-title">Cerita Pribadi &amp; Nongkrong</div>
            <div class="guide-desc">Ajak ngobrol anak kos saat nongkrong atau dengarkan curhat mereka untuk bonus Rating &amp; hubungan makin akrab.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">🔧</div>
            <div class="guide-title">Jaga Fasilitas &amp; Energi</div>
            <div class="guide-desc">Restart router WiFi bila merah, tangani keluhan cepat, &amp; pulihkan <b>Energi ⚡</b> dengan ngopi (☕) atau duduk di taman. Saat malam atau stamina habis, pulang ke <b>Rumah Juragan</b> di seberang jalan &amp; tidur di kasur.</div>
          </div>
        </div>
      `;
  } else {
    bodyHtml = `
        <div class="guide-grid">
          <div class="guide-card">
            <div class="guide-ico">🏗️</div>
            <div class="guide-title">Lantai 2 &amp; Blok B</div>
            <div class="guide-desc">Kumpulkan modal untuk bangun <b>Lantai 2</b>, beli <b>Lahan Blok B</b>, hingga <b>Lantai 2 Blok B</b> (jembatan penghubung).</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">🍜</div>
            <div class="guide-title">Laundry Kiloan Blok B</div>
            <div class="guide-desc">Buka usaha <b>Laundry Kiloan</b> di Blok B setelah Kang Ujang direkrut untuk pemasukan harian tambahan dari warga sekitar.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">👷</div>
            <div class="guide-title">Rekrut Staf Kos &amp; Laundry</div>
            <div class="guide-desc"><b>Kang Ujang</b> membantu jaga kebersihan &amp; keamanan kos; <b>Mbak Rini</b> membantu pukul 08.00–18.00. Ketuk papan di samping pintu untuk membuka atau menutup laundry.</div>
          </div>
          <div class="guide-card">
            <div class="guide-ico">🐾</div>
            <div class="guide-title">Peliharaan Kos &amp; Ojol</div>
            <div class="guide-desc">Pilih adopsi <b>Kucing</b> atau <b>Anjing Pug</b> (bebas kasih nama!) untuk elus naikkan mood &amp; bantu antar pesanan <b>Kurir Ojol</b>!</div>
          </div>
        </div>
      `;
  }

  const footerHtml = `
      <div class="guide-footer">
        <button id="btn-help-back-settings" class="btn-secondary">← Kembali ke Pengaturan</button>
        <button id="btn-help-replay-tour" class="btn-secondary">↺ Ulangi Tur Panduan HUD (5 Langkah)</button>
      </div>
    `;

  return `${tabsHtml}${bodyHtml}${footerHtml}`;
}
