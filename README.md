# KosKita Simulator: Kelola Kos & Laundry

Game simulasi 3D santai: mulai dari kos warisan yang kumuh, rapikan lingkungan, terima anak kos, buka Warung Pecel & Laundry, sampai jadi Juragan properti di dua blok. Dibuat sebagai PWA (bisa dipasang di iOS & Android) dengan Three.js.

## Fitur

- Diorama kos 3D: 3 kamar Lantai 1 + ekspansi Lantai 2, Blok B, taman, kolam koi, dan warung.
- Anak kos 3D dengan animasi jalan, duduk, memegang paket, dan payung (rig GLB Quaternius).
- HP Juragan: Toko Online, WhatsApp anak kos, Kalender & Tagihan, m-Banking, KUR, Rival Kos Somad.
- Usaha sampingan: Warung Pecel, Laundry Kiloan, Kios Teras (galon & token PLN).
- **Negosiasi gaji staf**: Kang Ujang & Mbak Rini punya gaji yang dibayar tiap 10 hari, moral, dan 4 pilihan tawaran (potong 10%, tetap, naik 10%, naik 25%). Naik gaji → moral naik → kerja lebih rapi (bonus rating harian); potong gaji → hemat kas tapi tawarannya bisa ditolak dan staf mogok kerja sehari.
- Bab cerita, 100 level, misi harian, drama sosial, weekly challenge, cerita pribadi, dan ending.
- Ekonomi: sewa, tagihan tiap 10 hari, perawatan barang, pinjaman bank/rentenir/KUR, rating & reputasi.
- **Nunggak**: penghuni yang tidak bayar sampai **15 hari** dipersilakan keluar (deposit 1 bulan jadi pengaman). Kalau Juragan menagih baik-baik, dia janji bayar **besok** — kalau tidak ditepati, dia langsung keluar hari itu.
- Suara prosedural penuh (Web Audio): BGM pagi/sore/malam/hujan, burung, jangkrik, kentongan, thunder, footstep.
- Mode Tes (sandbox) yang tidak menimpa save asli, Mode Foto, dan preset Grafis Ringan untuk HP.
- **3 preset kesulitan** (Santai / Normal / Ketat) yang dipilih saat awal main atau lewat **Mulai Baru** (tampil terkunci di Pengaturan selama save berjalan). Preset mengubah modal awal, rating awal, pengali tagihan periodik (tiap 10 hari), dan peluang penghuni telat bayar.
- **Kecepatan & skala teks** bisa diatur di Pengaturan → Kos & Kamera: Kecepatan Teks (Instan / Cepat / Normal / Lambat), Ukuran Teks aksesibilitas (Kecil / Normal / Besar) yang mencakup HUD, dialog, modal, & HP Juragan, serta **Animasi UI** (Ikut HP / Kurangi) untuk mematikan transisi & animasi menu tanpa mengubah setelan HP.
- **Siklus kos**: sewa & tagihan rutin (listrik, air, RT, gaji staf) ditagih tiap **10 hari**, sedangkan **bunga pinjaman** tetap bulanan (hari 31, 61, …) supaya label "10%/bln" tetap benar.

## Cerita & karakter (isi)

- **15 bab inti** + **Level 16–40 punya cerita khusus** (papan nama & fasad, antrean booking, kolam koi viral, kerja sama katering, ujian rival banting harga, kerja bakti, musim mahasiswa baru, perbaikan musim hujan, staf tetap, percontohan RT, fasilitas bersama, lomba kelurahan, lahan Kos Melati, kerja sama kampus, panutan kecamatan, dikenal se-kota, katering kampus, musim liburan, fasad baru, gym halaman, banjir, cabang rival, Pak RT pensiun, lomba kota, dan juragan properti sejati). **Level 41–100** punya beat cerita tiap 5 level (tawaran kelola kos gang seberang, syukuran RT 04, staf minta naik upah, musim wisuda, bagi hasil dengan rival, cabang warung, kos jadi lokasi foto, investor masuk, komplain bising, lomba nasional, warisan generasi kedua, sampai legenda 100 level); level di antaranya memakai narasi per jenjang, jadi tidak ada teks yang sama berulang.
- **9 cerita pribadi bernama**: Dimas, Sari, Ucok, Rina & Tono, Mbah Darmi, **Bayu** (mahasiswa baru rantau), **Anggita** (karyawati pindah tugas), **Fajar** (mahasiswa akhir skripsi), dan **Lintang** (kreator konten). Plus cerita umum: skripsi & wisuda, masak bareng, room tour, rendang kampung, galau malam minggu, latihan akustik, kipas mati, kucing hilang, laundry akhir pekan.
- **Cerita staf & alumni**: Mbak Rini kewalahan Laundry sendirian, Kang Ujang minta libur sehari, dan alumni kos mampir membawa teman pencari kos baru.
- **Sistem alumni**: penghuni yang pindah/keluar otomatis tercatat di `story.alumni` (nama, kamar, hari), tampil di HP → **Rival & Pencapaian** (kartu "🎓 Alumni Kos"), dan setiap alumni baru memberi bonus kecil +0,05★ (merekomendasikan kos ke temannya).
- **Event mingguan (6)**: kerja bakti, mati listrik, 17-an, banjir musim hujan, posyandu & donor darah, bazar UMKM.
- **Dilema (11 kartu)**: tarif sewa 10%/20%, tamu malam berbayar, tamu VIP, jam malam Warung, aturan merokok, utang vs renovasi, tukang murah vs teknisi, perang harga, WiFi hemat, dan lainnya.
- **6 ending**: Emas, Seimbang, Bisnis, Sahabat (5 cerita arc & 8 cerita pribadi tuntas), Kalah Rival, Bangkrut.
- **Koleksi Ending** di HP → **Rival & Pencapaian**: semua ending yang pernah tercapai tercatat (`seenEndings` di save), sisanya tampil dengan petunjuk cara mencapainya.
- **Achievement ending (3)**: Penutup Cerita Pertama, Ending Emas Juragan Panutan, dan Ending Sahabat Keluarga Besar Kos.
- **Cutscene ending**: saat ending pertama kali tercapai, layar berubah sinematik (letterbox + judul besar + ringkasan cerita) sebelum kembali ke modal ending — tap untuk mempercepat, dan otomatis redup kalau perangkat memakai "kurangi animasi".

