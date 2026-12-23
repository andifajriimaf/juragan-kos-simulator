# QA Bagian E — Performa & Final QA (E-37..E-40)

Panduan menjalankan & kriteria lulus untuk empat item QA terakhir. Semua modul analisis
bersifat murni (tanpa DOM/Three.js) sehingga bisa diuji di CI lewat `npm test`.

| Item | Alat / modul | Otomatis? |
|---|---|---|
| E-37 Memory leak 30–60 menit | `scripts/phase2-benchmark.mjs --soak-minutes=30..60` + `src/game/core/soakAudit.ts` | Sebagian (soak panjang dijalankan manual) |
| E-38 Benchmark FPS Android fisik | Benchmark yang sama + `src/game/core/fpsStability.ts` | Sebagian (perangkat fisik dijalankan manual) |
| E-39 Simulasi 3–5 tahun seluruh fitur | `src/game/economy/longRunAudit.ts` (`tests/qaPerformanceE.test.ts`) | Ya (unit test CI) |
| E-40 Regression Phase 1–5 | `tests/regressionPhase1to5.test.ts` + seluruh `npm test` | Ya (unit test CI) |

## E-37 — Uji kebocoran memori 30–60 menit

1. Jalankan soak di Chrome (desktop atau Android yang terhubung CDP):

   ```bash
   npm run test:e2e -- --benchmark --soak-minutes=30
   # atau 60 menit untuk rilis:
   npm run test:e2e -- --benchmark --soak-minutes=60
   ```

2. Skrip mengumpulkan sampel tiap siklus (heap setelah GC, `geometries`, `textures`, FPS),
   lalu menganalisisnya dengan `analyzeSoakSamples()` dan mencetak baris `🧠 Soak …`.
3. Kriteria lulus (otomatis diuji oleh skrip):
   - Tidak ada masalah `leaked` (skrip gagal bila ada).
   - Kemiringan heap ≤ 0.35 MB/menit **dan** pertumbuhan total ≤ 8 MB selama 30–60 menit.
   - Rata-rata paruh akhir geometri GPU tidak bertambah > 6 dan tekstur GPU tidak bertambah > 6.
4. Jika gagal, skrip mencetak temuan spesifik (heap/geometri/tekstur) — periksa jalur
   `dispose()`, listener, dan timer yang tidak dilepas, lalu ulangi soak.

Pengukuran dimulai setelah tiga putaran pemanasan. Konteks GPU yang dipulihkan diuji terpisah.
Untuk membedakan perubahan jadwal NPC dari alokasi zona, ulangi dengan `--fixed-clock`.
Tambahkan `--diagnostic` di desktop tanpa GPU untuk menguji memori saja. FPS tetap dicetak
dan tidak disertifikasi. Android selalu memakai pemeriksaan FPS penuh.

## E-38 — Benchmark FPS & stabilitas di Android fisik

1. Hubungkan HP uji fisik dengan USB debugging, pastikan `adb devices` menandainya sebagai device, buka Chrome dan putar ke landscape. Gunakan `ANDROID_SERIAL` bila lebih dari satu perangkat terhubung. Skrip membuka tab baru dan melepas port adb setelah pengujian.

   ```bash
   npm run test:e2e -- --benchmark --android
   ```

2. Selain FPS per siklus, benchmark merekam delta antar-frame (`__fpsProbe`) dan mencetak
   baris `🎮 … FPS rata-rata · 1% low · p95 · jank · target · vonis`.
3. Perlu setidaknya 100 delta frame dan vonis `halus` (rata-rata mendekati target, 1% low ≥ 70% target, jank ≤ 5%).
   Vonis `cukup` = turunkan preset grafis/batas FPS; `berat` = pakai preset Hemat & batas 30 FPS.
4. Di perangkat, pengukuran yang sama bisa dilihat langsung dari overlay performa build `dev`
   (FPS, draw call, geometri/tekstur, heap) sambil bermain beberapa menit.

## E-39 — Simulasi 3–5 tahun seluruh fitur aktif

- Dijalankan otomatis di unit test: `runLongRunAudit(1825)` pada 3 skenario
  (Sultan santai + 2 staf + semua usaha, Normal agresif, Normal hemat) dengan kontrak
  campuran, semua usaha sampingan (Laundry premium + staf, kebun 4 bedeng, pancing, warung),
  auto-debit, & jadwal level.
- Kriteria lulus: deterministik antar dua run, semua angka terhingga, buku kas cocok
  (`saldo = modal awal + pemasukan − pengeluaran`) di setiap snapshot tahunan
  (365/730/1095/1460/1825), dan skenario Sultan mencapai 12 kamar (3 ekspansi), Fasad Mewah,
  AC aktif, pemasukan sampingan > 0, tanpa bangkrut.
