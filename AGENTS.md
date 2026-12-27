# AGENTS.md — Panduan Bersama (Devin, OhMyGame, FreeMilk)

Panduan kerja bersama untuk semua AI coding agent yang mengerjakan repo **Juragan Kampung (`juragan-kos-simulator`)** agar desain, performa, dan kualitas kode tetap konsisten, anti-*godcode*, serta tidak saling bentrok.

---

## 1. Visi Produk & Arah Visual
- **Konsep:** Simulator manajemen kos & usaha sampingan 3D bergaya santai (*cozy*) ala *Warung Life Simulator*.
- **Target produk untuk semua agent: HP iOS dan Android dalam orientasi landscape.** Utamakan kontrol sentuh, area aman layar, keterbacaan, waktu muat, serta penggunaan memori dan GPU di HP. Semua aksi utama harus bisa dilakukan tanpa mouse, hover, atau keyboard. Desktop hanya opsional untuk pengujian.
- **Progresi bertahap:** Mulai dari kos sederhana/kecil yang belum rapi, lalu dibersihkan, diperbaiki, dicat, diisi furnitur, dan dikembangkan bertahap (Lantai 2, Blok B, Lantai 2 Blok B, Laundry, Warung Pecel Bu Dewi, dll.). Jangan membuat tampilan awal langsung mewah/futuristik.
- **Target kualitas:** Game sedang dipoles sampai benar-benar matang sebelum dibungkus menjadi APK. Cloud save ditunda sampai tahap APK; saat ini memakai autosave + 3 slot manual di `localStorage` + ekspor/impor JSON.
- **Bahasa UI:** Bahasa Indonesia natural, hangat, dan ringkas. Karakter ketua RT resmi bernama **Pak RT Hendra** (bukan Pak RW / Slamet).

---

## 2. Tech Stack & Perintah Wajib
- **Stack:** Vite 8 + Vanilla TypeScript (`strict`, ES2023+) + Three.js (`^0.187.0`). **Tidak memakai React** — jangan menambahkan framework UI atau library eksternal baru tanpa persetujuan user.
- **Node:** `>= 22.18.0`
- **Perintah verifikasi (wajib lolos sebelum membuka PR ke `dev`):**
  ```bash
  npm run build   # tsc --noEmit && vite build
  npm test        # node --experimental-strip-types --test tests/*.test.ts
  npm run test:e2e  # Simulasi HP landscape wajib sebelum merge. Desktop dan portrait opsional.
  ```
- **Deploy Vercel hanya atas perintah eksplisit pemilik untuk setiap publikasi.** Push, PR, merge, dan permintaan cek status tidak memberi izin deploy. Jangan menjalankan ulang job deploy lama atau memicu deploy lewat CLI tanpa perintah pemilik. Jika target belum jelas, tanyakan branch tujuan. Setelah diminta, buka Actions → Build, Test, & Deploy to Vercel → Run workflow dan pilih branch yang diminta. Gunakan `dev` untuk preview, `test` untuk pengujian, atau `main` untuk produksi. Periksa hasil langkah deploy sebelum menyatakan versi sudah tayang.

---

## 3. Peta Arsitektur Kode
- `index.html` & `src/style.css` — Layout HUD, modal, HP Juragan, kontrol sentuh, tata letak HP landscape, dan penanganan rotasi.
- `src/main.ts` — Orkestrasi game loop, state, HUD, interaksi, dan modal.
- `src/world/KosWorld.ts` — Scene 3D, bangunan Blok A/B Lt.1–2, NPC, penghuni, lalu lintas, cuaca, pencahayaan.
- `src/world/` — Modul pure/helper dunia (`walkArea.ts`, `tenantRoam.ts`, `actorCollision.ts`, `tenantWaypoints.ts`, `clouds.ts`, dll.).
- `src/controls/` — `PlayerControls.ts`, `touchInput.ts`, `desktopInput.ts`, `camera.ts`, `collision.ts`, `floorGuards.ts`.
- `src/game/` — Logika inti tanpa DOM/Three.js (ekonomi, tagihan, keluhan, jadwal penghuni, save/migrasi, slot save).
- `src/ui/` — HP Juragan (`phone/`), modal, dialog RPG, panduan/tour awal (`help/`), pengaturan (`settings/`), creator karakter.
- `src/audio/` — Web Audio procedural SFX, BGM, ambience, dan ducking.
- `tests/` — Unit test berbasis `node:test` (termasuk cek kelengkapan DOM ID `tests/domIds.test.ts` & selector `tests/uiDataSelectors.test.ts`).

