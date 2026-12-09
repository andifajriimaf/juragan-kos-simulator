# Code Review — juragan-kos-simulator

Review ulang penuh pada `main` @ `ebf1f88` (setelah 6 commit perbaikan `cf8b4c5..ebf1f88`).
Repo: `andifajriimaf/juragan-kos-simulator`, v0.2.0.

Catatan: tidak ada shell di perangkat ini, jadi `npm test` / `npm run build` **tidak** dijalankan.
Semua temuan berasal dari membaca kode, konfigurasi, dan diff.

---

## 1. Ringkasan

Perbaikan yang masuk sejak review pertama bermutu tinggi dan tepat sasaran: strategi cache dipisah,
test simulasi ekonomi sekarang memakai fungsi produksi, `saveState` punya test sendiri, `tests/`
ikut di-typecheck, bug "tombol nyangkut" dan "jalan di tempat" dibereskan, `escape/unescape`
diganti `TextEncoder`, dan daftar `upgrades` disatukan.

Dari 22 temuan sebelumnya: **14 beres**, **6 sebagian**, **2 belum**. Yang tersisa paling penting
bukan dari daftar lama, melainkan satu regresi baru di jalur audio (temuan 23) dan satu di jalur
tap-to-walk (temuan 24) — keduanya lahir dari perbaikan itu sendiri.

---

## 2. Status 22 temuan sebelumnya

| # | Temuan | Status | Bukti |
| --- | --- | --- | --- |
| 1 | Cache SW: model 67 MB diunduh ulang tiap deploy | **Beres** | `public/sw.js:1-2` `APP_CACHE`/`MODELS_CACHE`; `vite.config.ts:43-85` dua hash terpisah; `activate` hanya menghapus cache lain |
| 2 | `main.ts` / `KosWorld.ts` monolit | **Belum** | `main.ts` 11.491 baris, `KosWorld.ts` 11.260 baris |
| 3 | `saveState.ts` tanpa test + test tak di-typecheck | **Beres** | `tests/saveState.test.ts` (183 baris); `tsconfig.json:17` `include: ["src","tests"]`; `npm run build` = `tsc --noEmit` |
| 4 | Blok hapus progres disalin 2× | **Beres** | `clearAllSaveProgress` + `GUIDE_STORAGE_KEYS` di `saveState.ts`, dipakai `main.ts` |
| 5 | Catatan kecil (`escape`, `engines`, CSP, dll.) | **Sebagian** | `saveCode.ts` pakai `TextEncoder`; `engines` ada; CSP `'unsafe-inline'` dan `noUnusedLocals: false` masih |
| 6 | Siklus 10 hari disebut "bulanan/tanggal 1" | **Sebagian** | README & `types.ts:169` sudah benar; `dayTick.ts:1` masih "tagihan tanggal 1" (bertentangan dengan `:6`), nama fungsi masih `isMonthlyBillDay`/`computeMonthlyBills`/`settleMonthlyCharges` |
| 7 | Daftar `upgrades` ditulis 4× | **Beres** | `ALL_GLOBAL_UPGRADES` + `createDefaultUpgrades()`; dipakai `createInitialState`, `migrateSave`, `main.ts` test-mode; ada test |
| 8 | Kegagalan muat GLB tak terlihat | **Sebagian** | `logAssetError()` di `KosWorld.ts:19-35` → `recordRuntimeError`. Belum ada toast/retry ke pemain |
| 9 | Timer BGM jalan saat background | **Beres, tapi lihat #23** | `audio.ts:459-493` `pauseForBackground`/`resumeFromBackground`/`dispose`; dipanggil `main.ts:942-954` |
| 10 | Landscape/fullscreen di iOS | **Sebagian** | `manifest.json` → `standalone`; README jujur soal Safari iOS. Belum ada overlay "putar HP" untuk portrait |
| 11 | `.gitignore` & alat kualitas | **Sebagian** | `.gitignore` + `coverage/`, `.vite/`, `.env*`. ESLint/Prettier belum ada |
| 12 | PBB `day % 360 === 1` tak terhubung siklus | **Belum** | `economyConfig.ts` tidak berubah; sekarang dikunci test (`pbbChargedCount === 1` di hari 361) |
| 13 | Simulasi ekonomi tak memakai logika produksi | **Beres** | `tests/economySimulation.test.ts` memanggil `isMonthlyBillDay`, `settleMonthlyCharges`, `computeDeposit`, `scaleLateChance`; 365 hari |
| 14 | Tombol keyboard nyangkut | **Beres** | `PlayerControls.ts:177-199` cek `enabled` + abaikan input/textarea + `keys.clear()` di `blur`/`visibilitychange` |
| 15 | `enabled` tanpa pemilik tunggal | **Sebagian** | `resetToYard()` kini `enabled = true` + `keys.clear()` (`:118-128`); tetap belum ada `setEnabled()`, `main.ts` masih menulis `controls.enabled` di 20+ titik |
| 16 | `lighting.ts` default mati & `t` menyesatkan | **Beres** | `lighting.ts:42-47` deklarasi tanpa nilai awal; setiap cabang mengisi |
| 17 | 45 `getElementById(...)!` tanpa test id | **Sebagian** | `tests/domIds.test.ts` ada, tapi hanya memindai `src/main.ts` — lihat #27 |
| 18 | Rumus min cicilan ganda + `defaultCicil` mubazir | **Beres** | `computeMinInstallment()` di `economyConfig.ts:197`, dipakai UI (`:1288`) & `main.ts:581`; ada test |
| 19 | Render ulang penuh layar HP | **Beres** | `JuraganPhoneUI.ts:287-353` menyimpan & memulihkan scroll layar, scroll `.phone-scroll-body`, nilai + fokus + seleksi `#phone-installment-input` |
| 20 | Skala teks via `!important` per elemen | **Belum** | `style.css` masih penuh override `body.text-scale-*` per elemen |
| 21 | Walk target di luar area → jalan di tempat | **Beres, tapi lihat #24** | `PlayerControls.ts:86-94` clamp pakai batas aktif; `:697-704` batalkan target kalau tak ada kemajuan |
| 22 | `3.28` di-hardcode 21× | **Beres** | `export const FLOOR2_Y = 3.28` (`KosWorld.ts:56`), dipakai semua waypoint + `main.ts:11287` |

---

## 3. Temuan baru

## 23. Tinggi — `sfx.dispose()` di `pagehide` mematikan audio permanen

`main.ts:942-946`:

```ts
window.addEventListener('pagehide', () => {
  this.flushSaveNow();
  this.dialogue.dispose();
  sfx.dispose();
});
```

`dispose()` (`audio.ts:483-493`) hanya mengosongkan `this.ctx`:

```ts
public dispose() {
  if (this.bgmTimer !== null) { window.clearInterval(this.bgmTimer); this.bgmTimer = null; }
  this.bgmPausedByVisibility = false;
  if (this.ctx && this.ctx.state !== 'closed') {
    this.ctx.close().catch(() => {});
    this.ctx = null;          // <-- hanya ctx
  }
}
```

`masterGain`, `limiter`, `bgmBus`, `ambienceBus` (`:14-17`) **tidak** dikosongkan. Lalu `ensure()`:

```ts
if (!this.ctx) { ... this.ctx = new AC(); }      // ctx baru dibuat
if (this.ctx && !this.masterGain) { ... }        // DILEWATI, masterGain masih node dari ctx lama
```