## Kontrol

**PC**
- `WASD` / panah: jalan
- `Q` / `R` atau klik kanan + geser: putar kamera
- Scroll mouse: zoom
- `E` atau klik objek: interaksi
- `Esc`: menu Pause
- `V`: ganti kamera, `P`: buka HP, `Tab`: status kamar

**HP (landscape, kontrol sentuh)**
- Joystick kiri: jalan
- Geser setengah kanan: putar kamera
- Cubit 2 jari: zoom
- Tombol Interaksi: interaksi objek
- Titik HP kanan bawah: buka HP Juragan
- Tidur di kasur Rumah Juragan (seberang jalan) mulai jam 18.00 atau saat Energi 0% — ganti hari & pulihkan Energi 100%

Game meminta orientasi landscape otomatis di browser yang mendukung (Android/PWA; di Safari iOS putar layar HP secara manual) dan memakai preset Grafis Ringan (bisa diubah di Pengaturan → Kos & Kamera).

## Menjalankan

```bash
npm ci
npm run dev      # http://localhost:5173
npm test         # unit test (node:test, tanpa dependency tambahan)
npm run build    # typecheck (tsc --noEmit) + build ke dist/
npm run preview  # cek hasil build
```

Butuh Node 22.18+ (Vite 8, TypeScript 5.9, dan `node --experimental-strip-types` untuk test).

## PWA & update