---

## 4. Standar Engineering, Anti-Godcode & Performa HP (6 Pilar Wajib)
1. **Strict TypeScript & Type Safety:**
   - Pertahankan **0 penggunaan `any`**.
   - Hindari *type assertion* berbahaya (`as Something` tanpa validasi) dan *non-null assertion* (`!`) yang rawan *runtime error*.
   - Gunakan *Discriminated Unions* atau `as const` secara tepat untuk *state* kompleks.
2. **Arsitektur SRP, Anti-Godcode & Host-Interface:**
   - **Dilarang menumpuk fitur/logika baru di `src/main.ts` atau `src/world/KosWorld.ts`.** Setiap fitur baru wajib dipisah ke modul tersendiri sesuai domainnya (`src/game/`, `src/world/`, `src/ui/`, `src/controls/`).
   - Batas tanggung jawab harus bersih: logika simulasi/domain terpisah dari manipulasi DOM, event listener, dan *rendering* Three.js.
   - Gunakan *Host-Interface* yang minimal (tidak membocorkan properti internal yang tidak perlu) dan cegah *circular dependency*.
   - Target ideal modul baru: **< 300–400 baris per file** dengan fungsi kecil (*Single Responsibility*).
3. **Performa Render Loop & Zero-Allocation (Three.js):**
   - Di dalam `update(dt)` / `tick()` / `requestAnimationFrame`: **dilarang** membuat instansiasi objek baru (`new THREE.Vector3()`, `Matrix4`, `Quaternion`, `Color`, `Box3`, array/closure baru tiap frame) yang memicu *GC stutter* di HP. Gunakan variabel *scratch* atau hitung skalar langsung.
   - Hindari `scene.traverse` berulang setiap frame jika referensi objek bisa di-cache. Jangan menurunkan resolusi render (*pixel ratio*) secara dinamis.
4. **Lifecycle & Manajemen Memori (GPU & DOM):**
   - Setiap aset dinamis (`BufferGeometry`, `Material`, `Texture`, `RenderTarget`) dan model `.glb/.gltf` wajib memiliki jalur `dispose()` / `removeAndDispose` yang tuntas saat dihancurkan/ganti scene.
   - Setiap `addEventListener`, `ResizeObserver`, atau timer wajib punya pembersihan (`removeEventListener`, `disconnect`, `clearInterval`).
   - Cache elemen DOM di properti class (jangan panggil `document.getElementById` tiap frame), dan hanya ubah `textContent`/`classList`/`style` saat nilainya benar-benar berubah.
5. **Logic Integrity, Edge Cases & Control Flow:**
   - Pastikan *guard clauses* rapi dan tidak memutus alur *cleanup* penting karena *early return*.
   - Jaga agar pemecahan fungsi tidak memicu *regression* perilaku, kesalahan urutan `async/await` loading aset, atau *race condition* saat inisialisasi PWA.
6. **Clean Code & Maintainability:**
   - Hindari duplikasi logika, *dead code*, *unused imports/variables*, dan *magic numbers* (ekstrak ke konstanta `UPPER_SNAKE_CASE`).
   - **Jangan over-engineer:** ubah hanya yang berdampak nyata; kode yang sudah bersih dan aman tidak perlu ditulis ulang demi variasi gaya.

---