Akibatnya, setiap SFX berikutnya membuat node di AudioContext **baru** lalu menyambungkannya ke
`masterGain` milik context yang sudah **closed** — `AudioNode.connect()` antar-context melempar
`InvalidAccessError`, atau kalau tidak, output-nya tidak pernah sampai ke `destination`.
Bunyi mati total sampai halaman di-reload.

Ditambah lagi, `resumeFromBackground()` (`:472-480`) hanya memanggil `startBgm()` bila
`bgmPausedByVisibility` bernilai true — dan `dispose()` mereset flag itu ke `false`. Jadi BGM juga
tidak pernah kembali.

Kapan ini kena pemain:

- **iOS/Android PWA**: `pagehide` sering terpicu saat app ditinggalkan lalu dibuka lagi tanpa reload
  penuh. Setelah itu game senyap — dan karena error `InvalidAccessError` masuk ke `errorLog`,
  laporan bug pemain akan penuh error audio.
- **bfcache**: `pagehide` dengan `event.persisted === true` berarti halaman akan **dipulihkan**;
  membuang resource di situ selalu salah.

Saran:

1. Jangan panggil `dispose()` di `pagehide` kecuali `event.persisted === false`.
2. Kalau tetap ingin membuang context, kosongkan **semua** node:
   `this.masterGain = this.limiter = this.bgmBus = this.ambienceBus = null;` — atau lebih aman,
   satu `resetGraph()` yang dipanggil di awal `ensure()` bila `ctx.state === 'closed'`.
3. Tambahkan `window.addEventListener('pageshow', () => sfx.resumeFromBackground())`.
4. Test: `SoundEngine` bebas DOM kalau `AudioContext` di-inject; satu test "dispose lalu ensure
   membuat graph baru" akan menangkap kelas bug ini.

## 24. Sedang — `setWalkTarget` memakai flag basi, tap pertama ke Blok B meleset

Perbaikan #21 memindahkan batas area ke `setWalkTarget`, tapi batasnya diambil dari field yang
hanya diperbarui saat pemain **bergerak**:

```ts
private lastHasBlockB = false;                      // :84

public setWalkTarget(x: number, z: number) {
  const maxX = this.lastHasBlockB ? 21.0 : 7.35;    // :88
  ...
}

// di dalam update(), HANYA di dalam if (movingSpeed > 0.02):
this.lastHasBlockB = Boolean(state.upgrades.lahan_baru);   // :672
```

Jadi `lastHasBlockB` bernilai `false` sampai pemain berjalan sekali. Skenarionya:

- Muat save yang sudah punya `lahan_baru` → pemain berdiri diam di teras → tap ke depan Blok B
  (mis. kolam koi di x≈14) → target dipotong ke x = 7.35, Juragan berhenti di batas Blok A.
- Beli Lahan Blok B lewat HP saat berdiri diam → tap ke Blok B → sama, meleset.
- Baru setelah satu kali bergerak, tap berikutnya benar.

Perbaikan: `setWalkTarget` menerima `state` (atau `hasBlockB: boolean`) sebagai parameter, atau
`lastHasBlockB` diisi lewat `syncState(state)` yang dipanggil dari `main.ts` saat load/beli upgrade.
Cara kedua lebih rapi karena `main.ts` sudah memanggil `world.syncState()` di titik-titik itu.

## 25. Kecil — README tertinggal dari kode

- `README.md:62` — "Butuh Node 22.18+", sedangkan `package.json:7` `"node": ">=22.6.0"`.
  Dua angka berbeda untuk syarat yang sama; `engines` adalah yang ditegakkan npm, README yang dibaca
  manusia. Pilih satu (kalau `--experimental-strip-types` butuh 22.6, tulis 22.6).
- `README.md:83` — "Ada **38** file di `tests/`": sekarang **40** (`domIds.test.ts` dan
  `saveState.test.ts` baru). Daftar topiknya juga belum menyebut `saveState`/`domIds`.
- `README.md:83` — "simulasi balance **300 hari**": test-nya sekarang **365 hari**
  (`tests/economySimulation.test.ts`), dan itu yang penting karena PBB tahunan baru jatuh di hari 361.

## 26. Kecil — `tests/node-test.d.ts` adalah shim tangan yang bisa bentrok

Karena `@types/node` tidak dipasang, `tests/` di-typecheck memakai deklarasi buatan sendiri
(`tests/node-test.d.ts`, 37 baris). Masalahnya:

- Tipenya beda dari aslinya: `assert.equal<T>(actual: unknown, expected: T)` dengan
  `asserts actual is T`, sedangkan `@types/node` memakai `equal(actual: unknown, expected: unknown)`.
  Test bisa lolos `tsc` di sini tapi gagal di tooling lain (editor, CI lain).
- Kalau nanti `@types/node` ditambahkan, dua deklarasi `node:test`/`node:assert/strict` bentrok dan
  `tsc` akan protes.
- Hanya 4 modul dideklarasikan; begitu satu test butuh `node:os`/`node:url`/`node:assert`, shim
  harus ditambah manual.

Saran: tambahkan `@types/node` ke `devDependencies` (dev-only, tidak masuk bundle) lalu hapus shim.
Kalau ingin tetap tanpa dependency, beri komentar di kepala file bahwa ini sementara dan tidak
lengkap.

## 27. Kecil — Test ID DOM hanya memindai `src/main.ts`

`tests/domIds.test.ts:11` hanya membaca `src/main.ts`:

```ts
const mainSrc = readFileSync(resolve('src/main.ts'), 'utf8');
```

Padahal `getElementById(...)!` juga ada di `JuraganPhoneUI.ts` (2), `NpcDialogueUI.ts` (5),
`CharacterCreator.ts` (3), dan `PlayerControls.ts` memakai `getElementById` **tanpa** `!` untuk
`joystick-base`, `joystick-knob`, `touch-look-zone`, `touch-controls` — yang justru lebih berbahaya:
kalau `id` di `index.html` berubah, `bindTouchEvents` diam-diam tidak memasang joystick dan pemain
HP kehilangan kontrol tanpa error apa pun.

Saran: pindai seluruh `src/**/*.ts` (bukan hanya `main.ts`), dan ikutkan pola tanpa `!`
khusus untuk file yang memakainya. Daftar id dinamis dari modal (dibuat lewat `openModal`) perlu
pengecualian — bisa dengan allowlist kecil di test.

## 28. Kecil — Cache: tekstur & potret masih ikut `APP_CACHE`, dan hash model hanya dari ukuran

- `public/sw.js:43-47` menaruh `/textures/` dan semua `.png/.jpg/.svg` ke `APP_CACHE`. Jadi
  `public/portraits/*` (~1,6 MB) + `public/textures/*` (~270 KB) tetap terunduh ulang setiap deploy,
  padahal isinya jarang berubah. Memasukkannya ke `MODELS_CACHE` (atau cache aset statis ketiga)
  menghilangkan sisa biaya yang masih ada setelah perbaikan #1.
- `vite.config.ts:70` menghitung hash model dari `${path}:${size}`. Mengganti model dengan file lain
  yang **kebetulan berukuran sama** tidak menaikkan `MODELS_CACHE`, jadi pemain tetap memakai model
  lama. Hash isi file (atau mtime + size) lebih aman.

