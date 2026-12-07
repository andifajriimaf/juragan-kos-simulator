# Review: juragan-kos-simulator

Dicatat: ini bukan Ruby gem, tapi web app TypeScript (Vite + Three.js, PWA). Review di bawah berlaku untuk kode game-nya.
Cakupan: `index.html`, `public/` (sw.js, manifest, ikon), `src/` (main.ts, KosWorld.ts, UI, audio, data, story, config), CI/CD.
Tidak dijalankan: `npm run build` / `npm test` (tidak ada shell di sini), jadi status `tsc --noEmit` belum saya verifikasi.
Publish preview juga belum bisa: ditolak di gerbang ukuran (di atas 100 MB), jadi Run di preview baru jalan setelah aset dikecilkan.
Review ini catatan saja — tidak ada file yang saya ubah, hapus, atau commit.

## Ringkasan

Secara umum sehat: TypeScript `strict`, gameplay jelas, optimasi mobile dipikirkan, audio prosedural tanpa aset.
Masalah utamanya bukan gameplay, tapi **keamanan input yang diimpor, mode tes yang permanen, bobot aset ±120 MB, dan beberapa kode/aset mati**. Sisa temuan lintas-file kecil-kecil.

Prioritas: P0 = 2 (XSS lewat save import, Mode Tes tidak bisa dimatikan), P1 = 3 (bobot aset & aset mati, service worker senyap, Mode Foto tidak bersih), P2 = sisanya.

## Status setelah commit 4c4430d (re-review)

Build: `publish_preview` berhasil — `tsc --noEmit` + `vite build` lolos dan ukuran situs sudah di bawah batas 100 MB.

Sudah beres: XSS nama kos/pemain/penghuni + isi WA (`escHtml` di `JuraganPhoneUI.ts:11` dan `main.ts:1056`, dipakai juga di `:676, 690-706`, plus sanitasi import), Mode Tes tidak menimpa save, ±31 MB aset mati + 1.500 baris kode mati dibuang (`HumanCharacter`, `IbuKosCharacter`, `RealisticCharacterLoader`, `createAnimeIbuKos`, 103 baris CSS rotate), SW `catch` + v74, Mode Foto lewat `body.photo-mode`, bayangan desktop `autoUpdate=false` + `consumeShadowDirty()`, mobil `MeshStandardMaterial` di HP, tekstur 512 + aniso, awan `InstancedMesh`, salju sprite, hujan 1150/650 + `hujan_ekstrem`, blur HUD dimatikan di HP, master limiter + bus BGM/ambience + lookahead 25 ms + ducking + pan + thunder crack + footstep dari kecepatan, `carryBlend`/`umbrellaBlend`, head look-at, `forceContextLoss()`, ikon iOS PNG 180×180 + manifest 192/512 PNG, CI `npm ci` + node 22 + cache npm, auto-landscape ala ML dengan mapping klik/joystick/look yang sudah dikoreksi, tombol Tidur dikunci <21:00 tapi tetap bisa saat Energi 0 (tidak soft-lock), ID pesan WA pakai `waMsgSeq`, raycast nol-alokasi (scratch Vector2/Vector3/array), anti-stuck NPC diganti detour halus.

