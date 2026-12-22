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

## E-38 — Benchmark FPS & stabilitas di Android fisik

1. Hubungkan perangkat Android dengan USB debugging, buka Chrome, lalu jalankan benchmark
   yang sama (CDP memakai Chrome yang diluncurkan skrip; atur `CHROME_PATH` bila perlu):

   ```bash
   npm run test:e2e -- --benchmark
   ```

2. Selain FPS per siklus, benchmark merekam delta antar-frame (`__fpsProbe`) dan mencetak
   baris `🎮 … FPS rata-rata · 1% low · p95 · jank · target · vonis`.
3. Kriteria lulus: vonis `halus` (rata-rata mendekati target, 1% low ≥ 70% target, jank ≤ 5%).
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

## E-40 — Regression test keseluruhan Phase 1–5

Jalankan seluruh suite:

```bash
npm test
npm run build
npm run test:e2e   # smoke E2E (memuat tes HP 8 ukuran + simpan/muat)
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