## 29. Kecil — Komentar `dayTick.ts` masih bertentangan dengan kodenya sendiri

```ts
// dayTick.ts:1
// Logika rollover harian yang murni: tagihan tanggal 1, gaji staf, bunga pinjaman,
...
// dayTick.ts:6
/** Hari tagihan periodik tiap siklus 10 hari (hari ke-11, 21, 31, dst), ... */
```

Baris 1 dan 6 saling membantah dalam satu file yang sama. Sisanya (nama `isMonthlyBillDay`,
`computeMonthlyBills`, `settleMonthlyCharges`) juga masih menyiratkan bulanan. Ini sisa temuan #6:
README dan `types.ts` sudah dibetulkan, tinggal komentar + nama fungsi.

---

## 4. Prioritas

| # | Temuan | Dampak | Usaha |
| --- | --- | --- | --- |
| 23 | `sfx.dispose()` di `pagehide` → audio mati permanen | Semua suara hilang setelah app ditinggalkan; error log banjir | Kecil |
| 24 | `lastHasBlockB` basi → tap pertama ke Blok B meleset | Kontrol terasa rusak setelah load / beli lahan | Kecil |
| 2 | `main.ts` 11,5k & `KosWorld.ts` 11,3k baris | Kecepatan kerja, risiko regresi | Besar (bertahap) |
| 20 | Skala teks via `!important` per elemen | Aksesibilitas bocor untuk komponen baru | Sedang |
| 27 | Test ID DOM hanya `main.ts` | Kontrol HP bisa hilang tanpa error | Kecil |
| 25, 29 | README & komentar `dayTick` tertinggal | Salah paham saat mengembangkan | Kecil |
| 8 | Kegagalan aset belum terlihat pemain | Diagnosis bug "penuhuni hilang" lambat | Kecil |
| 15 | `enabled` tanpa pemilik tunggal | Risiko "tidak bisa gerak" lagi | Kecil |
| 26, 28, 12, 11 | Catatan kecil (shim node, hash model, PBB/360, lint) | Kebersihan | Kecil |

## 5. Yang tidak bisa saya periksa

- `npm test` / `npm run build` / FPS / memori / waktu muat — tidak ada shell di perangkat ini.
- Kualitas visual 3D (cahaya, komposisi diorama, animasi) — perlu dijalankan di HP.
- Isi tiap bab cerita di `story.ts` (3.691 baris) — hanya struktur yang dibaca.
- Perilaku nyata iOS/Android untuk temuan 23 — analisis di atas dari kode, bukan dari reproduksi.


---

## 6. Temuan lanjutan (30–32)

## 30. Sedang — `src/selftest.ts` adalah sistem verifikasi kedua yang tidak pernah jalan di CI

`src/selftest.ts` (339 baris) memeriksa cerita, misi, ending, alumni, tier rating, gaji staf, dan angka
ekonomi — bahan yang sebagian besarnya **sudah** diuji `tests/storyChapters.test.ts` (140 baris) dan
`tests/staffSalary.test.ts` (132 baris). Bedanya:

- Selftest hanya berjalan manual (`?selftest=1`), tidak pernah di CI, jadi ia tidak menahan regresi.
- Setiap cek memakai state palsu yang dicast: `}) as unknown as GameState;` (`selftest.ts:62`), dengan
  `upgrades: {}` (bukan 14 kunci) dan `inventory: {}`. Persis pola yang baru saja dibereskan di
  `saveState`/`tests` lewat `createDefaultUpgrades()`. Kalau tipe `GameState` berubah, `tsc` tidak akan
  protes di file ini karena cast itu.
- Dua tempat bisa memberi jawaban berbeda untuk aturan yang sama (mis. misi Level 3 di selftest vs test),
  dan yang dibaca pemain adalah yang manual.

Saran: pindahkan cek yang murni ke `tests/` (hampir semuanya murni — impor `story.ts` +
`staffSalary.ts`), pakai `createInitialState()` daripada state buatan tangan, dan sisakan di
`src/selftest.ts` hanya yang benar-benar butuh build berjalan (jumlah aset, model GLB, HUD). Itu juga
menghapus ±300 baris dari bundle `selftest` yang ikut terkirim ke pemain.

## 31. Sedang — 72 `Math.random()` langsung di `main.ts` membuat bug gameplay tak bisa direproduksi

Pola yang benar sudah ada di repo: fungsi murni menerima randomness lewat parameter —
`createRandomComplaintForRoom(..., random = Math.random)` (`complaints.ts:5-8`),
`applySalaryOffer(..., random = Math.random)` (`staffSalary.ts:105`), dan `tenantSchedule.ts` memakai
`tenantRand(seed)` deterministik.

Tapi `main.ts` memanggil `Math.random()` **72 kali** langsung (saya hitung: `:1179, 1244, 1267, 1269, 1271,
1298, 1572, 1579, 2186, 2430, 2601, 3145, 3805, 4468, 4962, 5085, 5087, 5971-5985, 6236-6261, 6634, 6983,
7902, 8264, 8274, 8310, 8346, 8487, 8547, 8554, 8661, 8670, 8714, 8720, 8766, 8796, 8845, 8870-8898, 8966,
9949-9975, 11024-11087, 11265, 11267, 11327`). Akibatnya:

- Laporan pemain "penghuni tiba-tiba pergi / staf mogok / hujan terus" tidak bisa direproduksi, karena
  tidak ada cara memutar urutan acak yang sama.
- Tidak ada test yang bisa mengunci perilaku `tick*` di `main.ts` (semua yang diuji hanya modul murni).

Saran murah: satu helper `rng.ts` (`export let random = Math.random; export function setSeed(s) {...}`,
atau `chance(p)`/`pick(arr)`), lalu `?seed=123` mengisi `setSeed` di `main.ts` dan `selftest` bisa
menjalankan skenario hari yang sama. `src/game/` sudah siap untuk ini — tinggal `main.ts` mengikuti.

## 32. Kecil — Sisa lubang simpan/ekonomi yang belum tercakup test

Setelah perbaikan #13, simulasi 365 hari memakai `isMonthlyBillDay` + `settleMonthlyCharges`, tapi masih:

- `loanBalance: 0, loanRate: 0` selalu — jadi `loanMonthlyInterest`, `loanBalanceAfterBorrow`, dan
  jalur "utang menumpuk → bangkrut" tidak pernah diuji di simulasi.
- Penghuni tidak pernah pindah/terlambat permanen: `shouldTenantFlee`, `nextRentBillDay`, dan
  `missedPayments` tidak masuk simulasi, padahal itu yang paling memengaruhi pemasukan jangka panjang.
- Perawatan barang (`furnitureCondition`, `cheapRepairRiskUntilDay`) hanya ditebak lewat
  `estMaintenance = rooms * 45.000 * (BILLING_CYCLE_DAYS / 30)` (`:99`).

Saran: tambahkan satu skenario "pemain pasif" (tanpa upgrade, satu pinjaman bank di hari 20, penghuni
telat 2×) dan satu skenario "pemain agresif" ke test yang sama — dua-duanya sekarang mudah karena
fungsi produksi sudah dipakai.

---

## Tambahan untuk tabel prioritas

