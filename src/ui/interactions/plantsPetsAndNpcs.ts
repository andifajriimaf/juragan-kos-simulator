import { openCatCare } from '../modals/catCare.ts';
import { shareCatMeal } from '../../game/core/visitingCat.ts';
// Interaksi tanaman hias, peliharaan, staf, rival, dan warga trotoar:
// angkat tanaman ke stok gudang, elus kucing/pug, obrolan Kang Ujang & rival
// Somad, serta promosi kos + bantu warga jalan. Dipindah dari
// `performInteraction` di `main.ts` supaya tiap kelompok interaksi punya modul
// sendiri; semua teks, syarat harian, & efeknya tidak diubah.

import * as THREE from 'three';
import type { GameState, InteractableInfo, MarketShopId } from '../../types.ts';
import { formatRp as formatRupiah, FURNITURE_CATALOG, roomHasBed } from '../../data/data.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import {
  getMarketSellerBuyLabel,
  getMarketSellerBuySublabel,
  getMarketSellerGreeting,
} from '../../game/sideZone/marketSellerTalk.ts';
import { formatHeartMeter, getNpcAffinity, type VillageNpcId } from '../../story/friendship.ts';
import {
  computePreventiveMaintenanceCost,
  getPreventiveMaintenanceDaysLeft,
  runWeeklyPreventiveMaintenance,
} from '../../game/core/preventiveMaintenance.ts';
import {
  evaluateAccreditationScore,
  getAccreditationTierInfo,
  getDaysUntilNextInspection,
} from '../../game/core/accreditation.ts';
import { playActionJuice } from '../hud/actionJuice.ts';
import type { DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';
import { applyNpcModelToPortrait } from '../dialogue/rpgDialogueLauncher.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Bagian `JuraganKosGame` yang dipakai interaksi tanaman, hewan, & warga. */
export interface PlantsPetsAndNpcsHost {
  currentState(): GameState;
  /** Tanaman yang sedang diangkat Juragan (kalau ada). */
  carriedPlantKind(): 'bonsai' | 'maple' | null;
  startCarryingPlant(kind: 'bonsai' | 'maple'): void;
  playPlayerGesture(gesture: 'wave' | 'repair' | 'celebrate' | 'pet', duration?: number): void;
  triggerPetHappy(kind: 'cat' | 'dog'): void;
  spawnPlayerFeedback(kind: 'sparkle'): void;
  playStaffGesture(gesture: 'nod', duration?: number): void;
  spawnFeedbackBurst(position: THREE.Vector3, kind: 'heart'): void;
  openCatMenu(title: string, html: string): void;
  feedPetCat(): void;
  inviteVisitingCat(): void;
  petCatPos(): THREE.Vector3 | null;
  petDogPos(): THREE.Vector3 | null;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  save(): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  openKangUjangStoryEpisode(ep: number): void;
  openMbakRiniStoryEpisode(ep: number): void;
  openPakRtStoryEpisode(ep: number): void;
  openNpcGiftDialogue(npcId: VillageNpcId): void;
  openRivalSomadVisitDialogue(): void;
  /** Buka dagangan toko Pasar RT 04 tempat NPC penjual ini menjaga. */
  openMarketShop(shop: MarketShopId): void;
  setTalkingStreetNpc(id: string): void;
  hasGreetedStreetNpc(id: string): boolean;
  markGreetedStreetNpc(id: string): void;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  portraitForStreetNpc(name: string): DialogueOpenConfig['portrait'];
  setProspectiveSpawnTimer(seconds: number): void;
  setStreetDealDay(day: number): void;
  setStreetHelpDay(day: number): void;
  setStreetHelpCount(count: number): void;
}

/** Tanaman hias di halaman: angkat ke stok gudang untuk dipindah lokasi. */
export function performPlacedPlantInteraction(host: PlantsPetsAndNpcsHost, target: InteractableInfo): void {
  if (host.carriedPlantKind()) {
    host.toast('Taruh dulu tanaman yang sedang kamu bawa!', 'warn');
    return;
  }
  const st = host.currentState();
  const plantId = target.id.replace(/^plant_/, '');
  const list = st.customPlants || [];
  const idx = list.findIndex((p) => p.id === plantId);
  if (idx < 0) return;
  const pName = list[idx].kind === 'maple' ? 'Japanese Maple' : 'Pohon Bonsai';
  // Tanaman hias yang belum disiram hari ini: tombol "Siram" menyiram dulu, bukan mengangkat.
  if (list[idx].wateredDay !== st.day) {
    list[idx].wateredDay = st.day;
    sfx.playWaterPlant();
    host.playPlayerGesture('repair', 0.9);
    host.spawnPlayerFeedback('sparkle');
    host.syncAndSave();
    host.toast(`💧 ${pName} disiram segar! Daunnya makin hijau & rimbun.`);
    return;
  }
  const [removed] = list.splice(idx, 1);
  if (!st.plantStock) st.plantStock = { bonsai: 0, maple: 0 };
  st.plantStock[removed.kind] = (st.plantStock[removed.kind] || 0) + 1;
  sfx.playClick();
  host.playPlayerGesture('repair', 0.6);
  host.syncAndSave();
  host.startCarryingPlant(removed.kind);
  host.toast(`${pName} diangkat! Jalan ke lokasi baru lalu klik "Taruh di Sini".`);
}

/** Kucing peliharaan: elus sekali sehari (+Rating & energi). */
export function performPetCatInteraction(host: PlantsPetsAndNpcsHost): void {
  const st = host.currentState();
  if (st.hasPetCat) return openCatCare(host, () => petCat(host));
  const meal = shareCatMeal(st);
  if (meal === 'away') return;
  if (meal === 'invite') return host.inviteVisitingCat();
  if (meal === 'fed') {
    host.syncAndSave();
    if (st.catVisits?.meals === 3) host.inviteVisitingCat();
    else host.toast(st.catVisits?.meals === 1
      ? 'Oyen mencicipi makanannya pelan-pelan. Besok sore mampir lagi, ya! (1/3)'
      : 'Oyen mulai manja. Satu kali makan lagi, yuk! (2/3)');
  } else host.toast('Oyen sudah kenyang. Besok sore main lagi, ya!');
  catFeedback(host);
}

function catFeedback(host: PlantsPetsAndNpcsHost) {
  host.playPlayerGesture('pet', 1.45);
  host.triggerPetHappy('cat');
  const catPos = host.petCatPos();
  if (catPos) {
    catPos.y += 0.5;
    host.spawnFeedbackBurst(catPos, 'heart');
  }
  sfx.playCatPurr();
}

function petCat(host: PlantsPetsAndNpcsHost) {
  const st = host.currentState();
  catFeedback(host);
  const catName = st.petCatName || 'Kucing';
  if (st.petCatPettedDay !== st.day) {
    st.petCatPettedDay = st.day;
    st.energy = Math.min(100, (st.energy ?? 100) + 12);
    host.clampRating(0.08);
    host.toast(`Meong~! ${catName} senang banget dielus! +0,08★ Rating & +12 Energi!`);
    host.syncAndSave();
  } else {
    host.toast(`Meong~! ${catName} mendengkur manja di dekat kakimu.`);
  }
}

/** Anjing Pug peliharaan: elus sekali sehari (+Rating & energi). */
export function performPetDogInteraction(host: PlantsPetsAndNpcsHost): void {
  const st = host.currentState();
  host.playPlayerGesture('pet', 1.45);
  host.triggerPetHappy('dog');
  const dogPos = host.petDogPos();
  if (dogPos) {
    dogPos.y += 0.5;
    host.spawnFeedbackBurst(dogPos, 'heart');
  }
  sfx.playBell();
  const dogName = st.petDogName || 'Pug';
  if (st.petDogPettedDay !== st.day) {
    st.petDogPettedDay = st.day;
    st.energy = Math.min(100, (st.energy ?? 100) + 12);
    host.clampRating(0.08);
    host.toast(`Guk! Guk~! ${dogName} senang banget dielus! +0,08★ Rating & +12 Energi!`);
    host.syncAndSave();
  } else {
    host.toast(`Guk~! ${dogName} menggoyangkan ekornya manja di dekat kakimu.`);
  }
}

/** Kang Ujang: bersihkan sampah, cerita pribadi, atau lanjut patroli. */
export function performStaffNpcInteraction(host: PlantsPetsAndNpcsHost): void {
  const st = host.currentState();
  host.playPlayerGesture('wave', 1.0);
  host.playStaffGesture('nod', 1.1);
  const dirtyNow = st.trashSpots.filter((s) => s.active).length;
  const spStaff = ensureStoryProgress(st);
  const ujEp = spStaff.kangUjangEpisode ?? 0;
  const ujReady = ujEp < 3;
  const riniEp = spStaff.mbakRiniEpisode ?? 0;
  const riniReady = Boolean(st.laundryStaffHired) && riniEp < 3;
  const pakRtEp = spStaff.pakRtEpisode ?? 0;
  const pakRtMinDays = [3, 7, 12];
  const pakRtReady = pakRtEp < 3 && st.day >= pakRtMinDays[pakRtEp];
  const ujangHearts = formatHeartMeter(getNpcAffinity(st, 'kang_ujang'));
  const preventiveDaysLeft = getPreventiveMaintenanceDaysLeft(st);
  const preventiveCost = computePreventiveMaintenanceCost(st);
  const canPayPreventive = st.testMode || st.money >= preventiveCost;
  host.openRpgDialogue({
    speakerName: 'Kang Ujang',
    speakerRole: `Staf Penjaga & Kebersihan Kos · ${ujangHearts}`,
    portrait: {
      gender: 'male',
      outfitStyle: 'polo',
      accessory: 'cap',
      skinColor: 0xd69e72,
      hairColor: 0x1c1917,
      shirtColor: 0x15803d,
      pantsColor: 0x1e293b,
    },
    text:
      dirtyNow > 0
        ? `"Juragan, tadi saya lihat sampah di ${dirtyNow} titik. Mau saya sapu sekalian?"`
        : preventiveDaysLeft > 0
          ? `"Aman terkendali, Juragan! Servis Preventif Mingguan masih aktif (${preventiveDaysLeft} hari lagi) — instalasi listrik, plafon, & furnitur terpantau aman!"`
          : `"Halaman sudah bersih, gerbang juga aman. Juragan sudah sempat duduk santai hari ini?"`,
    choices: [
      ...(dirtyNow > 0
        ? [
            {
              label: 'Tolong bereskan semua, ya, Kang.',
              sublabel: 'Gratis (tugas staf) · Halaman & kamar langsung bersih',
              tone: 'success' as const,
              onSelect: () => {
                host.currentState().trashSpots.forEach((s) => (s.active = false));
                host.clampRating(0.08);
                sfx.playSweep();
                host.spawnPlayerFeedback('sparkle');
                host.closeModal();
                host.toast('Kang Ujang langsung menyapu bersih semua sampah!');
                host.syncAndSave();
              },
            },
          ]
        : []),
      {
        label:
          preventiveDaysLeft > 0
            ? `🔧 Servis Preventif Mingguan Aktif (Sisa ${preventiveDaysLeft} hr)`
            : `🔧 Servis Preventif Mingguan (${preventiveCost === 0 ? 'Gratis · Mode Tes' : formatRupiah(preventiveCost)})`,
        sublabel:
          preventiveDaysLeft > 0
            ? 'Keausan furnitur -65% & mencegah lampu putus/AC bocor/plafon rusak mendadak'
            : 'Pulihkan +22% kondisi furnitur, betulkan lampu putus, & cegah kerusakan darurat 7 hari',
        tone: preventiveDaysLeft > 0 ? ('primary' as const) : ('success' as const),
        disabled: preventiveDaysLeft > 0 || !canPayPreventive,
        onSelect: () => {
          const live = host.currentState();
          const res = runWeeklyPreventiveMaintenance(live);
          if (!res.ok) {
            sfx.playAlert();
            host.toast(res.reason ?? 'Gagal menjalankan Servis Preventif.', 'warn');
            return;
          }
          if (res.costPaid > 0) {
            host.logBankTx('Servis Preventif Mingguan (Kang Ujang)', -res.costPaid, 'perbaikan');
          }
          sfx.playCheer();
          host.playPlayerGesture('celebrate', 0.9);
          host.spawnPlayerFeedback('sparkle');
          playActionJuice({ text: '🔧 Servis Preventif Aktif 7 Hari!', tone: 'item' });
          host.closeModal();
          const extras: string[] = [];
          if (res.restoredItems > 0) extras.push(`${res.restoredItems} furnitur dirawat`);
          if (res.lampsFixed > 0) extras.push(`${res.lampsFixed} lampu diperbaiki`);
          host.toast(
            `🔧 Kang Ujang selesai Servis Preventif 7 hari${extras.length > 0 ? ` (${extras.join(', ')})` : ''}! Kerusakan darurat & keausan jauh berkurang.`
          );
          host.syncAndSave();
        },
      },
      ...(ujReady
        ? [
            {
              label: `Ngobrol Santai: Cerita Kang Ujang (Ep. ${ujEp + 1}/3)`,
              sublabel: 'Dengarkan kisah sejarah kosan & pengalaman Kang Ujang',
              tone: 'primary' as const,
              onSelect: () => host.openKangUjangStoryEpisode(ujEp),
            },
          ]
        : []),
      {
        label: `💝 Beri Bingkisan ke Kang Ujang (${ujangHearts})`,
        sublabel: 'Bagikan hasil Kebun & Danau atau kopi hangat',
        tone: 'success' as const,
        onSelect: () => host.openNpcGiftDialogue('kang_ujang'),
      },
      ...(riniReady
        ? [
            {
              label: `💬 Mampir Ngobrol bareng Mbak Rini Laundry (Ep. ${riniEp + 1}/3)`,
              sublabel: 'Dengarkan kisah Mbak Rini & racikan pewangi rahasianya',
              tone: 'primary' as const,
              onSelect: () => host.openMbakRiniStoryEpisode(riniEp),
            },
          ]
        : []),
      ...(st.laundryStaffHired
        ? [
            {
              label: `💝 Titip Bingkisan untuk Mbak Rini (${formatHeartMeter(getNpcAffinity(st, 'mbak_rini'))})`,
              sublabel: 'Naikkan kedekatan ♥ dengan Mbak Rini',
              tone: 'primary' as const,
              onSelect: () => host.openNpcGiftDialogue('mbak_rini'),
            },
          ]
        : []),
      ...(pakRtReady
        ? [
            {
              label: `💬 Ngobrol Sejarah Kos bareng Pak RT Hendra (Ep. ${pakRtEp + 1}/3)`,
              sublabel: 'Kenangan kos warisan & perjalanan RT 04',
              tone: 'primary' as const,
              onSelect: () => host.openPakRtStoryEpisode(pakRtEp),
            },
          ]
        : []),
      {
        label: `💝 Titip Bingkisan untuk Pak RT Hendra (${formatHeartMeter(getNpcAffinity(st, 'pak_rt'))})`,
        sublabel: 'Bagikan hasil Kebun & Danau ke Ketua RT 04',
        tone: 'primary' as const,
        onSelect: () => host.openNpcGiftDialogue('pak_rt'),
      },
      (() => {
        const curTier = getAccreditationTierInfo(st.accreditation?.tier);
        const preview = evaluateAccreditationScore(st);
        const daysLeft = getDaysUntilNextInspection(st.day);
        return {
          label: `${curTier.badge} Cek Akreditasi Kos Teladan (${curTier.name})`,
          sublabel: `Skor saat ini ${preview.totalScore}/100 · Inspeksi Pak RT ${daysLeft} hari lagi`,
          tone: 'default' as const,
          onSelect: () => {
            sfx.playClick();
            host.toast(
              `${curTier.badge} ${curTier.name} (+Rp ${curTier.rentCapBonus.toLocaleString('id-ID')} plafon sewa) · Skor: Kebersihan ${preview.cleanlinessScore}/35, Kelas ${preview.roomClassScore}/35, Kepuasan ${preview.satisfactionScore}/30. Inspeksi ${daysLeft} hari lagi.`
            );
          },
        };
      })(),
      {
        label: 'Makasih, Kang. Jangan lupa istirahat, ya.',
        tone: 'primary',
        onSelect: () => host.closeModal(),
      },
    ],
  });
}

/** Juragan Somad (rival): buka dialog kunjungan rival. */
export function performRivalSomadInteraction(host: PlantsPetsAndNpcsHost): void {
  sfx.playClick();
  host.openRivalSomadVisitDialogue();
}

/** Warga trotoar & penjual Pasar RT 04: beli dagangan, promosi kos, promo keliling langka, atau bantu warga. */
export function performStreetNpcInteraction(host: PlantsPetsAndNpcsHost, target: InteractableInfo): void {
  const st = host.currentState();
  sfx.playClick();
  host.setTalkingStreetNpc(target.id);
  const npcName = target.npcName || 'Warga Sekitar';
  const npcRole = target.npcRole || 'Pejalan Kaki';
  const speaker = {
    speakerName: npcName,
    speakerRole: npcRole,
    portrait: applyNpcModelToPortrait(host.portraitForStreetNpc(npcName), target.npcModel),
  };
  const sellerShop = target.marketShop;
  const leave = {
    label: sellerShop ? 'Aku pamit dulu, ya. Terima kasih!' : 'Aku pamit dulu, ya. Hati-hati di jalan!',
    onSelect: () => {
      sfx.playClick();
      host.closeModal();
    },
  };

  if (sellerShop) {
    host.openRpgDialogue({
      ...speaker,
      text: `"${getMarketSellerGreeting(sellerShop)}"`,
      choices: [
        {
          label: getMarketSellerBuyLabel(sellerShop),
          sublabel: getMarketSellerBuySublabel(sellerShop, st.day),
          tone: 'success',
          onSelect: () => {
            sfx.playClick();
            host.openMarketShop(sellerShop);
          },
        },
        leave,
      ],
    });
    return;
  }

  const spGreet = ensureStoryProgress(st);
  if (!host.hasGreetedStreetNpc(target.id)) {
    host.markGreetedStreetNpc(target.id);
    spGreet.passersbyGreetedCount = (spGreet.passersbyGreetedCount ?? 0) + 1;
    host.save();
  }
  const kosName = st.kosName || 'Kos Berkah';
  const bizHint =
    st.sideBusiness === 'laundry'
      ? 'Enak sekarang ada laundry kiloan di sebelah, warga sini pada nyuci di situ!'
      : st.sideBusiness === 'kios'
      ? 'Kios 24 jam di lahan sebelah membantu banget buat belanja malam-malam!'
      : 'Kalau lahan sebelahnya dibuka usaha laundry pasti makin rame nih!';
  const lines = [
    `Eh, Juragan! Tiap lewat ${kosName}, saya suka lihat-lihat halamannya. Adem rasanya.`,
    `Permisi Juragan ${kosName}, denger-denger kamar di sini nyaman ya? Temen saya lagi cari kosan nih!`,
    `Eh, ketemu Juragan! ${bizHint}`,
    `Hati-hati kalau nyebrang jalan raya depan ya Juragan, mobil sama angkot lumayan kenceng lewat sini.`,
  ];
  const hasReadyRoom = st.rooms.some((r) => !r.tenant && roomHasBed(r));
  const streetChores = host.ensureDailyChores();
  const helpedIds = streetChores.helpedStreetNpcIds ?? [];
  const promotedIds = streetChores.promotedStreetNpcIds ?? [];
  const alreadyInteractedNpc = helpedIds.includes(target.id) || promotedIds.includes(target.id);
  const greeting = alreadyInteractedNpc
    ? `Ketemu lagi, Juragan! Makasih buat tadi, ya. Besok kita sambung lagi.`
    : lines[Math.floor(Math.random() * lines.length)];
  // Promo Furnitur Keliling baru terbuka setelah ekspansi Blok B (lahan_baru) & muncul jarang-jarang (~25% warga)
  let npcDealHash = st.day * 31;
  for (let i = 0; i < target.id.length; i++) npcDealHash = (npcDealHash * 17 + target.id.charCodeAt(i)) >>> 0;
  const canStreetDeal =
    Boolean(st.upgrades.lahan_baru) &&
    !alreadyInteractedNpc &&
    !streetChores.streetDealUsed &&
    npcDealHash % 4 === 0;
  const dealItem = FURNITURE_CATALOG[st.day % FURNITURE_CATALOG.length];
  const dealPrice = Math.round((dealItem.price * 0.7) / 5000) * 5000;
  host.openRpgDialogue({
    ...speaker,
    text: `"${greeting}"`,
    choices: [
      ...buildPromoteStreetNpcChoice(host, st, target, npcName, kosName, hasReadyRoom, streetChores),
      ...buildStreetDealChoice(host, st, target, streetChores, canStreetDeal, dealItem, dealPrice),
      ...buildHelpStreetNpcChoice(host, st, target, npcName, streetChores),
      leave,
    ],
  });
}

function buildPromoteStreetNpcChoice(host: PlantsPetsAndNpcsHost, st: GameState, target: InteractableInfo, npcName: string, kosName: string, hasReadyRoom: boolean, streetChores: NonNullable<GameState['dailyChores']>): DialogueOpenConfig['choices'] {
  const canPromoteNpc = !streetChores.helpedStreetNpcIds?.includes(target.id) && !streetChores.promotedStreetNpcIds?.includes(target.id);
  return (canPromoteNpc
        ? [
            {
              label: `Promosikan ${kosName} & bagikan info kamar`,
              sublabel:
                hasReadyRoom && !st.prospectiveTenant
                  ? '-8⚡ Energi · Calon penyewa cepat datang (~5 dtk) + Rating (1×/orang/hari)'
                  : '-8⚡ Energi · +Rating lingkungan (1×/orang/hari)',
              tone: 'success' as const,
              onSelect: () => {
                const live = host.currentState();
                streetChores.promotedStreetNpcIds ??= [];
                if (streetChores.promotedStreetNpcIds.includes(target.id)) {
                  host.toast(`Kamu sudah promosi ke ${npcName} hari ini.`, 'warn');
                  host.closeModal();
                  return;
                }
                if ((live.energy ?? 100) < 8) {
                  host.toast('Energi menipis! Ngopi (☕) atau duduk di kursi taman dulu ya.', 'warn');
                  return;
                }
                streetChores.promotedStreetNpcIds.push(target.id);
                live.energy = Math.max(0, (live.energy ?? 100) - 8);
                sfx.playCash();
                host.clampRating(0.05);
                host.playPlayerGesture('wave', 1.0);
                host.spawnPlayerFeedback('sparkle');
                host.closeModal();
                if (!hasReadyRoom) {
                  host.toast(`${npcName}: "Beres Juragan! Jangan lupa isi Kasur di kamar kosong dulu biar calon bisa langsung masuk."`);
                } else if (live.prospectiveTenant) {
                  host.toast(`${npcName}: "Di gerbang sudah ada yang nunggu tuh Juragan, samperin dulu!"`);
                } else if (live.timeOfDay < 8 || live.timeOfDay >= 20) {
                  host.toast(`${npcName}: "Siap Juragan, besok pagi jam 08.00 saya kabarin temen yang cari kos!"`);
                } else {
                  host.setProspectiveSpawnTimer(4.5);
                  host.toast(`${npcName}: "Kebetulan temen saya lagi dekat sini — beberapa detik lagi dia mampir ke gerbang!"`);
                }
                host.syncAndSave();
              },
            },
          ]
        : []);
}

function buildStreetDealChoice(host: PlantsPetsAndNpcsHost, st: GameState, target: InteractableInfo, streetChores: NonNullable<GameState['dailyChores']>, canStreetDeal: boolean, dealItem: (typeof FURNITURE_CATALOG)[number], dealPrice: number): DialogueOpenConfig['choices'] {
  return (canStreetDeal
        ? [
            {
              label: `🛒 Promo Keliling Langka: ${dealItem.name} (${formatRupiah(dealPrice)} · Hemat 30%!)`,
              sublabel: `Harga toko ${formatRupiah(dealItem.price)} — langsung masuk stok gudang kamar (1×/hari)`,
              tone: 'primary' as const,
              disabled: st.money < dealPrice,
              onSelect: () => {
                const live = host.currentState();
                if (live.money < dealPrice) return;
                streetChores.streetDealUsed = true;
                streetChores.promotedStreetNpcIds ??= [];
                if (!streetChores.promotedStreetNpcIds.includes(target.id)) {
                  streetChores.promotedStreetNpcIds.push(target.id);
                }
                host.setStreetDealDay(live.day);
                live.money -= dealPrice;
                live.inventory[dealItem.id] = (live.inventory[dealItem.id] ?? 0) + 1;
                host.logBankTx(`Promo Keliling: ${dealItem.name}`, -dealPrice, 'belanja');
                sfx.playCash();
                host.playPlayerGesture('celebrate', 0.9);
                host.spawnPlayerFeedback('sparkle');
                host.closeModal();
                host.toast(`Berhasil borong ${dealItem.name} diskon 30%! Pasang ke kamar lewat HP → Toko Online.`);
                host.syncAndSave();
              },
            },
          ]
        : []);
}

function buildHelpStreetNpcChoice(host: PlantsPetsAndNpcsHost, st: GameState, target: InteractableInfo, npcName: string, streetChores: NonNullable<GameState['dailyChores']>): DialogueOpenConfig['choices'] {
  const canHelpToday = !streetChores.helpedStreetNpcIds?.includes(target.id) && !streetChores.promotedStreetNpcIds?.includes(target.id) && (streetChores.streetHelpCount ?? 0) < 4;
  return (canHelpToday
        ? [
            {
              label: `Bantu ${npcName} (angkat belanjaan / tunjukkan alamat)`,
              sublabel: '-10⚡ Energi · Dapat tip +Rp 15.000 & +Rating (1×/orang/hari)',
              tone: 'primary' as const,
              onSelect: () => {
                const live = host.currentState();
                if ((live.energy ?? 100) < 10) {
                  host.toast('Energi kurang! Ngopi (☕) atau duduk sebentar di kursi taman dulu.', 'warn');
                  return;
                }
                streetChores.helpedStreetNpcIds ??= [];
                if (streetChores.helpedStreetNpcIds.includes(target.id)) {
                  host.closeModal();
                  return;
                }
                streetChores.helpedStreetNpcIds.push(target.id);
                streetChores.streetHelpCount = (streetChores.streetHelpCount ?? 0) + 1;
                host.setStreetHelpDay(live.day);
                host.setStreetHelpCount(streetChores.streetHelpCount);
                live.energy = Math.max(0, (live.energy ?? 100) - 10);
                live.money += 15_000;
                live.totalEarned += 15_000;
                host.logBankTx(`Tip bantu warga (${npcName})`, 15_000, 'lainnya');
                host.clampRating(0.03);
                sfx.playCash();
                host.playPlayerGesture('celebrate', 0.9);
                host.spawnPlayerFeedback('sparkle');
                host.closeModal();
                host.toast(
                  `Makasih banyak Juragan! ${npcName} kasih tip +Rp 15.000 (${streetChores.streetHelpCount}/4 warga hari ini).`
                );
                host.syncAndSave();
              },
            },
          ]
        : []);
}

