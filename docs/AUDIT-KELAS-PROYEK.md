# Audit Kelas Seluruh Project — KosKita Simulator

Tanggal audit: sesudah commit `78719e7` (CI `build` + `deploy` lolos).
Metode: inventarisasi semua deklarasi `class` di `src/**/*.ts`, ukuran file dari
pohon project, dan hitung method (`^\s+(private|public|protected)\s+\w+\(`)
untuk dua class terbesar. Target akhir: tidak ada god class; tiap class/modul
punya satu tanggung jawab (SRP), bergantung pada antarmuka host yang kecil
(DIP), dan dikelompokkan sesuai fungsi. Batas praktis yang dipakai audit ini:
file kelas idealnya di bawah ~600 baris dan method-nya satu kelompok fungsi.

## Inventarisasi class (19 class)

### God class — masih harus dipecah

| Class | File | Baris file | Method terhitung | Vonis |
|---|---|---|---|---|
| `JuraganKosGame` | `src/main.ts` | 8.093 | 139 | God class: orkestrasi game loop, semua interaksi, modal, HUD wiring, save/load, laundry/warung tick, WA, story trigger, tidur, dll. Sudah berkurang dari 11.149 baris lewat pola host interface + callback. |
| `KosWorld` | `src/world/KosWorld.ts` | 11.240 | 132 | God class: konstruksi scene, kamar & furnitur, NPC/penghuni/staf/pet/kendaraan, properti usaha, siklus hari/cuaca, elevator, registrasi interactable. Agent lain sudah memecah sisanya ke modul kecil (lihat di bawah). |

### Class yang sudah fokus (SRP baik, pertahankan)

| Class | File | Baris | Tanggung jawab |
|---|---|---|---|
| `NpcDialogueUI` | `src/ui/dialogue/NpcDialogueUI.ts` | 281 | Render dialog RPG saja |
| `JuraganPhoneUI` | `src/ui/phone/JuraganPhoneUI.ts` | 259 | Shell HP; isi tab sudah fungsi terpisah di `phone/*Tab.ts` + `screenActions.ts` |
| `CharacterCreatorUI` | `src/ui/CharacterCreator.ts` | 400 | Pembuat karakter pemain saja; pantau bila tumbuh melewati ~600 baris |
| `PlayerControls` | `src/controls/PlayerControls.ts` | 513 | Gerak/kamera pemain; input sentuh, desktop, kamera, collision, floor guard, gerak pemain (`playerMovement.ts`), auto-align kamera (`cameraAutoAlign.ts`), orbit sinematik, & kamera bebas sudah modul sendiri. Pertahankan. |
| `CloudSystem` | `src/world/clouds.ts` | 71 | Awan saja |
| `NightLampHalos` | `src/world/nightLampHalos.ts` | 49 | Halo lampu malam saja |
| `ConstructionAnimation` | `src/world/constructionAnimation.ts` | 189 | Animasi pembangunan ekspansi saja |
| `FeedbackSystem` | `src/world/feedback.ts` | 88 | Burst feedback saja |
| `InteractionRing` | `src/world/interactionRing.ts` | 53 | Cincin interaksi saja |
| `RainParticles` | `src/world/rainParticles.ts` | 59 | Partikel hujan saja |
| `RainWetness` | `src/world/rainWetness.ts` | 126 | Basah karena hujan saja |
| `QuaterniusCharacterManager` | `src/world/QuaterniusCharacterLoader.ts` | 127 | Muat/cache model karakter saja |
| `BgmPlayer` | `src/audio/bgm.ts` | 158 | BGM saja |
| `AudioCore` | `src/audio/core.ts` | 264 | Inti Web Audio saja |
| `AmbiencePlayer` | `src/audio/ambience.ts` | 297 | Ambience saja |
| `SoundEffects` | `src/audio/effects.ts` | 148 | Efek suara saja |

Catatan SOLID untuk audio: `SoundEngine extends SoundEffects` di
`src/audio/index.ts` — pewarisan dipakai untuk menggabungkan efek ke satu
fasad. Lebih bersih bila fasad mendelegasikan (composition) daripada extends,
supaya tidak melanggar semangat LSP/ISP. Prioritas rendah, kerjakan setelah
dua god class.

## Sisa pekerjaan `JuraganKosGame` (main.ts)

Sudah keluar (pola host interface + callback, teks/perilaku tidak diubah):
modal penghuni, pengaturan, calon penghuni, kasir warung & laundry, panel
laundry, HUD, `advanceToNextDay`, modal warung Bu Dewi, dan interaksi pintu
kamar, lahan/spanduk, sampah/tugas halaman, kios galon-token, WiFi/lampu/
furnitur.

Yang masih di dalam `performInteraction` (urutan eksekusi yang disarankan):

1. `prospective`, `tenant`, `night_guest`, `bed_sleep` → `src/ui/interactions/guestAndTenant.ts`
2. `garden_bench`, `elevator`, `ojol_courier` → `src/ui/interactions/yardAndLift.ts`
3. `side_business`, `laundry_customer`, `laundry_machine`, `laundry_door`,
   `warung_tenda`, `warung_customer` → `src/ui/interactions/businessCounter.ts`