| # | Temuan | Dampak | Usaha |
| --- | --- | --- | --- |
| 31 | 72 `Math.random()` di `main.ts`, tanpa seed | Bug gameplay tak bisa direproduksi/dites | Sedang |
| 30 | `selftest.ts` verifikasi kedua, tak jalan di CI, banyak cast | Dua jawaban berbeda untuk aturan yang sama; ±300 baris di bundle | Sedang |
| 32 | Simulasi 365 hari belum menyentuh pinjaman & penghuni keluar | Balancing jangka panjang masih bisa lolos | Kecil |


---

## 7. Penutup — review selesai, tidak ada temuan baru lagi

Pemeriksaan lanjutan pada file yang belum dibahas putaran ini tidak menemukan masalah baru yang berarti:

| Yang diperiksa | Hasil |
| --- | --- |
| `src/ui/CharacterCreator.ts` | Listener dipasang ulang bersama `innerHTML` di `renderPicker()`, `escHtml` dipakai untuk nilai input, tidak ada kebocoran listener |
| `src/ui/NpcDialogueUI.ts` | `stopTyping`/`stopLoop`/`loadSeq` sudah benar; `dispose()` membuang renderer + forceContextLoss |
| `src/world/occlusion.ts` | Murni, `OCCLUDER_BOUNDS`/`rayTarget` dipakai konsisten, ada test |
| `src/world/kosUtils.ts`, `tenantModels.ts`, `streetWalkers.ts` | Murni dan sudah ada test |
| `.github/workflows/deploy-pages.yml` | `npm ci` → `npm test` → `npm run build`, `tsc` sekarang ikut memeriksa `tests/`, PR hanya build check |
| `package.json`, `tsconfig.json`, `vite.config.ts`, `public/sw.js`, `public/manifest.json` | Sudah sesuai dengan temuan 1, 3, 11, 25, 28 |
| `src/game/saveState.ts`, `saveCode.ts`, `saveSlots.ts`, `saveBackup.ts`, `checkpoint.ts` | Sudah sesuai dengan temuan 3, 4, 5 |

Jadi hitungan akhir: **32 temuan**, 14 di antaranya sudah diperbaiki sebelum review ulang ini.

## Yang sebaiknya dikerjakan berikutnya (bukan temuan baru, hanya urutan)

1. **#23** `sfx.dispose()` di `pagehide` — satu `if (event.persisted) return;` + kosongkan semua node di
   `dispose()` sudah cukup untuk menghilangkan kelas bug "suara mati setelah app ditinggalkan".
2. **#24** `lastHasBlockB` basi — beri `state` ke `setWalkTarget` atau isi flag lewat `syncState()`.
3. **#31** satu helper `rng` + `?seed=` — ini yang membuat semua bug gameplay lain bisa direproduksi.
4. **#2** pecah `main.ts` bertahap, mulai dari aturan interaksi dan tick per sistem (lihat urutan di #2).
5. **#20** skala teks ke satu CSS variable, lalu **#27** perluas test ID DOM ke seluruh `src/`.

Setelah 5 langkah itu, review ini tidak punya item besar yang tersisa.


---

## 8. Status putaran 6 — setelah commit `5b13cbc..323c3a7`

### Yang sudah beres di batch ini

| Perbaikan | Bukti |
| --- | --- |
| Aset 3D dioptimalkan: total model **±67 MB → ±28 MB** | `public/models/**` (mis. `bu-dewi.glb` 3,3 MB → 1,2 MB, `basin.glb` 2,2 MB → 182 KB) |
| Bunga pinjaman kembali **bulanan** (hari 31, 61, …) walau tagihan 10 hari | `dayTick.ts:6-9` `isLoanInterestDay`, `:119-135` |
| Auto-debit cicilan + toggle di HP, dengan toast & log | `dayTick.ts:30-31, 114-128`; UI `JuraganPhoneUI.ts:1370-1380`; `main.ts:579-588, 8956, 8996-9016` |
| Penghuni keluar karena nunggak: pesan WA + panduan 15 hari | `main.ts` (WA & help), `README.md:14`, `helpContent.ts:69` |
| Cek stok bahan disatukan + diuji | `economyConfig.ts:207-215` `hasSuppliesInStock`, `tests/economy.test.ts:185-196` |
| Slot save bisa diberi catatan, ada test-nya | `saveSlots.ts:22-23, 61-74`; `tests/saveSlots.test.ts:81-89` |
| Sesi 40 hari save/load berulang + wiring `data-*` sekarang diuji | `tests/sessionSave.test.ts`, `tests/uiWiring.test.ts` |
| Layar HP tinggi pendek pakai `100dvh`, toast tidak tumpang tindih, label interaksi tidak terpotong | `style.css:4287`, `index.html`, `main.ts` |
| README diperbarui: siklus 10 hari, nunggak 15 hari, 42 file test | `README.md:19, 14, 85` |

### Masih perlu diperbaiki (semua terverifikasi di kode sekarang)

1. **#23 — audio mati permanen setelah `pagehide` (belum disentuh).**
   `main.ts:958` masih `sfx.dispose()`, dan `audio.ts:514-524` masih hanya mengosongkan `this.ctx`:
   `masterGain`/`bgmBus`/`ambienceBus`/`limiter` tetap menunjuk node dari context yang sudah ditutup.
   `ensure()` (`:79`) karena itu tidak pernah menyusun ulang graph. Perbaikan: `if (event.persisted) return;`
   di `pagehide` **dan** kosongkan semua node di `dispose()`.
2. **#24 — `lastHasBlockB` masih basi.**
   `PlayerControls.ts:92` (nilai awal `false`), dibaca di `:98` (`setWalkTarget`), hanya diisi di `:734`
   (di dalam blok gerak). Jadi tap pertama ke Blok B setelah load/membeli lahan masih dipaksa ke `z = 6.35`
   (jalan), bukan ke dalam Blok B. Perbaikan: beri `state`/`hasBlockB` ke `setWalkTarget` atau isi lewat
   `syncState()`.
3. **Batas area jalan masih ditulis dua kali** (`PlayerControls.ts:96-101` dan `:735-740` — lima angka yang sama
   di dua blok). Setiap perubahan batas harus diubah di dua tempat; kalau tidak, tap-to-walk dan gerak keyboard
   akan berbeda. Ini sebenarnya bagian dari rekomendasi #21 yang belum dikerjakan: satu
   `walkableBounds(state)` + test.
4. **#20 — skala teks masih `!important` per elemen.** `style.css` masih 83 `!important`, termasuk override
   `body.text-scale-besar/kecil` di `:5073-5154`. Komponen HP baru tidak akan ikut membesar.
5. **#31 — 72 `Math.random()` di `main.ts`** masih tanpa seed (jumlah tidak turun), padahal
   `tests/uiWiring`/`sessionSave` baru menunjukkan arah yang benar: logika yang bisa diuji.
6. **#2 — monolit makin besar**: `main.ts` 11.491 → **11.953** baris, `KosWorld.ts` 11.260 → **12.072** baris.
   (Penurunan `QuaterniusCharacterLoader.ts` 2.057 → 1.059 baris berasal dari menghapus jalur FBX mati — itu bagus,
   tapi tidak mengurangi dua file terbesar.)
7. **README kecil**: `:85` masih "simulasi balance **300 hari**" padahal test-nya 365 hari; `:64` "Node **22.18+**"
   sedangkan `package.json:7` `>=22.6.0`.