Masih terbuka:
- **Mode Tes**: `main.ts` masih memberi toast "Progres disimpan" padahal `flushSaveNow()` sengaja tidak menulis; tidak ada cara mematikan mode tes selain import save.
- **Auto-landscape vs ukuran UI**: `#modal-box { max-height: 86vh }` (`style.css:791`) dan `92vh` (`:1176`) memakai `vh` dari viewport portrait, sedangkan tinggi layar setelah body dirotasi = `100vw` (mis. 92vh ≈ 776px vs layar 390px). Modal Settings/Panduan/Review bisa lebih tinggi dari layar dan tombol tutup keluar dari pandangan. Tambah `body.auto-landscape-rotated #modal-box { max-height: 92vw; }` atau pakai `min(92vh, 92vw)`.
- **Boot loader masih palsu** (`index.html:28-37`): progres acak 8–14% sampai 92%, tidak terkait pemuatan model. Sambungkan ke `THREE.LoadingManager` atau hapus.
- **Zoom halaman aktif lagi** (`index.html:5`): pinch di area HUD (bukan canvas) men-zoom halaman dan menggeser stage; canvas aman karena `touchAction = 'none'`.
- **Auto-landscape di iPad**: `isMobileDevice` mencakup tablet (pointer coarse), jadi iPad portrait ikut diputar 90°; batasi ke layar kecil.
- **P2 lain**: `saveVersion` belum ada, `chapterCheckpointJson` masih menyalin seluruh state, CI belum punya job PR/test, `hmr: false`, tidak ada `window.onerror`, FOV kamera 62, renderer dialog tidak di-dispose.
- **Animasi**: `walkAction.setEffectiveTimeScale(1.12)` di jalur lama (`QuaterniusCharacterLoader.ts:1791`) masih konstan; randomisasi fase idle baru ada di jalur lama (`:1785`), belum di rig `createAsync`.

## P0 — Perlu diperbaiki dulu

### 1. Stored XSS lewat file save yang diimpor (`kosName` / nama karakter)

`kosName` diisi pemain (`CharacterCreator.ts:141`, maksimal 18 karakter) lalu ditanam ke HTML **tanpa escaping**:

- `src/main.ts:4799` — `value="${this.state.kosName || 'Kos Berkah'}"` (konteks atribut)
- `src/ui/JuraganPhoneUI.ts:272` — `<div class="phone-hero-kos">${st.kosName || 'Kos Berkah'}</div>`
- `src/ui/JuraganPhoneUI.ts:470` — sama, di layar Rival

Import save (`src/main.ts:4968-4976`) hanya `JSON.parse` lalu `localStorage.setItem`, tanpa validasi isi. Jadi file `.json` dari orang lain berisi
`"kosName": "<img src=x onerror=...>"` akan menjalankan script di origin game setelah dimuat. Ini hanya single-player, tapi lewat origin yang sama artinya script bisa membaca `localStorage` (seluruh save, preferensi), mengganti UI jadi "login", dan menetap setelah reload.

Perbaikan: satu helper `esc()` (escape `& < > " '`) dipakai di semua template, atau isi lewat `textContent`. Di `CharacterCreator.ts:209` hanya `"` yang di-escape, itu pun satu tempat. Sekalian validasi di jalur import: `kosName`/nama pemain = string, panjang ≤ 18, buang karakter kontrol.

### 2. Mode Tes permanen & menimpa save yang ada

`btn-sandbox-start` (`src/main.ts:1690-1698`) memanggil `unlockAllForTesting()` → `testMode = true`, uang Rp 50.000.000, semua upgrade/room dibuka (`src/main.ts:4970-5014`). Nilai ini **ikut tersimpan** (`src/main.ts:326`), dan di seluruh repo tidak ada satu pun tempat yang mengeset `testMode = false`.

Akibatnya, kalau pemain menekan "Mode Tes" padahal punya save asli, ekonomi jadi gratis selamanya; satu-satunya jalan kembali adalah "Mulai Baru", yang menghapus progres. Untuk demo/QA ini sangat mudah salah tekan.

Perbaikan: jangan persist `testMode` (set `false` saat `loadState`), atau tanya konfirmasi sebelum menimpa save yang ada, atau sediakan tombol mematikan mode tes.

## P1 — Berikutnya

### 3. Bobot aset ±120 MB, ada ±15 MB yang mati

`public/` ±120 MB. Isi terbesar: `models/smooth/` ≈ 50 MB, `models/chars/` ≈ 27 MB, `models/` root ≈ 25 MB, `props/` ≈ 13 MB. Semua ini masuk riwayat git tanpa LFS, jadi clone repo ikut berat.

Yang bisa dibuang tanpa mengubah game (±14,6 MB, semua tanpa satu pun referensi di kode):