4. `placed_plant`, `pet_cat`, `pet_dog` → `src/ui/interactions/plantsAndPets.ts`
5. `staff_npc`, `rival_somad`, `street_npc` → `src/ui/interactions/npcTalk.ts`

Sesudah itu kelompok besar lain di `main.ts` yang harus dipetakan per method
lalu dikeluarkan dengan pola yang sama:

6. `bindUI` (~600 baris) → `src/ui/bindUI.ts`
7. Sisa method orkestrasi: game loop/tick, tidur, tick laundry & warung,
   helper WA, trigger story/ending, orkestrasi save/load, modal perbaikan
   furnitur, mediasi drama, dialog kunjungan rival, cerita Kang Ujang.
   Tiap kelompok jadi satu modul `src/ui/...` atau `src/game/...` dengan host
   interface kecil; `main.ts` akhirnya tinggal konstruktor, wiring, dan loop.

   Sudah keluar: `bindUI` (kini delegasi tipis ke binding per bagian: HUD, layar
   judul, input dunia), `updateAutoCloseDoors` (`src/ui/autoCloseDoors.ts`), & privasi
   kamar penghuni (`src/ui/tenantRoomPrivacy.ts`: `stepOutOfRoom`, `isTenantPhysicallyInRoom`,
   `requestTenantRoomPermission`, `checkTenantRoomPrivacy`), pemasangan router WiFi
   (`src/ui/routerInstallFx.ts`), animasi pembangunan ekspansi
   (`src/ui/expansionConstructionBanner.ts`), keluhan spontan
   (`src/game/tenant/spontaneousComplaint.ts`), update pemain per frame
   (`src/ui/playerAudioEnergy.ts`), tick jam permainan
   (`src/game/core/gameClockTick.ts`), & event tamu jam malam
   (`src/game/core/nightGuestTick.ts`).

## Sisa pekerjaan `KosWorld`

Sudah keluar ke modul kecil oleh agent lain: `feedback`, `rainWetness`,
`constructionAnimation`, `nightLampHalos`, `interactionRing`, `clouds`,
`rainParticles`, `lighting`, `occlusion`, `tenantRoam`, `tenantWaypoints`,
`tenantModels`, `streetWalkers`, `petMeshes`, `propMeshes`, `signTextures`,
`roadTraffic`, `roomNavigation`, `actorCollision`, `disposeObject`, `questMarkerSystem`, `elevatorBuilder`, `elevatorSystem`, `cheapUpgradesBuilder`, `luxuryFacadeBuilder`, `floor2Builder`, `starterKumuhBuilder`, `layoutFacadeSync`, `ojolCourierSync`, `roomTenantSync`, `colliderFill`, `wallCutaway`, `outdoorSeparation`, `pakRtIntroSystem`, `streetWalkerSwap`, `transientReset`, `buDewiWalkSystem`, `mobilePerfSystem`, `sideBusinessRebuild`, dan
`world/characters/*`.

Sisa di `KosWorld` (132 method) harus dipetakan per method, lalu
dikelompokkan sesuai fungsi. Kandidat kelompok (nama final mengikuti isi
method saat eksekusi):

- konstruksi bangunan & ekspansi (Blok A/B, lantai 2, fasad)
- kamar & penempatan furnitur/pintu/lampu
- aktor: penghuni, staf, pejalan kaki, tamu malam, paket/Ojol
- properti usaha: laundry, warung, kios, kolam, taman
- hewan & kendaraan: kucing, anjing, motor/mobil
- penerapan hari/cuaca/musim ke scene
- registrasi interactable untuk `main.ts`

Pola yang sama seperti `main.ts`: fungsi bebas + host interface kecil,
dipanggil dari `KosWorld` lewat delegasi 1 baris; teks, posisi, dan urutan
tidak diubah. Karena file ini sering disentuh agent lain, tiap langkah
wajib `git fetch` → `git pull` sebelum push.

## File besar bukan class (pantau, bukan god class)

- `src/style.css` — 5.395 baris. CSS global; pecah per fitur bila diubah lagi.
- `src/ui/advanceDay.ts` — 731 baris, satu fungsi `advanceToNextDay` + host.
  SRP-nya satu (ganti hari), tetapi panjang; pecah per fase hari bila disentuh.
- `src/story/arcs.ts` (877), `src/story/story.ts` (765), `src/data/data.ts`
  (828), `src/types.ts` (575) — data/tipe murni, risiko rendah; pecah hanya
  bila ada perubahan besar.
- `src/ui/phone/shopTab.ts` (461), `screenActions.ts` (442),
  `settingsModal.ts` (427), `src/world/stylized.ts` (488),
  `src/world/characters/riggedNpc.ts` (487) — borderline, masih satu fungsi.

## Aturan kerja tiap langkah (sama seperti sebelumnya)

1. Pindah satu kelompok fungsi utuh, teks/harga/urutan tidak diubah.
2. `publish_preview` harus lolos sebelum commit.
3. Commit rapi, lalu `git fetch` → `git pull` (agent lain sering push),
   build ulang bila ada merge, `git push`, cek CI sampai selesai.
4. Bahasa laporan: Bahasa Indonesia saja.