Tidak ada temuan baru lain yang berarti di batch ini; fitur-fitur baru (auto-debit, catatan slot, sesi 40 hari,
`uiWiring`) sudah memakai pola yang tepat: logika murni di `src/game/` + test di `tests/`.


---

## 9. Kalau semua temuan diperbaiki, apa yang bisa merusak game?

Jawaban singkat: **tidak, kalau dikerjakan bertahap dan setiap langkah lewat `npm test` + `npm run build`**
(CI sudah menjalankan keduanya). Tapi ada 5 yang berisiko kalau disapu sekaligus dalam satu commit besar,
dan 2 di antaranya menyentuh **save pemain** — itu bagian yang paling mahal kalau salah.

### Aturan yang harus dipegang sebelum mulai

1. **Setiap perubahan bentuk `GameState` wajib menaikkan `CURRENT_SAVE_VERSION`** (`saveMigration.ts:10`) dan
   menambah langkah migrasi. Kalau tidak, save pemain lama bisa kehilangan field baru atau — lebih buruk —
   nilai lama ditimpa default (mis. `upgrades` kembali `false`, `money` kembali modal awal).
2. **Satu commit = satu temuan.** Jangan gabungkan refactor `PlayerControls` dengan ekonomi; kalau ada regresi,
   tidak ketahuan sumbernya.
3. Setelah tiap perubahan: `npm test` → `npm run build` → buka game, main 1–2 hari, tidur, muat save, cek suara.
4. Sebelum menyentuh save: ekspor `.json` dari menu Pause (backup di luar browser).

### Aman, tidak menyentuh gameplay

| Temuan | Risiko | Catatan |
| --- | --- | --- |
| #25, #29 README & komentar | Nol | Hanya teks |
| #26 `@types/node`, #27 perluas test `domIds`, #28 cache tekstur/potret | Nol–kecil | Test & konfigurasi; tidak ada jalur runtime berubah |
| #20 skala teks ke CSS variable | Kecil | Tampilan bisa bergeser sedikit; uji di HP Kecil/Besar |
| Batas area jalan → satu helper (#21/#24 bagian refactor) | Kecil **kalau angkanya tidak diubah** | Pure refactor: angka sama, hanya dipindah. Jangan sekalian "merapikan" nilainya |
| #12 PBB `day % 360 === 1` → turunan siklus | Kecil | Ubah hanya kalau PBB sekarang memang tidak pernah jatuh; test `pbbChargedCount === 1` akan menangkap |

### Sedang — perlu uji di browser, bukan hanya test

| Temuan | Yang bisa rusak kalau salah | Cara memastikan |
| --- | --- | --- |
| #23 `sfx.dispose()` di `pagehide` | BGM **dobel** (dua scheduler jalan) atau tetap bisu; AudioContext baru tanpa graph | Putar → background → kembali: suara harus kembali **sekali**, tidak menumpuk. Pasang `pageshow` → `resumeFromBackground()` |
| #24 `lastHasBlockB` basi | Tap-to-walk jadi terlalu sempit (tidak bisa masuk Blok B) atau terlalu longgar (tembus pagar) | Uji tap di teras, Blok A Lt.2, Blok B, dan jalan raya sebelum & sesudah beli lahan |
| #8 toast kegagalan aset | Toast muncul berulang tiap NPC gagal (spam) | Batasi sekali per sesi/per model |
| #31 RNG ber-seed | Kalau seed menggantikan `Math.random` di semua tempat, urutan acak berubah → keseimbangan bisa bergeser | Seed hanya untuk mode tes/`?seed=`; default tetap `Math.random` |

### Berisiko — sentuh save atau dua file terbesar

| Temuan | Kenapa berisiko | Aturan main |
| --- | --- | --- |
| #7 `createDefaultUpgrades` (sudah dikerjakan) | Kalau default `true`/overrides salah, semua upgrade bisa gratis atau hilang | Sudah ada test; jangan ubah arti parameter `defaultValue` |
| #3/#13 ekonomi & `settleMonthlyCharges` | Auto-debit memotong **pokok sebelum bunga**; kalau urutannya diubah, saldo & utang pemain lama bergeser | Setiap perubahan urutan = perubahan balancing → jalankan `economySimulation` + ekspor/impor save lama |
| #2 pecah `main.ts` / `KosWorld.ts` | **Tidak ada test** untuk keduanya. Salah pindah satu handler = tombol mati, NPC hilang, atau interaksi rusak | Satu sistem per commit (mis. laundry dulu), uji manual sistem itu, baru lanjut. Jangan pindahkan `animate()` dan interaksi sekaligus |
| #30 pindahkan cek `selftest.ts` ke `tests/` | Cek yang hilang tidak akan ada yang menangkap | Pindahkan **satu cek per commit**; `tests/` harus hijau sebelum `selftest.ts` dihapus |
| #15 `enabled` → satu `setEnabled()` | Modal/cutscene yang lupa memanggilnya bisa membuat pemain tidak bisa bergerak | Ganti per pemanggil, uji setiap modal (Pause, HP, dialog, creator, tour) setelahnya |

### Urutan paling aman kalau mau dikerjakan semua

1. **Tanpa risiko:** #25/#29 (dokumen), #27 (test id), #26 (`@types/node`), #28 (cache tekstur).
2. **Test dulu, baru kode:** #23 audio, #24 walkTarget, batas area → satu helper.
3. **Kecil & terisolasi:** #20 skala teks, #31 RNG ber-seed (opsional, default tetap `Math.random`).
4. **Bertahap & manual:** #15 `setEnabled()`, #30 pindah `selftest`.
5. **Terakhir, satu sistem per commit:** #2 pecah `main.ts`/`KosWorld.ts`.

Kalau salah satu langkah membuat `npm test` merah atau game terasa aneh, `git restore` file itu saja dan
lanjut ke langkah berikutnya — karena tiap langkah berdiri sendiri, tidak ada yang perlu dibongkar bersama.


---

## 10. Dikerjakan sekarang (putaran 7)

Empat perbaikan yang dikerjakan di kode, semuanya kecil dan terpisah:

| Temuan | Perubahan | File |
| --- | --- | --- |
| #23 audio mati permanen | `pagehide` tidak lagi `dispose()` saat `event.persisted` (bfcache); `pageshow` memanggil `resumeFromBackground()`; `dispose()` sekarang mengosongkan `masterGain`, `limiter`, `bgmBus`, `ambienceBus`, `noiseBuf`, node hujan, serta reset waktu BGM — jadi `ensure()` menyusun graph baru kalau dipanggil lagi | `src/main.ts`, `src/audio.ts` |
| #24 `lastHasBlockB` basi | diganti `hasBlockB` yang diisi di **awal** setiap `update(state)`, bukan hanya saat bergerak; `setWalkTarget` memakainya | `src/controls/PlayerControls.ts` |
| #21/#22 batas area ditulis 2× | satu modul murni `walkArea.ts` (`WALK_AREA` + `clampWalkArea`) dipakai `setWalkTarget` **dan** clamp per-frame, dengan test | `src/world/walkArea.ts`, `src/controls/PlayerControls.ts`, `tests/walkArea.test.ts` |
| #27 test ID hanya `main.ts` | test sekarang memindai seluruh `src/**/*.ts` + template UI + `index.html`, bukan hanya `main.ts` | `tests/domIds.test.ts` |
| #25/#29 dokumen | README: "simulasi balance 365 hari", "43 file", `walkArea` di daftar modul; `package.json` `engines` disamakan dengan README (`>=22.18.0`); komentar `dayTick.ts:1` tidak lagi "tanggal 1" | `README.md`, `package.json`, `src/game/dayTick.ts` |

### Yang perlu dicek di browser (saya tidak bisa jalankan test di sini)

1. **Suara**: putar game → tekan Home/lock HP sebentar → kembali → suara & BGM harus hidup lagi **satu kali**
   (tidak dobel, tidak bisu). Kalau dobel, `bgmPausedByVisibility` perlu dijaga saat `pageshow`.
2. **Tap-to-walk**: muat save yang sudah punya Lahan Blok B, **diam di teras**, lalu tap ke arah Blok B →
   Juragan harus berjalan ke titik itu (bukan turun ke jalan).
3. **Mode Tes**: tap ke taman/Blok B **sebelum** membeli lahan → harus tetap mendarat di jalan (z ≈ 6.35), tidak
   menembus pagar.
4. Jalankan `npm test` (sekarang 43 file, termasuk `walkArea` & `domIds` yang diperluas) dan `npm run build`.

### Sisa yang belum dikerjakan

Masih terbuka: #2 (monolit `main.ts`/`KosWorld.ts`), #20 (skala teks `!important`), #31 (RNG ber-seed),
#15 (`enabled` satu pemilik), #8 (toast kegagalan aset), #12 (PBB `% 360`), #26 (`@types/node`), #28 (cache
tekstur & hash model), #30 (pindahkan `selftest.ts`).