- `src/world/HumanCharacter.ts` (467 baris), `src/world/IbuKosCharacter.ts` (223), `src/world/RealisticCharacterLoader.ts` (268) — tidak diimpor siapa pun.
- `models/Michelle.glb` (3,1 MB) + `models/Soldier.glb` (2,1 MB) — hanya dipakai loader di atas.
- `chars/Farmer.fbx`, `Punk.fbx`, `Beach.fbx`, dan 4 `Smooth_Male_*.fbx` (±9,4 MB) — tidak ada di mapping `QuaterniusCharacterLoader.ts:78-88`.

Perbaikan lain: konversi FBX ke GLB + Draco, kompres tekstur ke WebP, `props/ramen.glb` 7,2 MB untuk satu prop (dipakai di `KosWorld.ts:5937`), dan pertimbangkan load per-area (bukan semuanya sekali). Kalau aset tetap besar, pindahkan ke Git LFS — perlu rewrite history untuk benar-benar mengecilkan repo. Menghapus file di commit baru tidak mengecilkan clone lama, karena aset masih ada di riwayat git.

### 4. Service worker bisa gagal tanpa jejak, dan tidak ada batas cache

- `public/sw.js:6`: `cache.addAll(CORE_ASSETS)` — kalau satu saja dari 4 URL gagal (mis. ikon belum terdeploy), install reject, service worker tidak pernah terpasang. Pendaftarannya di `index.html:38-40` di-`catch` kosong, jadi pemain tidak tahu game tidak akan offline.
- `public/sw.js:39,71`: `caches.open(...).put(...)` tidak di-`await`/`catch`. Dengan ±120 MB model, `QuotaExceededError` jadi rejection yang tak tertangani → sebagian aset tidak ter-cache, diam-diam.
- Nama cache `juragan-kos-v65` harus di-bump manual tiap rilis; lupa bump = aset lama tetap dipakai. Lebih aman injeksi hash build ke nama cache.
- Belum ada batas ukuran/total cache; iOS bisa mengusir cache karena kuota.

Perbaikan: `.catch` + `console.warn` di tiap `put`, tambahkan versi otomatis, dan pertimbangkan `event.waitUntil` untuk penulisan cache.

### 5. "Mode Foto" tidak menyembunyikan HUD yang sebenarnya

`src/main.ts:2519` menyembunyikan `['hud-topbar', 'hud-bottom', 'hud-action-wrap', 'mobile-controls', 'hud-quest-card', 'hud-phone-btn']`, tapi di `index.html` hanya `hud-topbar` yang ada. Nama lainnya sudah berganti (`hud-objective`, `touch-controls`, `hud-dock`, `interact-prompt`, `btn-phone`). Jadi screenshot "Mode Foto" masih memuat pil misi, joystick, tombol dock, dan prompt interaksi.

Perbaikan: sembunyikan `hud-objective`, `hud-dock`, `touch-controls`, `btn-phone`, `interact-prompt`, `desktop-hints` — atau lebih tahan lama, satu kelas CSS `body.photo-mode` yang menyembunyikan semua HUD.

## P2 — Kualitas, UX, CI