- `vercel.json` menonaktifkan deploy otomatis dari integrasi Git Vercel. Dengan begitu, push branch fitur dan pembaruan PR tidak membuat deployment preview. Pastikan branch fitur memuat konfigurasi dari `dev` terbaru. CI tetap berjalan untuk PR ke `dev`.
- **Deploy Vercel manual.** Hanya jalankan saat pemilik meminta deploy secara eksplisit. Push dan merge ke `dev` menjalankan CI tanpa publikasi. Untuk menerbitkan, buka [GitHub Actions](https://github.com/andifajriimaf/juragan-kos-simulator/actions/workflows/deploy-pages.yml) → **Run workflow** → pilih branch tujuan → **Run workflow**. Periksa langkah **Deploy dist to Vercel (manual)**.
  - `dev` → https://kos-kita-delta-dev.vercel.app
  - `test` → https://kos-kita-delta-test.vercel.app
  - `main` → https://kos-kita-delta.vercel.app (produksi)
- Badge kanan atas menampilkan branch dan SHA pendek berdasarkan `GITHUB_REF_NAME` atau `VERCEL_GIT_COMMIT_REF`.
- Di HP: buka situs → Bagikan (iOS) / menu (Android) → "Tambahkan ke Layar Utama".
- Service worker menyimpan aset untuk offline. Saat ada versi baru, muncul tombol **"Versi baru tersedia"** — tap untuk memuat ulang.
- Cache di `public/sw.js` dipisah otomatis saat build menjadi `APP_CACHE` (bundle JS/CSS per versi), `MODELS_CACHE` (model 3D `.glb` persisten) dan `STATIC_CACHE` (tekstur & potret) supaya update kode tidak mengunduh ulang aset 3D.

## Simpan & backup

- Progres tersimpan otomatis di `localStorage` (debounce 220 ms, plus saat tab disembunyikan/ditutup).
- **3 slot save manual + Pilih Slot di layar utama**: klik **📂 Pilih Slot** di layar utama untuk melanjutkan dari Autosave atau Slot 1–3, atau kelola (`Muat`, `Simpan`, `Hapus`) di Pengaturan → **Save & Panduan**. Memuat slot otomatis mem-backup save aktif dulu.
- Menu Pause → Pengaturan → tab **Save & Panduan**: ekspor `.json` dan impor kembali (impor juga mem-backup save aktif lebih dulu).
- **Penting untuk iOS:** penyimpanan browser bisa dibersihkan OS. Ekspor save berkala, lalu impor lagi kalau progres hilang.
- `GameState.saveVersion` dipakai untuk memigrasikan save lama (saat ini v4: v3 refund kanopi motor lama, v4 normalisasi nama default pemain). Checkpoint awal bab disimpan terpisah (`juragan_kos_checkpoint_v1`), bukan di dalam save, supaya save tidak dobel ukurannya.

## Test

Dua lapis, tanpa dependency test pihak ketiga:

- **Unit test** — `npm test` menjalankan `node --experimental-strip-types --test tests/*.test.ts`. Ada 238 file di `tests/` untuk logika murni: ekonomi & sewa, tarif & stok deterjen laundry (`laundryService`), harga paket stok bahan usaha + diskon kurir (`supplyService`), jam buka Laundry & Warung Bu Dewi termasuk yang lewat tengah malam (`businessHours`), simulasi balance 365 hari, tagihan/gaji/tunggakan tiap 10 hari & bunga pinjaman bulanan (`dayTick`), keputusan harian sewa & nunggak per penghuni (`rentDay`), preset kesulitan, save & migrasi versi (`saveMigration`/state/code/backup/slot/checkpoint), sesi 40 hari dengan save/load berulang (`sessionSave`), wiring tombol `data-*` (`uiWiring`), waypoint tangga & skybridge penghuni (`tenantWaypoints`), batas area jalan (`walkArea`), aturan objek bisa dipakai (`interactionRules`), teks petunjuk objektif HUD (`objectiveHint`), cek logika inti yang sama dengan `?selftest=1` (`selfChecks`), RNG ber-seed (`rng`), log error lokal, preferensi animasi UI (`motionPref`), gaji & moral staf, kecepatan & skala teks, pencahayaan siang-malam (`lighting`), keluhan, furnitur, aturan penghuni, pemilihan model & warga trotoar (`streetWalkers`), pesanan Warung, konten bantuan/pengaturan, HUD tour, pause menu, modal bangkrut, util HTML/Kos, dan progresi/cerita. Ini yang dijalankan CI di setiap push dan pull request.
- **Self-test di browser** — buka `https://<alamat-game>/?selftest=1` untuk cek cerita, misi, ending, alumni, tier rating, dan angka ekonomi pada build yang sedang jalan. Hasil muncul di toast, modal, dan `console.table`.
- **Reproduksi bug** — tambahkan `?seed=123` (mis. `?seed=123&selftest=1`) untuk mengulang urutan acak yang sama persis; tanpa `seed`, permainan tetap acak seperti biasa.

CI (`.github/workflows/ci.yml`) menjalankan build, tes, dan smoke E2E untuk PR ke `dev` serta push ke `dev`, `test`, dan `main`. Workflow `deploy-pages.yml` juga memeriksa PR ke `main` tanpa deploy.

## Struktur

```
index.html             # shell HUD, overlay, boot loader
public/                # aset 3D, ikon PWA, service worker
src/main.ts            # game loop, interaksi, HUD, orkestrasi
src/game/              # logika murni: save/ (save, migrasi, backup, slot, checkpoint), economy/ (sewa, tagihan harian, gaji staf, laundry, warung, stok), tenant/ (aturan, jadwal, keluhan penghuni), core/ (kesulitan, progresi, petunjuk objektif, aturan objek, furnitur, RNG, errorLog, selfChecks)
src/world/KosWorld.ts  # diorama 3D, NPC, cuaca, properti
src/world/             # modul murni 3D: lighting, occlusion, disposeObject, tenantModels, tenantRoam, tenantWaypoints, streetWalkers, kosUtils, walkArea; characters/ (model karakter NPC/pemain)
src/story/             # bab cerita, misi, cerita pribadi, dilemma, ending
src/data/              # data game (data.ts) & semua angka balancing (economyConfig.ts)
src/ui/                # phone/ (HP Juragan), modals/, dialogue/ (dialog RPG, cinematic), settings/, help/ (konten bantuan, HUD tour), pembuat karakter, tampilan ?selftest=1
docs/AUDIT-KELAS-PROYEK.md # audit kelas: inventarisasi 19 class, god class yang tersisa, dan rencana pemecahan per kelompok fungsi
docs/AUDIT-RENDER-LOOP.md # audit render loop: alokasi per frame (raycast, basis gerak, probe interaksi), tipe `any`, & lifecycle GPU/DOM
src/audio/             # suara prosedural (Web Audio): core, bgm, ambience, effects
tests/                 # unit test node:test (npm test)
CREDITS.md             # sumber & lisensi aset 3D
LICENSE                # lisensi kode (MIT)
```

## Lisensi

Kode: MIT — lihat [LICENSE](LICENSE). Aset 3D punya lisensi masing-masing dari pembuatnya — lihat [CREDITS.md](CREDITS.md).