---

## 11. Dikerjakan putaran 8

| Temuan | Perubahan | File |
| --- | --- | --- |
| #8 kegagalan aset tak terlihat pemain | `logAssetError` sekarang mengirim event `kos-asset-error`; `main.ts` mendengarkan event itu dan menampilkan toast maksimal sekali per 4 detik (tidak spam saat banyak NPC gagal), di samping tetap masuk `errorLog` | `src/world/KosWorld.ts`, `src/main.ts` |
| #12 PBB `% 360` tak terhubung siklus | PBB diturunkan dari siklus: `day % (BILLING_CYCLE_DAYS * 36) === 1`. Untuk siklus 10 hari hasilnya identik dengan sebelumnya (hari 1, 361, 721, …), jadi semua test tetap sama; kalau siklus diubah, PBB ikut | `src/economyConfig.ts` |
| #29 komentar `dayTick` | `/** False saat bukan hari tagihan …*/`, bukan lagi "tanggal 1" | `src/game/dayTick.ts` |

Catatan: **#26 (`@types/node`)** sengaja belum dikerjakan — menambah dependency tanpa memperbarui
`package-lock.json` akan membuat `npm ci` di CI gagal, dan saya tidak bisa menjalankan `npm install` dari sini.

### Sisa yang masih terbuka

| # | Temuan | Kenapa belum |
| --- | --- | --- |
| 2 | `main.ts` 11.972 & `KosWorld.ts` 12.081 baris | Butuh refactor besar per sistem; risiko regresi hanya bisa dijaga uji manual |
| 20 | Skala teks via `!important` | Perubahan tampilan; harus dicek di HP untuk tiap ukuran teks |
| 31 | RNG ber-seed | Menyentuh 72 titik; harus dipastikan default tetap `Math.random` agar balancing tidak bergeser |
| 15 | `enabled` satu pemilik | Menyentuh 20+ pemanggil modal/cutscene; tiap modal harus diuji |
| 26 | `@types/node` | Perlu `npm install` (lock file) |
| 28 | Tekstur/potret di `APP_CACHE` | Kalau dipindah ke `MODELS_CACHE`, update tekstur tidak akan terdeteksi karena hash hanya dari `models/` — perlu hash aset terpisah dulu |
| 30 | Pindahkan `selftest.ts` ke `tests/` | 300+ baris cek; harus dipindah satu per satu agar tidak ada yang hilang |


---

## 12. Dikerjakan putaran 9 — RNG ber-seed (#31)

| Perubahan | File |
| --- | --- |
| Modul murni `rng.ts`: `createSeededRandom` (mulberry32), `getSeedFromQuery`, `installSeededRandom`, `installSeededRandomFromQuery` | `src/game/rng.ts` |
| `?seed=<angka>` dipasang sekali saat boot, sebelum game dibuat; **tanpa `?seed=` tidak ada yang berubah** (`Math.random` asli tetap dipakai) | `src/main.ts` (bootstrap) |
| Test: determinisme, rentang 0..1, seed berbeda memberi urutan berbeda, parsing query, penggantian sumber acak | `tests/rng.test.ts` |
| README: 44 file test + cara memakai `?seed=123` untuk reproduksi | `README.md` |

Kenapa cara ini dipilih: 72 pemanggilan `Math.random()` di `main.ts` tidak perlu disentuh satu per satu —
seed dipasang di satu titik boot. Semua pemanggilan setelah boot memakai PRNG ber-seed, jadi laporan pemain
("penghuni tiba-tiba keluar", "hujan terus") bisa diulang persis.

Catatan penting:

- `?seed=` **hanya untuk debugging**; jangan dipakai di rilis/pemasangan PWA pemain, karena urutan acak
  menjadi sama setiap sesi (terasa monoton).
- Kalau nanti ingin seed per-save (bukan per-URL), seed bisa disimpan di `GameState` dan dipasang saat
  `loadState()` — belum dikerjakan.

Sisa yang masih terbuka: #2 (monolit), #15 (`enabled` satu pemilik), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`), #28 (cache tekstur), #30 (pindahkan `selftest.ts`).


---

## 13. Dikerjakan putaran 10 — `enabled` kini lewat satu pintu (#15)

| Perubahan | File |
| --- | --- |
| Tambah `setEnabled(enabled)` — satu-satunya jalan mengubah status gerak dari luar kelas; saat dimatikan, `keys` dibersihkan supaya tombol yang masih ditekan tidak membuat Juragan jalan sendiri setelah modal ditutup | `src/controls/PlayerControls.ts` |
| Semua penulisan `this.controls.enabled = …` di `main.ts` (12 × `false`, 17 × `true`) diganti `this.controls.setEnabled(…)` — perilaku sama, hanya jalurnya satu | `src/main.ts` |
| Sisa penulisan langsung hanya di dalam kelas: `startDepartureWalk` (mati saat berjalan keluar) dan `resetToYard` (nyala saat muat/baru) — itu memang state internal | `src/controls/PlayerControls.ts` |

Manfaat praktis: tidak ada lagi file lain yang bisa mematikan gerak tanpa membersihkan tombol, dan satu tempat
untuk menambah log/state machine kalau nanti "tidak bisa gerak" muncul lagi di laporan pemain.

Sisa yang masih terbuka: #2 (monolit `main.ts`/`KosWorld.ts`), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`), #28 (cache tekstur), #30 (pindahkan `selftest.ts`).


---

## 14. Dikerjakan putaran 11 — satu aturan interaksi keluar dari `main.ts` (#2, langkah pertama)