6. **Boot loader palsu** (`index.html:22-52`): progres naik acak 8-14% sampai 92%, tidak terkait pemuatan model (di kode tidak ada `LoadingManager`). Di 4G pertama kali, bar bisa diam lama di 92%. Sambungkan ke `THREE.LoadingManager.onProgress`, atau hapus bar-nya.
7. **Ikon iOS**: `apple-touch-icon` menunjuk SVG (`index.html:11`); iOS mengabaikannya, jadi ikon "Add to Home Screen" jadi screenshot. Butuh PNG 180×180. Di manifest, ikon tunggal `"purpose": "any maskable"` (`public/manifest.json:11-16`) akan terpotong di adaptive icon Android karena kontennya penuh sampai tepi (kurang safe zone ±20%).
8. **Dua overlay "putar HP"**: `#rotate-overlay` (`index.html:179`, `z-index: 90`, bisa di-dismiss) selalu tertutup `#rotate-landscape-overlay` (`index.html:336`, `z-index: 100000`, tidak bisa di-dismiss, `style.css:3469`). Tombol "Tetap Main Portrait" tidak pernah bisa diklik, dan status dismiss tidak tersimpan. Hapus salah satu; CSS `.dismissed` ikut mati.
9. **Save tanpa versi**: `GameState` (`src/types.ts:361-438`) tidak punya field versi; migrasi di `loadState()` mengandalkan default `??`. Untuk jangka panjang tambahkan `saveVersion` dan migrasi bertahap, supaya field yang dihapus nanti tidak ambigu dengan save lama.
10. **`chapterCheckpointJson`** (`src/main.ts:7503-7505`) menyimpan salinan JSON **seluruh state** di dalam state → ukuran save ±2×, dan tiap checkpoint menyerialkan seluruh game. Cukup simpan `day`/`timeOfDay` + jumlah uang/rating.
11. **Gagal simpan tidak dilaporkan**: `flushSaveNow()` (`src/main.ts:1053-1070`) menelan error kuota, sementara UI bilang "tersimpan otomatis". Beri toast peringatan saat `setItem` gagal.
12. **Import save divalidasi terlalu lemah** (`src/main.ts:4886-4890`): `typeof money === 'number'` meloloskan `1e999` → `Infinity`, nilai negatif, `day` ekstrem, id kamar duplikat. Tambahkan validator rentang sebelum `setItem`.
13. **CI**: `.github/workflows/deploy-pages.yml:26` pakai `npm install`, bukan `npm ci` (lockfile ada, jadi reproducibilitas hilang); tidak ada cache npm; `node-version: 20` (`:24`) sebaiknya dipin ke `22` supaya aman untuk Vite 8. Tidak ada job `pull_request` untuk build-check, tidak ada test/lint sama sekali, dan deploy langsung dari `main` tanpa gerbang.
14. **DX**: `vite.config.ts:9` `hmr: false` mematikan hot reload saat `npm run dev`; `allowedHosts: true` hanya untuk dev, tapi membuka dev server ke Host header apa pun.
15. **Tanpa penanganan error global**: satu exception di frame loop = canvas beku tanpa pesan. Tambahkan `window.onerror` / `unhandledrejection` → toast "muat ulang" (atau kirim ke endpoint kecil).
16. **Kelas raksasa**: `src/main.ts` 10.393 baris (`JuraganKosGame`) dan `src/world/KosWorld.ts` 10.367 baris (`KosWorld`), plus `style.css` 3.522 baris. Ini yang paling menghambat review, merge, dan pemahaman. Pisahkan bertahap yang paling gampang dipindah dulu: save/load & migrasi → `src/save.ts`, HUD/tour → `ui/Hud.ts`, minigame → `ui/Minigames.ts`, cutscene/dialog → `story/`.
17. **`index.html`** memakai `onclick` inline (`:184`) dan `user-scalable=no` (`:5`) yang memblokir zoom (teks dialog RPG jadi tidak bisa diperbesar).

## Yang sudah bagus (pertahankan)

- TypeScript `strict`, hampir tanpa `any`/`@ts-ignore`/`TODO`/`debugger`; hanya 6 `console.*` di seluruh `src/`.
- Frame pacing mobile (idle 45 ms, jalan 33 ms, UI 125 ms) + pause saat tab disembunyikan (`main.ts:9899-9922`) dan cap 20 FPS untuk potret dialog 3D.
- Save di-debounce 220 ms dan di-flush pada `pagehide` + `visibilitychange` — aman untuk iOS.
- Audio sepenuhnya prosedural (WebAudio), nol aset audio, volume per-kanal tersimpan.
- Balancing ekonomi dikumpulkan di `economyConfig.ts`, cerita data-driven di `story.ts`, migrasi save ditulis eksplisit dan berlapis default.
- HUD memakai `env(safe-area-inset-*)` dan `pointer-events` yang rapi; manifest `display: standalone`, `orientation: landscape` sesuai game.
- `manualChunks` memisahkan Three agar bundle utama ringan.

