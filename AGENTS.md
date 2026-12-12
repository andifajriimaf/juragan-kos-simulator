# AGENTS.md — Panduan Bersama (Devin, OhMyGame, FreeMilk)

File ini adalah panduan kerja bersama untuk semua AI coding agent yang mengerjakan repo **Kos & Laundry Tycoon (`juragan-kos-simulator`)** agar desain, performa, dan kualitas kode tetap konsisten dan tidak saling tabrakan.

---

## ⛔ STATUS: DIBEKUKAN (FROZEN) — per 12 Desember 2026

**Repo ini sedang di-keep/dibekukan atas permintaan pemilik.** Pemilik sedang mengerjakan/mengupdate hal lain dan tidak ingin repo ini tersentuh dulu, agar tidak ada perubahan yang tidak disengaja (pengalaman: revert massal & senggolan antar-agen).

Aturan selama beku:
- **JANGAN edit kode, jangan commit, jangan push** ke repo ini — kecuali pemilik secara eksplisit meminta perubahan tertentu di percakapan saat itu juga.
- Jangan jalankan perintah destruktif apa pun (revert massal, cherry-pick, reset) tanpa diminta eksplisit.
- Keadaan aman terakhir ditandai git tag **`kept-2026-12-12`** (dan commit terakhir di `main` saat pembekuan). Kode yang di luar itu dianggap bukan milik repo ini.
- Pembekuan dicabut hanya oleh pemilik ("lanjutkan lagi"/"unfreeze").

---

## 1. Visi Produk & Arah Visual
- **Konsep:** Simulator manajemen kos & usaha sampingan 3D bergaya santai (*cozy*) ala *Warung Life Simulator*, nyaman dimainkan di HP (landscape & portrait) maupun desktop.
- **Progresi bertahap:** Mulai dari kos sederhana/kecil yang belum rapi, lalu dibersihkan, diperbaiki, dicat, diisi furnitur, dan dikembangkan bertahap (Lantai 2, Blok B, Lantai 2 Blok B, Laundry, Warung Pecel Bu Dewi, dll.). Jangan membuat tampilan awal langsung mewah/futuristik.
- **Target kualitas:** Game sedang dipoles sampai benar-benar matang sebelum dibungkus menjadi APK. Cloud save ditunda sampai tahap APK; saat ini memakai autosave + 3 slot manual di `localStorage` + ekspor/impor JSON.
- **Bahasa UI:** Bahasa Indonesia natural, hangat, dan ringkas. Karakter ketua RT resmi bernama **Pak RT Hendra** (bukan Pak RW / Slamet).

---

## 2. Tech Stack & Perintah Wajib
- **Stack:** Vite 8 + Vanilla TypeScript (`strict`, ES2023+) + Three.js (`^0.187.0`). **Tidak memakai React** — jangan menambahkan framework UI atau library eksternal baru tanpa persetujuan user.
- **Node:** `>= 22.18.0`
- **Perintah verifikasi (wajib lolos sebelum push):**
  ```bash
  npm run build   # tsc --noEmit && vite build
  npm test        # node --experimental-strip-types --test tests/*.test.ts
  ```
- **Deploy:** Push ke `main` otomatis men-deploy ke GitHub Pages (`https://andifajriimaf.github.io/juragan-kos-simulator/`).

---