| Perubahan | File |
| --- | --- |
| `isInteractionSkipped(info, state, probe)` — aturan "objek ini boleh dipakai atau tidak" (lift, banner TERIMA KOS, bangku taman, lahan seberang, saklar lampu, warga trotoar, ojol, objek luar saat di dalam kamar) dipindah ke modul murni | `src/game/interactionRules.ts` (baru) |
| `main.ts` tinggal memanggil fungsi itu dengan `state`, `controls.playerPos`, `controls.isSitting`, `carriedPlantKind`, `world.isOjolReadyForPickup()` — 55 baris logika hilang dari kelas | `src/main.ts` |
| Test: 9 skenario (furniture_slot, lift per lantai, banner, bangku/lahan, lampu, warga trotoar, objek luar vs pintu, ojol) | `tests/interactionRules.test.ts` (baru) |

Ini langkah pertama #2 yang aman: satu aturan gameplay keluar dari file 11.900 baris, sekarang bisa diuji
tanpa DOM/THREE, dan perilakunya tetap sama karena pemanggilan meneruskan nilai yang sama.

Temuan sampingan yang ikut dibereskan: logika banner (`bannerUnlocked`, sudah terpasang, ada kamar kosong)
sebelumnya ditulis dua kali di `main.ts` (raycast & prompt); sekarang satu di `interactionRules.ts` dan
`KosWorld` tetap memakai versi tampilan mesh-nya sendiri.

Sisa yang masih terbuka: #2 (sisa `main.ts`/`KosWorld.ts`), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`), #28 (cache tekstur), #30 (pindahkan `selftest.ts`).


---

## 15. Dikerjakan putaran 12 — tekstur & potret punya cache sendiri (#28)

| Perubahan | File |
| --- | --- |
| Cache ketiga `STATIC_CACHE` untuk `/textures/` & `/portraits/`, dipisah dari `APP_CACHE` (bundle kode) dan `MODELS_CACHE` (model 3D) | `public/sw.js` |
| `activate` menyimpan tiga cache (tidak menghapusnya), dan file media diarahkan ke `STATIC_CACHE` | `public/sw.js` |
| Hash terpisah untuk tekstur & potret, jadi: update kode tidak mengunduh ulang media, dan ganti tekstur tidak menghapus cache model 3D | `vite.config.ts` |
| README menjelaskan tiga cache | `README.md` |

Hasilnya: deploy yang hanya mengubah kode tidak lagi mengunduh ulang ±2 MB tekstur & potret; deploy yang hanya
mengganti tekstur juga tidak menghapus ±28 MB cache model.

Catatan sisa untuk #28: hash masih memakai `path:size`, jadi mengganti file dengan **ukuran sama persis** tidak
menaikkan versi cache. Kalau itu sampai terjadi, naikkan nama cache manual (`juragan-kos-static-v2`) sekali.

Sisa yang masih terbuka: #2 (sisa `main.ts`/`KosWorld.ts`), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`), #30 (pindahkan `selftest.ts`).


---

## 16. Dikerjakan putaran 13 — teks petunjuk HUD keluar dari `main.ts` (#2, langkah kedua)

| Perubahan | File |
| --- | --- |
| `computeObjectiveHint(input)` — rantai if/else ±65 baris (paket/kresek dibawa, kabari WA, klaim bab, tamu malam, WiFi rusak, sewa jatuh tempo, calon penyewa, beli kasur, sampah, lampu, panduan Toko/WA/aktivitas, malam, bab, cerita pribadi) dipindah ke modul murni | `src/game/objectiveHint.ts` (baru) |
| `main.ts` tinggal satu pemanggilan (10 argumen) — 75 baris hilang dari kelas | `src/main.ts` (11.929 → 11.855 baris) |
| Test 6 skenario: urutan prioritas paket/kresek/WA, tamu malam & WiFi, sampah, bab aktif, dan pengingat tidur | `tests/objectiveHint.test.ts` (baru) |

Ini bagian kedua #2 yang aman: aturan teks yang dilihat pemain tiap frame sekarang bisa diuji tanpa
DOM/THREE, dan urutan prioritasnya terkunci oleh test (kalau nanti diubah, test akan protes).

Sisa yang masih terbuka: #2 (sisa `main.ts` 11.855 & `KosWorld.ts` 12.080), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`), #30 (pindahkan `selftest.ts`).


---

## 17. Dikerjakan putaran 14 — cek `?selftest=1` akhirnya masuk CI (#30)

| Perubahan | File |
| --- | --- |
| 21 cek logika inti (misi Level 1/3, tier rating, angka ekonomi, ending, beat cerita Level 16–100, negosiasi gaji staf, achievement ending, arc Bayu/Anggita/Fajar/Lintang, cerita staf & alumni) dipindah dari `src/selftest.ts` ke modul murni | `src/game/selfChecks.ts` (baru, memakai import `.ts`) |
| `src/selftest.ts` sekarang tinggal tipis: `runSelfTests()` memanggil `runSelfChecks()` dan `showSelfTestResults()` menampilkan hasil di browser — fitur `?selftest=1` tetap ada | `src/selftest.ts` (339 → 34 baris) |
| Test baru menjalankan **semua** cek itu di CI dan menampilkan nama cek yang gagal | `tests/selfChecks.test.ts` (baru) |

Manfaat: sebelumnya 21 cek ini hanya jalan manual di build yang sedang dibuka, jadi regresi pada cerita/ending/gaji
staf tidak pernah menghalangi deploy. Sekarang CI menjalankannya di setiap push dan pull request.

Sisa yang masih terbuka: #2 (sisa `main.ts` 11.855 & `KosWorld.ts` 12.080), #20 (skala teks `!important`),
#26 (`@types/node` — perlu `npm install`). Catatan: kegagalan CI `7953cf8` sudah diperbaiki di `1ec31ca`
(import `.ts` untuk modul yang dijalankan Node).


---

## 18. Dikerjakan putaran 15 — penjaga ID DOM diperluas, satu listener mati dibuang (#27)

`tests/domIds.test.ts` sekarang memeriksa **semua** `document.getElementById('...')` statis di `src/`
(bukan hanya yang memakai `!`), dan mengenali tiga cara elemen dibuat: markup `id="..."`, `el.id = '...'`,
dan `setAttribute('id', ...)`.

CI langsung menemukan satu bug nyata:

| Temuan | Detail |
| --- | --- |
| `btn-shop` | `main.ts` memasang listener `getElementById('btn-shop')` untuk tombol yang **tidak pernah ada** di `index.html` maupun template — sisa dari topbar lama. Sudah dihapus (5 baris). |
| `btn-exit-photo-mode`, `hud-build-progress`, `hud-tour-backdrop` | Bukan bug: ketiganya dibuat lewat `element.id = '...'`, dan test sekarang mengenali pola itu (sebelumnya hanya `id="..."`). |

Test ini sekarang menutup kelas bug yang paling sering muncul di laporan: tombol/joystick yang diam-diam
tidak terpasang karena `id` berubah, tanpa error apa pun.


---

## 19. Dikerjakan putaran 16 — daftar furnitur tidak lagi ditulis tiga kali (#2, langkah kosWorld)