## Urutan kerja yang saya sarankan

1. `esc()` untuk semua interpolasi nama (P0-1).
2. Jangan persist `testMode`; konfirmasi sebelum menimpa save (P0-2).
3. Hapus 3 modul + ±15 MB aset mati, lalu kompres aset (P1-3).
4. Perbaiki `sw.js` (`catch`, versi otomatis) dan daftar HUD Mode Foto (P1-4/5).
5. Baru refactor `main.ts`/`KosWorld.ts` jadi modul + pasang test kecil (save/load, ekonomi) di CI.


## Review lanjutan: Visual, Audio, Animasi

### Visual

Yang sudah tepat: ACES + `SRGBColorSpace` + exposure 1.12 (`main.ts:904-906`), DPR dibatasi 1,35/1,5 di HP dan 2,0 di desktop (`main.ts:892-897`), bayangan dimatikan total di HP (`main.ts:902`) dan diganti bayangan kontak per karakter (`QuaterniusCharacterLoader.ts:124`, radius 0,44, opasitas 0,24), langit shader + fog + lampu jadwal 24 jam yang diinterpolasi (`KosWorld.ts:10245-10330`), preset Ringan yang hanya membuang walker/traffic (`KosWorld.ts:657-664`), PMREM dimatikan di Android (`main.ts:948`).

1. **Bayangan desktop dirender tiap frame.** `sunLight.shadow.mapSize` 2048² (`KosWorld.ts:581`) dengan `shadowMap` default auto-update, padahal pencahayaan hanya diperbarui tiap 0,015 jam (`KosWorld.ts:10246`) dan dunia statis. Ini biaya terbesar di desktop. Set `shadowMap.autoUpdate = false`, lalu `needsUpdate = true` di `updateDayNightLighting()`; karakter sudah punya bayangan kontak sendiri.
2. **`MeshPhysicalMaterial` + clearcoat untuk semua mobil** (`KosWorld.ts:7039-7053`): shader paling berat, dipakai berlapis (cat, kaca, krom). Di HP pakai `MeshStandardMaterial`; clearcoat hanya desktop. Catatan: di Android `scene.environment` tidak dibuat, jadi mobil sudah tampak datar tanpa refleksi.
3. **Glow tanpa bloom.** Emissive lampu teras 2,1 dan jendela 0,68 (`KosWorld.ts:10300-10311`) ditonemap ACES tanpa post-processing → terlihat putih keras, bukan hangat. Turunkan emissive + sprite halo, atau bloom selektif tipis khusus desktop.
4. **Tiga konteks WebGL.** Utama + `NpcDialogueUI` (dibuat di constructor, `NpcDialogueUI.ts:58`, tidak pernah di-dispose) + `CharacterCreator` (`CharacterCreator.ts:16`, punya `preserveDrawingBuffer: true` yang memaksa salinan buffer tiap frame). Bagikan satu renderer atau dispose saat overlay ditutup.
5. **Tekstur prosedural 128–256 px, `anisotropy` tetap 4** (`stylized.ts:15-21`): lantai dan jalan terlihat lembut/berpola saat kamera dekat. Naikkan tekstur utama ke 512 dan pakai `Math.min(4, maxAnisotropy)`.
6. **Hujan 650 garis saja dan tidak berubah saat "Hujan Deras"** (`KosWorld.ts:7006`), tanpa percikan di tanah. Naikkan ±1.200 untuk desktop, tambah pool sprite percikan.
7. **Awan 8 grup × 4 bola (32 mesh)** (`KosWorld.ts:4393-4410`) — bisa `InstancedMesh`, dan `castShadow` dimatikan (sudah).
8. **FOV 62 dan `far` 220** (`main.ts:931-935`): di layar HP landscape FOV 62 agak lebar (distorsi tepi); 50–55 terasa lebih rapi untuk diorama.
9. **`backdrop-filter: blur(8px)` pada blok HUD di atas canvas WebGL** (`style.css:58-66`): biaya komposit tiap frame di iOS; pada preset Ringan ganti ke rgba solid.
10. **Salju `PointsMaterial` size 0,19** (`KosWorld.ts:7539`) — terlihat seperti bintik bila DPR tinggi; pakai tekstur sprite lembut + ukuran acak.