## 3. Peta Arsitektur Kode
- `index.html` & `src/style.css` — Layout HUD, modal, HP Juragan, kontrol sentuh, dan responsive mobile landscape/portrait.
- `src/main.ts` — Orkestrasi game loop, state, HUD, interaksi, dan modal.
- `src/world/KosWorld.ts` — Scene 3D, bangunan Blok A/B Lt.1–2, NPC, penghuni, lalu lintas, cuaca, pencahayaan.
- `src/world/` — Modul pure/helper dunia (`walkArea.ts`, `tenantRoam.ts`, `actorCollision.ts`, `tenantWaypoints.ts`, `clouds.ts`, dll.).
- `src/controls/` — `PlayerControls.ts`, `touchInput.ts`, `desktopInput.ts`, `camera.ts`, `collision.ts`, `floorGuards.ts`.
- `src/game/` — Logika inti tanpa DOM/Three.js (ekonomi, tagihan, keluhan, jadwal penghuni, save/migrasi, slot save).
- `src/ui/` — HP Juragan (`phone/`), modal, dialog RPG, panduan/tour awal (`help/`), pengaturan (`settings/`), creator karakter.
- `src/audio/` — Web Audio procedural SFX, BGM, ambience, dan ducking.
- `tests/` — Unit test berbasis `node:test` (termasuk cek kelengkapan DOM ID `tests/domIds.test.ts` & selector `tests/uiDataSelectors.test.ts`).

---

## 4. Standar Engineering & Performa HP (Wajib)
1. **Strict TypeScript:** Pertahankan **0 penggunaan `any`**. Gunakan `interface`, `type`, `unknown`, atau *discriminated union*.
2. **Zero Allocation di Render Loop:** Jangan membuat `new THREE.Vector3()`, `Matrix4`, `Quaternion`, `Color`, atau `Box3` di dalam `update()` / `requestAnimationFrame`. Gunakan variabel *scratch* atau hitung skalar langsung.
3. **Minimalisasi DOM Churn:** Cache elemen DOM di properti class (jangan panggil `document.getElementById` tiap frame), dan hanya ubah `textContent`/`classList`/`style` saat nilainya benar-benar berubah.
4. **HP Harus Tetap Dingin & Ringan:** Hindari efek berat per-frame, jaga aset tetap ringan, dan bersihkan resource GPU (`.dispose()` / `removeAndDispose`) saat objek/preview tidak dipakai. Jangan menurunkan resolusi render (*pixel ratio*) secara dinamis.
5. **Preserve Behavior & Modularitas:** Saat memecah file besar (`main.ts` / `KosWorld.ts`), pisahkan logika pure ke modul tersendiri menggunakan pola *Host-Interface* / *Dependency Injection*.

---

## 5. Konvensi Gameplay & Kontrol yang Sudah Disepakati
- **Kontrol gerak (gaya PUBG):** Joystick kiri khusus **jalan santai** (tanpa auto-lari saat didorong mentok). Lari (`1.38×`) diaktifkan lewat tombol **`🏃 Lari`** di kiri bawah (HP) atau **`Shift`** (PC).
- **HUD bawah ringkas:** Dock bawah hanya berisi **Kamera** dan **Tidur**; status **Kamar Kos** diakses lewat aplikasi **Kamar Kos** di beranda HP Juragan (atau tombol `Tab` di PC).
- **Modal & Dialog HP:** Harus ringkas dan muat di layar HP landscape pendek tanpa scroll berlebihan.
- **Anti-numpuk & batas jalan:** Duduk di kursi taman/kolam/gazebo memakai koordinat dunia `playerRoot.position` dan tidak boleh menimpa penghuni/pemain lain. Batas halaman per-frame memakai `clampPlayerPosition` agar tembok samping Blok A solid sebelum Blok B dibeli.

---

## 6. Aturan Kolaborasi Multi-Agent
- **Sinkronisasi sebelum push:** Selalu jalankan `git pull --rebase origin main` sebelum push agar tidak menimpa kerja agent lain.
- **Jangan force-push ke `main`** dan jangan menjalankan perintah git destruktif yang menghapus kerja belum di-commit.
- **Edit terarah:** Hanya ubah file yang relevan dengan tugas yang diminta user; jangan memformat ulang seluruh file atau menghapus fitur yang sudah berjalan.
- **Keamanan:** Jangan pernah commit secret, token, kunci API, atau file sementara/screenshot debug.
- **Verifikasi jujur:** Wajib jalankan `npm run build` dan unit test yang relevan (`npm test` untuk perubahan luas) sebelum melapor selesai.