| Perubahan | File |
| --- | --- |
| `KosWorld.syncState` memakai `ALL_FURNITURE_TYPES` dari `src/game/furniture.ts`, bukan menyalin 13 nama furnitur sendiri | `src/world/KosWorld.ts` (12.080 → 12.066 baris) |
| Test baru memastikan setiap item di `FURNITURE_CATALOG` punya entri di `ALL_FURNITURE_TYPES` **dan** `createEmptyFurniture()` — jadi menambah furnitur baru tanpa mendaftarkannya langsung gagal di CI | `tests/furniture.test.ts` |

Sebelumnya daftar 13 furnitur ada di tiga tempat (`types.ts` union, `ALL_FURNITURE_TYPES`, salinan di `KosWorld`); sekarang
dua tempat (union tipe + konstanta) dan test menjaga keduanya tetap sinkron dengan katalog.



---

## 20. Dikerjakan putaran 17 — waypoint tangga & skybridge dipusatkan (#2)

| Perubahan | File |
| --- | --- |
| Segmen waypoint naik/turun tangga luar dan titik konektor skybridge Blok B dipindah ke helper murni; pilihan rute tetap berada di tiap alur NPC | `src/world/tenantWaypoints.ts`, `src/world/KosWorld.ts` |
| Tes mengunci koordinat/elevasi tiap titik, termasuk elevasi pendekatan khusus calon penghuni | `tests/tenantWaypoints.test.ts` |
| README diperbarui untuk modul baru dan jumlah test | `README.md` |

Refactor ini hanya menyatukan koordinat yang sama. Pilihan lift-vs-tangga, keadaan NPC yang sudah di lantai 2, dan syarat menyeberang ke Blok B tetap ditangani tiap jalur agar perilaku rute tidak berubah.



---

## 21. Dikerjakan putaran 18 — skala teks memakai CSS variable (#20)

| Perubahan | File |
| --- | --- |
| `--ui-text-scale` sekarang menyimpan faktor Kecil/Normal/Besar; aturan font-size memakai `calc()` dengan faktor bersama, bukan angka terpisah untuk tiap preset | `src/style.css` |
| Ditambah utilitas `.ui-text-scaled` untuk teks UI baru, dengan `--ui-text-base-size` sebagai ukuran dasar opsional | `src/style.css` |
| Aturan ukuran font kecil/besar pada HUD, dialog, modal, dan HP Juragan digabung; override `!important` pada teks HP dikurangi | `src/style.css` |

QA visual di HP dilaporkan aman untuk preset Kecil/Besar, termasuk pengecekan modal dan layar HP Juragan.



---

## 22. Dikerjakan putaran 19 — kalkulasi kendaraan jalan diekstrak (#2)

| Perubahan | File |
| --- | --- |
| Kalkulasi kendaraan terdekat, suara kendaraan yang lewat, dan jarak aman menyeberang dipindah ke fungsi murni; metode publik `KosWorld` tetap sebagai wrapper dan nilai ambang tidak berubah | `src/world/roadTraffic.ts`, `src/world/KosWorld.ts` |
| Tes mengunci pemilihan kendaraan, ambang kecepatan/jarak, batas jalan, dan arah kendaraan | `tests/roadTraffic.test.ts` |

Refactor ini hanya memindahkan kalkulasi tanpa mengubah perilaku audio atau aturan menyeberang.



---

## 23. Dikerjakan putaran 20 — detour waypoint kolam diekstrak (#2)

| Perubahan | File |
| --- | --- |
| Kalkulasi crossing area kolam dan titik detour jalur selatan dipindah ke helper murni; `KosWorld` tetap menangani kondisi kolam aktif dan menambahkan waypoint ke rute yang sudah ada | `src/world/pondWaypoints.ts`, `src/world/KosWorld.ts` |
| Tes mengunci rute tanpa detour, crossing kiri-kanan, kanan-kiri, serta detour satu sisi | `tests/pondWaypoints.test.ts` |

Koordinat area kolam, 10 langkah sampling, dan jalur koridor tidak diubah.



---

## 24. Dikerjakan putaran 21 — waypoint dasar keluar kamar dipindah (#2)

| Perubahan | File |
| --- | --- |
| Perakitan koordinat rute keluar kamar lantai 1/2 dipindah ke helper murni; keputusan lift/tangga, visibilitas lift, dan `Math.random()` tetap di `KosWorld` | `src/world/tenantWaypoints.ts`, `src/world/KosWorld.ts` |
| Tes mencakup rute lantai 1 Blok A/B, lantai 2 via lift dengan cabang tujuan, serta tangga Blok A/B | `tests/tenantWaypoints.test.ts` |

Detour kolam dan titik tujuan akhir tetap ditambahkan oleh `KosWorld` setelah rute dasar, tanpa mengubah koordinat.




---

## 25. Dikerjakan putaran 22 — penamaan siklus tagihan & status temuan disinkronkan (#6, #25, #29)

| Perubahan | File |
| --- | --- |
| `isMonthlyBillDay` → `isBillingDay`, `settleMonthlyCharges` → `settleBillingCycle`, `computeMonthlyBills` → `computeBillingCycleBills`; nama tidak lagi menyiratkan bulanan (tagihan tiap 10 hari) | `src/game/dayTick.ts`, `src/economyConfig.ts`, `src/main.ts`, `tests/dayTick.test.ts`, `tests/economy.test.ts`, `tests/economySimulation.test.ts` |
| Komentar `difficulty.ts` ("tanggal 1") dan `dayTick.ts` ("bulanan") mengikuti siklus 10 hari | `src/game/difficulty.ts`, `src/game/dayTick.ts` |
| Jumlah file di `tests/` dikoreksi menjadi 50 | `README.md` |

Perilaku tidak berubah: hanya nama dan komentar. Bunga pinjaman tetap bulanan (`isLoanInterestDay`), dan PBB tetap diturunkan dari `BILLING_CYCLE_DAYS * 36`.

Status beberapa temuan lama yang sudah beres di kode (diperiksa ulang lewat pencarian, belum lewat CI):
- #12 PBB: sudah diturunkan dari siklus (`economyConfig.ts`), tidak lagi `% 360` tetap.
- #15 `enabled`: sudah ada `setEnabled()`; `main.ts` memanggilnya, tidak menulis `controls.enabled` langsung.
- #21/#24 batas area jalan dan `hasBlockB`: satu helper `clampWalkArea`, dan `hasBlockB` disinkron tiap frame (`PlayerControls.ts`).
- #23 audio: `pagehide` menjaga AudioContext saat `persisted`, dan `dispose()` mengosongkan semua node.
- #27 test ID DOM: `domIds.test.ts` memindai seluruh `src/`.
- #28 cache: `STATIC_CACHE` untuk tekstur & potret terpisah (`vite.config.ts`, `public/sw.js`).
- #30 selftest: cek sudah di `src/game/selfChecks.ts` dan dijalankan di CI.

Belum dikerjakan, dengan alasan:
- #2 monolit `main.ts` dan `KosWorld.ts`: butuh refactor bertahap dan uji di HP.
- #20 skala teks: masih ada banyak `!important` di `src/style.css`; perlu QA visual per ukuran teks.
- #5 CSP `'unsafe-inline'`: menghapusnya butuh hash atau nonce untuk script dan style Vite, belum dicoba.
- #11 ESLint/Prettier dan #26 `@types/node`: menambah dependency butuh `npm install` dan memperbarui `package-lock.json`.
- #31 RNG: default sengaja tetap `Math.random()` agar balancing tidak bergeser.