### Audio

Yang sudah tepat: seluruh suara prosedural (tanpa satu pun file audio), BGM 4 mood (pagi/sore/malam/hujan) dengan pad + bass + melodi pentatonik, burung dengan FM asli (`audio.ts:355-400`), hujan sebagai loop dengan filter, ambience per jam (jangkrik, kentongan, bakso), footstep per-permukaan (ubin/rumput/aspal, `audio.ts:450-460`), plus volume per kanal yang disimpan.

1. **Tidak ada master bus/limiter.** Setiap node langsung ke `ctx.destination` (`audio.ts:146, 177, 211`). Footstep + BGM + hujan + thunder yang tumpang tindih bisa pecah di speaker HP. Tambah `masterGain → DynamicsCompressorNode → destination` dan salurkan semua suara lewat situ.
2. **BGM dijadwalkan dengan `setInterval(..., 680)`** (`audio.ts:352`). Timer JS tidak presisi; saat main loop berat (HP), ketukan geser dan terasa rusak. Ganti ke pola lookahead: timer 25 ms yang menjadwalkan nada 150 ms ke depan berdasarkan `ctx.currentTime`.
3. **Ambience hujan masuk bus BGM** (`audio.ts:182-196`, `playBirdChirp` juga diblok `settings.bgm <= 0.01` di `audio.ts:357`). Kalau pemain mematikan volume musik, hujan, burung, dan jangkrik ikut hilang. Beri bus ambience sendiri atau arahkan ke bus SFX.
4. **Thunder nyaris tidak terdengar di speaker HP.** `noiseBurst(1.9, 0.24, 'lowpass', 145, ...)` + sine 62 Hz (`audio.ts:445-448`); speaker ponsel memotong di bawah ±250–300 Hz. Tambah lapisan crack 1–3 kHz yang pendek, baru rumble rendah.
5. **Footstep tetap 0,34 s** (`audio.ts:248`), tidak mengikuti kecepatan jalan maupun `timeSpeed` 1×/2×/3×. Hitung interval dari kecepatan, atau beri variasi ±10%.
6. **Tanpa spatialisasi.** Semua suara mono di tengah; burung, kentongan, dan bakso tidak punya arah. `StereoPannerNode` dari posisi dunia (±0,6) sudah cukup untuk efek besar.
7. **Tanpa atenuasi jarak** untuk ambience jalan; kedengarannya sama dekatnya dari halaman belakang.
8. **Tidak ada ducking**: saat dialog/modal, BGM tetap penuh. Turunkan BGM 6 dB saat dialog terbuka (2 baris).

### Animasi

Yang sudah tepat: pencarian bone lintas-rig (Mixamo/Blender/Quaternius, `QuaterniusCharacterLoader.ts:498-510`), clip native diutamakan, blending bobot kontinu Idle↔Walk↔Sit (bukan crossfade putus-putus, `:1959-1981`), reset pose sebelum `mixer.update` agar rotasi tidak menumpuk (`:1983-1988`), penanaman kaki di tanah (`:575-589`), pose duduk/carry/umbrella prosedural, walker jauh di-throttle dan walker tersembunyi dilewati (`KosWorld.ts:10078, 10121-10127`), potret 3D dibatasi 20 FPS (`NpcDialogueUI.ts:195`).