## 5. Konvensi Gameplay & Kontrol yang Sudah Disepakati
- **Kontrol gerak (gaya PUBG):** Joystick kiri khusus **jalan santai** (tanpa auto-lari saat didorong mentok). Lari (`1.38×`) diaktifkan lewat tombol **`🏃 Lari`** di kiri bawah (HP) atau **`Shift`** (PC).
- **HUD bawah ringkas:** Dock bawah hanya berisi **Kamera** dan **Tidur**; status **Kamar Kos** diakses lewat aplikasi **Kamar Kos** di beranda HP Juragan (atau tombol `Tab` di PC).
- **Modal & Dialog HP:** Harus ringkas dan muat di layar HP landscape pendek tanpa scroll berlebihan.
- **Anti-numpuk & batas jalan:** Duduk di kursi taman/kolam/gazebo memakai koordinat dunia `playerRoot.position` dan tidak boleh menimpa penghuni/pemain lain. Batas halaman per-frame memakai `clampPlayerPosition` agar tembok samping Blok A solid sebelum Blok B dibeli.

---

## 6. Aturan Git & Kolaborasi Multi-Agent (Wajib)
Alur promosi branch: **`agent/<nama-fitur>` → PR ke `dev` → cek manual pemilik → `test` → `main`**.

1. **Base branch:** Sebelum mulai task baru, selalu buat branch baru dari `origin/dev`:
   ```bash
   git fetch origin && git checkout -b agent/<nama-fitur> origin/dev
   ```
2. **Isolasi kerja:** Jika ada lebih dari satu agent aktif bersamaan, wajib gunakan `git worktree` di folder terpisah agar tidak saling menimpa file.
3. **Larangan push langsung:** Dilarang keras push langsung atau force-push ke `dev`, `test`, atau `main`. Jangan jalankan perintah git destruktif (reset, revert massal, hapus kerja belum di-commit) tanpa izin eksplisit pemilik.
4. **Syarat PR ke `dev`:** Wajib pastikan `npm run build`, `npm test`, dan `npm run test:e2e` HP landscape lolos sebelum membuka Pull Request ke `dev`.
5. **Edit terarah (Scope):** Hanya ubah file yang relevan dengan task. Jangan memformat ulang seluruh file, menghapus fitur yang sudah berjalan, atau mengubah file konfigurasi global tanpa diminta.
6. **Keamanan:** Jangan pernah commit secret, token, kunci API, atau file sementara/screenshot debug.
7. **Cleanup:** Setelah PR di-merge ke `dev`, hapus branch agent yang sudah selesai.

## 7. Graphify — Peta Kode Bersama (Opsional, Hemat Token)
- Gunakan skill lokal `.agents/skills/graphify/SKILL.md` untuk menjawab pertanyaan arsitektur, tracing dependency/caller, dan review dampak perubahan. Graphify adalah alat development saja, bukan dependency runtime game.
- Jika CLI belum tersedia, install `uv tool install graphifyy==0.9.132` (Python 3.11.5+). Dari root repo, jalankan `npm run graph:build` pada checkout baru atau setelah perubahan kode; gunakan graph terbaru untuk pencarian awal, lalu baca source relevan untuk verifikasi.
- Graph dibangun lokal dari code saja tanpa backend LLM; jangan mengirim source privat ke Graphify hosted atau API eksternal tanpa izin pemilik. Output `graphify-out/` bersifat generated dan tidak di-commit. Tidak perlu hook Git otomatis.
- Jika Graphify tidak tersedia, lanjutkan dengan pencarian file terarah seperti biasa. Aturan build/test dan alur PR tidak berubah.

## 8. Karakter Cozy 3D

Untuk pekerjaan karakter humanoid KosKita, baca `.agents/skills/koskita-character-creator/SKILL.md`. Di sana tersedia generator Blender, template rig V4, validator GLB dan cara merender preview. Jalankan generator di direktori kerja terpisah agar aset game tidak tertimpa.