- `simulateEconomy` menerima opsi `reportDays` agar snapshot tahunan bisa diatur tanpa
  mengubah perilaku laporan bawaan `LONG_REPORT_DAYS`.

Jalankan juga `npm run test:e2e -- --gameplay --days=1825` dengan profil Chrome sementara.
Tes mengeklik enam aksi cepat, menyelesaikan gestur minigame lewat callback, lalu memeriksa
kondisi kosong. Tes hari menggunakan alur produksi, modal dan penyimpanan otomatis diganti
untuk menghindari interaksi manual. Saldo awal Rp100 juta, perbaikan dan penagihan setiap
hari, kamar kosong diisi penyewa demo. Setiap tahun save diserialisasi dan dimigrasikan.
Hasil ini menguji integritas state, bukan tingkat kesulitan atau waktu bermain nyata.

## E-40 — Regression test keseluruhan Phase 1–5

Jalankan seluruh suite:

```bash
npm test
npm run build
npm run test:e2e   # smoke E2E (memuat tes HP landscape 3 ukuran × 2 skala teks + simpan/muat)
```

`tests/regressionPhase1to5.test.ts` menggabungkan gerbang regresi:

1. **Phase 1 (save)**: state "seluruh fitur aktif" (12 kamar penuh, semua upgrade, Laundry)
   disimpan → `migrateSave` → slot manual → baca ulang, semua progres bertahan.
2. **Phase 2 (kesiapan & performa)**: `runSelfChecks()` lolos 100% + audit soak/FPS berjalan.
3. **Phase 3 (HP Juragan)**: seluruh layar HP (Beranda, Kamar, Toko, Renovasi, Staf, Tema,
   Tagihan, m-Banking, Tugas, Laporan, Kalender, Keuangan, Peta, Cuaca, Usaha, Panduan,
   Notifikasi, Rival, WA, semua kartu baru) merender state penuh tanpa error/NaN.
4. **Phase 4 (ekonomi & kontrak)**: simulasi jangka panjang 3 tahun aman & deterministik.
5. **Phase 5 (Bagian A–D)**: seluruh audit ekonomi, progresi, penghuni, & UI/UX berjalan
   pada state penuh dan tidak menghasilkan angka `NaN`/tak terhingga.


## Playtest manusia sebelum rilis

- Pemain baru memakai slot kosong tanpa arahan penguji selama 30 menit. Catat menit perbaikan lampu, pembelian furnitur, penerimaan penyewa, pembukaan WA, tugas harian, tagihan pertama dan penyelesaian Bab 1. Tandai target yang belum tersedia terpisah dari target yang membingungkan.
- Catat setiap kebuntuan lebih dari dua menit dan bantuan yang diminta. Ulangi pada layar kecil. Target awal ialah pemain dapat menyewakan satu kamar dan menjelaskan langkah berikutnya tanpa bantuan.
- Dengan 12 kamar, laundry, kebun dan kolam, jalani tiga hari. Periksa variasi saran Tugas, tujuan setiap tombol, respons penghuni setelah pilihan dialog dan pemulihan setelah muat ulang. Catat bila saran menunjuk fitur terkunci atau tak dapat dilakukan.
- Simpan versi build, model perangkat, hasil per langkah dan kendala. Jangan menyamakan hasil unit test dengan observasi pemain.

## Gerbang Phase 6 (F6-17–21)

- `npm run test:e2e`: wajib pada PR ke dev (gameplay HP landscape 844×390, termasuk 3 ukuran UI landscape × 2 skala teks). Desktop opsional lewat `npm run test:e2e:desktop` atau workflow_dispatch dengan `include_desktop`. Portrait bukan target gameplay. Tes browser adalah emulasi, bukan pengganti verifikasi perangkat iOS/Android fisik.
- Reload save harus masuk dokumen baru, boot layar judul, mengenali tombol Lanjutkan Main dan memverifikasi isi save + gameplay. CI gagal bila salah satu kondisi tidak terpenuhi; boot ulang diberi waktu terpisah hingga 90 detik dan log diagnosis state tersedia.
- `npm run test:bench:android`: membutuhkan perangkat Android fisik dan adb; hasil simulasi desktop tidak dapat menggantikannya.
- `npm run test:soak30` / `npm run test:soak60`: jalankan pada mesin/browser yang mendukung WebGL; catat hasil FPS dan memori sebagaimana E-37/E-38.
- Tes unit mencakup batas traffic, reduced motion, audio, rotasi dialog penghuni, reaksi fasilitas/kerusakan, cuaca, dan migrasi memori penghuni. Jangan menyatakan benchmark Android atau soak lulus tanpa hasil run aktual.