1. **Kaki selip (foot sliding).** `walkAction.setEffectiveTimeScale(1.12)` konstan (`QuaterniusCharacterLoader.ts:1720`), padahal kecepatan NPC berbeda (dua lajur trotoar, penghuni, ojol). Hitung `timeScale = kecepatan / panjang langkah` per rig.
2. **Satu clip idle selamanya** → terlihat robot. Cukup `idleAction.time = Math.random() * idleClip.duration` per NPC, plus geseran berat badan kecil; efeknya besar.
3. **Pose carry/umbrella/sit diterapkan langsung tanpa blending** (`:2021-2029`), jadi lengan "pop" saat memungut/membuka payung. Buat `carryBlend`/`umbrellaBlend` yang dihaluskan seperti `sitBlend`.
4. **Penghuni di dalam kamar tetap dianimasikan walau tak terlihat** (`KosWorld.ts:9401, 9429`). Culling berdasarkan visibilitas kamar/jarak, seperti walker.
5. **`Modular_Animations.fbx` 7,3 MB di-parse tiap muat** hanya untuk mengambil beberapa clip. Bak ke JSON (`AnimationClip.toJSON`, ±100–200 KB) atau GLB terpisah — memangkas waktu muat dan ukuran.
6. **13 GLB `smooth/*` (3–4 MB masing-masing) menyimpan clip dan tekstur yang tidak dipakai.** Buang clip selain Idle/Walk/Sit dan tekstur tak terpakai → bisa memotong 30–50%.
7. **Tidak ada head look-at.** NPC menatap lurus walau Juragan bicara di dekatnya; look-at kepala/badan dengan sudut dibatasi (±35°) pada 2 bone sangat murah dan paling terasa "hidup".
8. **Tidak ada animasi lari**; clip walk hanya dipercepat 1,12×, jadi ojol/lari akan terlihat seperti jalan cepat.
9. **Fade 0,22 s konstan** untuk semua transisi; duduk (panggul naik 0,2 m, `:1972`) lebih nyaman di 0,35–0,45 s.

Urutan perbaikan visual/audio/animasi yang saya sarankan: (1) master bus audio + thunder crack, (2) bayangan desktop auto-update, (3) `MeshPhysicalMaterial` khusus desktop, (4) footstep dari kecepatan + waktu `timeScale` walk, (5) head look-at + carryBlend, (6) bake clip animasi ke JSON, (7) bloom desktop + hujan lebih rapat.


## Ronde 3 — status setelah commit e881594: kelima temuan beres

Build preview lolos lagi. Verifikasi:

1. ✅ **Soft-lock prolog Pak RT.** `#rpg-dialogue-close` dan `#modal-close` disembunyikan lewat `body.cutscene-locked` (`style.css:3517-3520`) dan `NpcDialogueUI.ts:89` menolak menutup selama `cutscene-locked`. Satu-satunya jalan keluar tetap tombol pilihan/konfirmasi, jadi tidak bisa lagi nyangkut di prolog.
2. ✅ **Compact HUD auto-landscape.** Rule ber-scope `body.auto-landscape-rotated` ditambahkan (`style.css:3502-3559`) untuk clock/stat/money, `#hud-objective`, `.dock-btn`, dan `#desktop-hints`.
3. ✅ **`visualViewport` scroll.** Listener `scroll` ditambahkan (`main.ts:1085`), jadi `offsetTop`/`offsetLeft` tidak basi lagi saat stage bergeser.
4. ✅ **Pinch di HUD.** `touch-action: none` untuk HUD/title (`style.css:3492-3500`), bukan lagi `manipulation`.
5. ✅ **Stok awal kios.** `galonStock: 3` + `tokenQuota: 3` di `createInitialState()` (`main.ts:197-198`), plus fallback 2 untuk save lama (`:2966-2967`).
6. ✅ **`loadAnimeIbuKos`/`createAnimeIbuKos`** sudah tidak ada lagi di `QuaterniusCharacterLoader.ts` (tidak ada referensi `ibu_kos_anime.glb`).

Sisa P2 lama yang belum disentuh (tidak memblokir main): boot loader masih progres acak (`index.html:28-37`), `saveVersion` belum ada, `chapterCheckpointJson` masih menyalin seluruh state, toast "Progres disimpan" di Mode Tes (`main.ts:1903`), CI belum punya job PR/test, `hmr: false` (`vite.config.ts:9`), tidak ada `window.onerror`, FOV kamera 62, renderer dialog tidak di-dispose.

