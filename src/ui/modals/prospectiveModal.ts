// Modal "Calon Anak Kos" di gerbang: obrolan tanya-jawab (jelaskan ramah /
// promo DP 10% / tarif premium +15% / tolak sopan) lalu pilih kamar kosong
// untuk ditempati. Dipindah dari `main.ts` supaya modal punya modul sendiri;
// teks, peluang setuju, & urutan pilihannya tidak diubah.

import type { FurnitureType, GameState, RoomState, WallPaintId } from '../../types.ts';
import {
  computeRoomRent,
  evaluateTenantRoomMatch,
  formatRp as formatRupiah,
  FURNITURE_CATALOG,
  roomHasBed,
  WALL_PAINT_CATALOG,
} from '../../data/data.ts';
import { computeDeposit, getRatingTierInfo } from '../../data/economyConfig.ts';
import { computeEffectiveRoomRent, getRoomBlock } from '../../game/economy/roomRent.ts';
import { getAccreditationRentCapBonus } from '../../game/core/accreditation.ts';
import {
  buildRentContractOptions,
  getContractPeriodShort,
  nextContractBillDay,
  type RentContractOption,
} from '../../game/economy/rentContracts.ts';
import { getTenantBirthdayDate } from '../../story/socialLifeEvents.ts';
import { pushPhoneBadge } from '../../game/core/phoneBadge.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { countStockedBeds, hasPendingBedOrder } from '../../game/core/shopPurchaseProgress.ts';
import { escapeHtml } from '../html.ts';
import { sfx } from '../../audio/index.ts';
import type { DialogueChoice, DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Calon penghuni yang sedang menunggu di gerbang. */
export type ProspectiveTenant = NonNullable<GameState['prospectiveTenant']>;

/** Bagian `JuraganKosGame` yang dipakai modal calon anak kos. */
export interface ProspectiveModalHost {
  currentState(): GameState;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  /** Buka ulang modal calon penghuni: tahap obrolan atau tahap pilih kamar. */
  openProspectiveModal(stage?: 'chat' | 'rooms', rentMultiplier?: number): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  /** Potret 3D calon penghuni memakai model GLB yang sama dengan di gerbang. */
  portraitForTenant(t: ProspectiveTenant): DialogueOpenConfig['portrait'];
  /** Potret 2D cadangan kalau kanvas potret 3D tidak siap. */
  portraitImageForTenant(t: ProspectiveTenant): string;
  /** Jalan alami calon penghuni dari gerbang depan ke kamar barunya. */
  walkProspectiveIntoRoom(roomIndex: number): void;
  /** Buka Toko Online di HP supaya pemain bisa langsung beli Kasur. */
  openShop(): void;
  /** Buka Toko Online di HP langsung ke barang/cat yang diminta calon penghuni. */
  openShopForWish?: (kind: 'paint' | 'furniture', id: string, roomIndex: number) => void;
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  spawnPlayerFeedback(kind: 'cash'): void;
}

/** Modal calon anak kos: tanya-jawab di gerbang & pilih kamar kosong. */
export function openProspectiveModal(host: ProspectiveModalHost, stage: 'chat' | 'rooms' = 'chat', rentMultiplier = 1.0): void {
  const st = host.currentState();
  const pt = st.prospectiveTenant;
  if (!pt) return;

  const kosName = st.kosName || 'Kos Berkah';
  const portrait = host.portraitForTenant(pt);
  const portraitImage = host.portraitImageForTenant(pt);

  if (stage === 'chat') {
    openProspectiveChat(host, st, pt, kosName, portrait, portraitImage, rentMultiplier);
    return;
  }
  openProspectiveRooms(host, st, pt, portrait, rentMultiplier);
}

function openProspectiveChat(host: ProspectiveModalHost, st: GameState, pt: NonNullable<GameState['prospectiveTenant']>, kosName: string, portrait: ReturnType<ProspectiveModalHost['portraitForTenant']>, portraitImage: ReturnType<ProspectiveModalHost['portraitImageForTenant']>, rentMultiplier: number): void {
    const openingQuestions = [
      `Permisi Juragan, ini beneran ${kosName} ya? Saya ${pt.name}. Boleh tanya-tanya dulu gak, di sini lingkungannya nyaman & harganya bersahabat gak?`,
      `Halo Juragan! Saya ${pt.name}, lagi cari kosan dekat sini. Kira-kira di ${kosName} fasilitasnya sesuai kebutuhan saya gak ya?`,
      `Siang Juragan ${kosName}! Saya ${pt.name}. Sebelum lihat kamar, boleh jelasin dulu aturan sama kisaran harganya?`,
    ];
    const isFirstEverTenant = st.tenantsServed === 0 && st.rooms.every((r) => r.tenant === null);
    const q = isFirstEverTenant
      ? `Permisi Juragan! Saya ${pt.name}. Wah, kosan lama ini sudah mulai dibersihkan & lampunya nyala lagi ya! Saya tertarik jadi penghuni pertama di ${kosName} — boleh jelasin fasilitas & harganya?`
      : openingQuestions[pt.name.length % openingQuestions.length];

    const handleReply = (agreeChance: number, mult: number, agreeMsg: string, rejectMsg: string) => handleProspectiveReply(host, st, pt, kosName, portrait, portraitImage, agreeChance, mult, agreeMsg, rejectMsg);

    host.openRpgDialogue({
      speakerName: pt.name,
      speakerRole: pt.archetypeLabel,
      text: `"${q}"`,
      metaHtml: `<b>Yang dicari:</b> ${escapeHtml(pt.wishSummary)} &bull; Budget maks <b>${formatRupiah(pt.dailyBudget)}/10 hari</b>`,
      portrait,
      portraitImage,
      choices: [
        {
          label: 'Jelaskan ramah & jujur ("Kamarnya bersih, tenang, harga standar kok!")',
          sublabel: 'Peluang setuju tinggi · Harga sewa 100%',
          tone: 'primary',
          onSelect: () =>
            handleReply(
              0.82,
              1.0,
              'Wah kedengarannya nyaman banget Juragan! Saya setuju deh, boleh langsung lihat kamar yang kosong?',
              'Hmm kayaknya saya mau survei kos sebelah dulu ya Juragan buat perbandingan. Makasih infonya!'
            ),
        },
        {
          label: 'Sambut hangat + kasih diskon DP 10% ("Khusus hari ini saya kasih promo!")',
          sublabel: 'Hampir pasti setuju · DP hari pertama diskon 10%',
          tone: 'success',
          onSelect: () =>
            handleReply(
              0.95,
              0.9,
              'Asik banget Juragan ramah dan dapet diskon DP! Saya langsung setuju ngekos di sini!',
              'Makasih tawarannya Juragan, tapi lokasi kampus saya ternyata agak jauh dari sini. Maaf ya!'
            ),
        },
        {
          label: 'Tawarkan tarif eksklusif +15% ("Di sini kelas premium, tarif naik 15% ya!")',
          sublabel: 'Berisiko ditolak · Kalau setuju sewa naik +15%',
          onSelect: () =>
            handleReply(
              0.42,
              1.15,
              'Oke sih kelihatannya eksklusif dan rapi banget. Gak masalah harga naik dikit, saya setuju!',
              'Waduh kemahalan buat budget saya Juragan, maaf saya cari kosan lain aja ya!'
            ),
        },
        {
          label: 'Tolak sopan ("Maaf, belum cocok / kamar lagi penuh dulu ya.")',
          tone: 'danger',
          onSelect: () => {
            sfx.playClick();
            st.prospectiveTenant = null;
            host.toast(`${pt.name} pamit. Calon anak kos baru akan datang besok.`, 'warn');
            host.syncAndSave();
            host.closeModal();
          },
        },
      ],
    });
}

function buildProspectiveKosShortcomings(st: GameState, pt: NonNullable<GameState['prospectiveTenant']>, mult: number): string[] {
      const issues: string[] = [];
      const dirtyCount = st.trashSpots.filter((s) => s.active).length;
      if (dirtyCount > 0) {
        issues.push(`Kebersihan kurang (masih ada ${dirtyCount} titik sampah berserakan)`);
      }
      if (st.wifiBroken) {
        issues.push('WiFi kos sedang mati / belum diperbaiki');
      }
      const emptyReady = st.rooms.filter((r) => !r.tenant && roomHasBed(r));
      if (emptyReady.length === 0) {
        issues.push('Belum ada kamar kosong siap huni yang punya Kasur');
      } else {
        if (emptyReady.some((r) => r.lampBroken)) {
          issues.push('Ada lampu kamar kosong yang mati / putus');
        }
        // Check preferred furniture missing across all empty ready rooms
        const missingPrefs = (pt.preferredFurniture ?? []).filter((fId) =>
          emptyReady.every((r) => !r.furniture[fId])
        );
        if (missingPrefs.length > 0) {
          const names = missingPrefs.map(
            (fId) => FURNITURE_CATALOG.find((c) => c.id === fId)?.name ?? fId
          );
          issues.push(`Kamar kosong belum dilengkapi ${names.join(', ')}`);
        }
        const minRent = Math.min(
          ...emptyReady.map((r) =>
            Math.round(
              computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, getRoomBlock(r)) * mult
            )
          )
        );
        if (mult > 1.05 || minRent > pt.dailyBudget) {
          issues.push(
            `Harga sewa terlalu mahal (${formatRupiah(minRent)}/10 hari, sedangkan budget maks ${formatRupiah(pt.dailyBudget)}/10 hari)`
          );
        }
      }
      if (st.rating < 3.5) {
        issues.push(`Rating kos masih rendah (★${st.rating.toFixed(1)}), kalah saing sama kos sekitar`);
      }
      if (pt.storyArcId === 'mbah_darmi' && !emptyReady.some((r) => r.floor === 1)) {
        issues.push('Belum ada kamar kosong di Lantai 1 (tidak kuat naik tangga)');
      }
      if (issues.length === 0) {
        if (!st.upgrades.wifi_pro) issues.push('WiFi belum di-upgrade ke WiFi Pro');
        if (!st.upgrades.fasad_mewah) issues.push('Tampilan depan kos belum di-upgrade Fasad Mewah');
        if (issues.length === 0) issues.push('Sedang membandingkan harga & fasilitas dengan kos di seberang');
      }
      return issues.slice(0, 3);
}

function handleProspectiveReply(host: ProspectiveModalHost, st: GameState, pt: NonNullable<GameState['prospectiveTenant']>, kosName: string, portrait: ReturnType<ProspectiveModalHost['portraitForTenant']>, portraitImage: ReturnType<ProspectiveModalHost['portraitImageForTenant']>, agreeChance: number, mult: number, agreeMsg: string, rejectMsg: string): void {
      const agreed = Math.random() < agreeChance;
      if (agreed) {
        sfx.playBell();
        host.openRpgDialogue({
          speakerName: pt.name,
          speakerRole: `${pt.archetypeLabel} · Setuju!`,
          text: `"${agreeMsg}"`,
          portrait,
          portraitImage,
          choices: [
            {
              label: `Lanjut pilih kamar kosong untuk ${pt.name}`,
              tone: 'success',
              onSelect: () => {
                sfx.playClick();
                host.openProspectiveModal('rooms', mult);
              },
            },
            {
              label: 'Nanti dulu ya',
              onSelect: () => {
                sfx.playClick();
                host.closeModal();
              },
            },
          ],
        });
      } else {
        sfx.playAlert();
        const shortcomings = buildProspectiveKosShortcomings(st, pt, mult);
        const detailText = `${rejectMsg} Jujur menurut saya kekurangannya: ${shortcomings.join('; ')}.`;
        const metaList = shortcomings.map((s) => `&bull; ${s}`).join('<br/>');
        st.prospectiveTenant = null;
        host.syncAndSave();
        host.openRpgDialogue({
          speakerName: pt.name,
          speakerRole: `${pt.archetypeLabel} · Menolak`,
          text: `"${detailText}"`,
          metaHtml: `<b style="color:#fca5a5;">Alasan menolak &amp; kekurangan kos:</b><br/>${metaList}`,
          portrait,
          portraitImage,
          choices: [
            {
              label: 'Baik, terima kasih masukannya! Nanti saya perbaiki.',
              tone: 'danger',
              onSelect: () => {
                sfx.playClick();
                host.closeModal();
              },
            },
          ],
        });
      }
}

interface MissingRoomWish {
  kind: 'paint' | 'furniture';
  id: string;
  name: string;
  price: number;
  roomIndex: number;
  roomId: number;
  rent: number;
  /** Wajib menurut calon penghuninya (tanpa ini tombol kamar disable) vs pelengkap bonus. */
  isRequired: boolean;
}

interface WishRef {
  kind: 'paint' | 'furniture';
  id: string;
}

/** Semua permintaan khusus calon penghuni (cat + furnitur + AC wajib). */
function listWantedRoomWishes(pt: NonNullable<GameState['prospectiveTenant']>): WishRef[] {
  const wishes: WishRef[] = [];
  if (pt.preferredPaint) wishes.push({ kind: 'paint', id: pt.preferredPaint });
  const wanted = [...(pt.preferredFurniture ?? [])];
  if (pt.needsAC && !wanted.includes('ac')) wanted.push('ac');
  for (const fId of wanted) wishes.push({ kind: 'furniture', id: fId });
  return wishes;
}

/**
 * Wish yang WAJIB menurut calon penghuni ini: AC bila needsAC, plus
 * requiredFurniture dari ceritanya. Cat & furnitur wishlist lainnya opsional.
 */
function listRequiredRoomWishes(pt: NonNullable<GameState['prospectiveTenant']>): WishRef[] {
  const required: WishRef[] = [];
  const requiredIds = new Set<FurnitureType>(pt.requiredFurniture ?? []);
  if (pt.needsAC) requiredIds.add('ac');
  for (const fId of requiredIds) required.push({ kind: 'furniture', id: fId });
  return required;
}

/** Nama wishlist untuk pesan (cat / furnitur). */
function wishDisplayName(wish: WishRef): string {
  const catalog =
    wish.kind === 'paint'
      ? WALL_PAINT_CATALOG.find((p) => p.id === wish.id)
      : FURNITURE_CATALOG.find((f) => f.id === wish.id);
  return wish.kind === 'paint' ? `Cat ${catalog?.name ?? wish.id}` : (catalog?.name ?? wish.id);
}

/** Apakah kamar ini sudah memenuhi satu permintaan khusus (termasuk versi upgrade). */
function roomSatisfiesWish(room: RoomState, wish: WishRef): boolean {
  if (wish.kind === 'paint') return room.wallPaint === wish.id;
  return (
    Boolean(room.furniture[wish.id as FurnitureType]) ||
    (wish.id === 'kasur' && Boolean(room.furniture.kasur_mewah)) ||
    (wish.id === 'meja' && Boolean(room.furniture.meja_bagus)) ||
    (wish.id === 'kipas' && Boolean(room.furniture.ac))
  );
}

/** Permintaan khusus calon penghuni yang belum terpenuhi di kamar ini (bisa dibeli lewat Toko). */
function listMissingRoomWishes(
  pt: NonNullable<GameState['prospectiveTenant']>,
  room: RoomState
): WishRef[] {
  return listWantedRoomWishes(pt).filter((wish) => !roomSatisfiesWish(room, wish));
}

function openProspectiveRooms(host: ProspectiveModalHost, st: GameState, pt: NonNullable<GameState['prospectiveTenant']>, portrait: ReturnType<ProspectiveModalHost['portraitForTenant']>, rentMultiplier: number): void {
  const readyRooms = st.rooms
    .map((room, rIdx) => ({ room, rIdx }))
    .filter(({ room }) => !room.tenant && roomHasBed(room));

  const choices: DialogueChoice[] = [];
  const missingWishes = new Map<string, MissingRoomWish>();
  // Permintaan khusus yang sudah ada di salah satu kamar siap huni tidak perlu
  // dibelikan lagi — cukup pilih kamar yang sudah cocok (tidak perlu cat semua kamar).
  const wantedWishes = listWantedRoomWishes(pt);
  const satisfiedWishKeys = new Set<string>();
  for (const { room } of readyRooms) {
    for (const wish of wantedWishes) {
      if (roomSatisfiesWish(room, wish)) satisfiedWishKeys.add(`${wish.kind}:${wish.id}`);
    }
  }
  const satisfiedWishCount = wantedWishes.filter((w) =>
    satisfiedWishKeys.has(`${w.kind}:${w.id}`)
  ).length;
  const requiredSatisfiedCount = listRequiredRoomWishes(pt).filter((w) =>
    satisfiedWishKeys.has(`${w.kind}:${w.id}`)
  ).length;
  if (readyRooms.length === 0) {
    const stockedBeds = countStockedBeds(st);
    const bedPending = hasPendingBedOrder(st);
    choices.push({
      label:
        stockedBeds > 0
          ? '🛏️ Pasang Kasur dari stok ke kamar kosong'
          : bedPending
            ? '🛏️ Kasur sedang dikirim — tiba besok pagi'
            : '🛏️ Belum ada kamar berkasur — Buka Toko Online (HP) untuk beli Kasur',
      sublabel:
        stockedBeds > 0
          ? 'Buka HP → Toko Online → pilih kamar kosong → ketuk Pasang, lalu temui calon penghuni lagi'
          : bedPending
            ? 'Pesanan Toko Online tiba besok pagi di stok gudang — pasang kasur ke kamar kosong, lalu temui calon penghuni lagi'
            : 'Beli Kasur di Toko Online / Pasar RT 04, lalu pasang ke kamar kosong dan temui calon penghuni lagi',
      tone: 'primary',
      onSelect: () => {
        sfx.playClick();
        host.closeModal();
        host.openShop();
        host.toast(
          stockedBeds > 0
            ? 'Pilih kamar kosong di Toko Online, lalu ketuk tombol Pasang untuk memasang kasur dari stok!'
            : bedPending
              ? 'Kasur pesanan online sedang dikirim dan tiba besok pagi — pasang ke kamar kosong ya!'
              : 'Pilih "Kasur Dasar" di Toko Online / Pasar RT 04, lalu pasang ke kamar kosong lewat HP → Toko Online!',
          'ok'
        );
      },
    });
  } else {
    // Hitung data tiap kamar sekali, lalu pilih SATU kamar rekomendasi untuk dilengkapi:
    // paling sedikit permintaan yang kurang (tie-break sewa termurah). Jadi pemain
    // cukup melengkapi satu kamar — tidak perlu mengecat semua kamar.
    interface RoomCandidate {
      room: RoomState;
      rIdx: number;
      baseRent: number;
      match: ReturnType<typeof evaluateTenantRoomMatch>;
      missing: WishRef[];
    }
    const candidates: RoomCandidate[] = readyRooms.map(({ room, rIdx }) => {
      const roomBlock = getRoomBlock(room);
      const baseRentRaw = computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme, roomBlock);
      const tierMult = getRatingTierInfo(st.rating).rentMultiplier;
      const baseRent = computeEffectiveRoomRent(
        baseRentRaw,
        tierMult,
        st.risk?.rentMarkupPct ?? 0,
        room.customRentDelta,
        roomBlock,
        getAccreditationRentCapBonus(st)
      );
      return {
        room,
        rIdx,
        baseRent,
        match: evaluateTenantRoomMatch(pt, room),
        missing: listMissingRoomWishes(pt, room),
      };
    });
    let targetIdx = -1;
    let targetMissing = Infinity;
    let targetRent = Infinity;
    for (const c of candidates) {
      if (
        c.missing.length < targetMissing ||
        (c.missing.length === targetMissing && c.baseRent < targetRent)
      ) {
        targetIdx = c.rIdx;
        targetMissing = c.missing.length;
        targetRent = c.baseRent;
      }
    }
    const requiredWishes = listRequiredRoomWishes(pt);
    for (const { room, rIdx, baseRent, match, missing } of candidates) {
      const finalRent = Math.round((baseRent + match.bonusRent) * rentMultiplier);
      const hasAC = Boolean(room.furniture.ac);
      const acWarning = pt.needsAC && !hasAC;
      const floorWarning = pt.storyArcId === 'mbah_darmi' && room.floor !== 1;
      const overBudget = baseRent > pt.dailyBudget + match.bonusRent + 80_000;
      // Wajib menurut calon penghuninya: kamar tidak bisa ditempati bila ada yang kurang.
      const missingRequired = requiredWishes.filter((w) => !roomSatisfiesWish(room, w));
      const canAccept = !acWarning && !floorWarning && !overBudget && missingRequired.length === 0;
      const missingRequiredNames = missingRequired.map(wishDisplayName).join(', ');
      const missingOptional = missing.filter(
        (w) => !requiredWishes.some((r) => r.kind === w.kind && r.id === w.id),
      );
      const reason = floorWarning
        ? 'Mbah Darmi wajib Lantai 1!'
        : acWarning
        ? 'Wajib AC!'
        : missingRequired.length > 0
          ? `Kurang wajib: ${missingRequiredNames}`
          : overBudget
        ? 'Di atas budget'
        : match.matchedCount > 0
        ? `★ Cocok ${match.matchedCount}/${match.totalWishes} (+${formatRupiah(match.bonusRent)})${missingOptional.length > 0 ? ` · pelengkap kurang: ${missingOptional.map(wishDisplayName).join(', ')}` : ''}`
        : 'Siap huni';
      const lampNote = room.lampBroken ? ' · ⚠️ Lampu mati' : '';
      if (rIdx === targetIdx) {
        for (const wish of missing) {
          const catalog =
            wish.kind === 'paint'
              ? WALL_PAINT_CATALOG.find((p) => p.id === wish.id)
              : FURNITURE_CATALOG.find((f) => f.id === wish.id);
          const baseName = catalog?.name ?? wish.id;
          missingWishes.set(`${wish.kind}:${wish.id}`, {
            kind: wish.kind,
            id: wish.id,
            name: wish.kind === 'paint' ? `Cat ${baseName}` : baseName,
            price: catalog?.price ?? 0,
            roomIndex: rIdx,
            roomId: room.id,
            rent: baseRent,
            isRequired: requiredWishes.some((r) => r.kind === wish.kind && r.id === wish.id),
          });
        }
      }
      choices.push({
        label: `Tempatkan di Kamar ${room.id} (${formatRupiah(finalRent)}/10 hari)`,
        sublabel: `${reason}${pt.referredByName ? ` · 🤝 Referensi ${pt.referredByName} (+10% puas)` : ''}${match.labels.length > 0 ? ' · ' + match.labels.join(', ') : ''}${lampNote}`,
        tone: canAccept ? 'success' : 'default',
        disabled: !canAccept,
        onSelect: () => {
          const finalizeMoveIn = (contract: RentContractOption) => {
            const depositAmt = computeDeposit(finalRent);
            room.tenant = {
              ...pt,
              rentStatus: 'paid',
              daysStayed: 1,
              nextBillDay: nextContractBillDay(st.day, contract.type),
              agreedRent: contract.cycleRent,
              contractType: contract.type,
              birthdayDate: getTenantBirthdayDate(pt),
              depositPaid: depositAmt,
              satisfaction: pt.satisfaction ?? 76,
              lastSatisfactionDelta: 0,
              matchScore: match.matchedCount,
              activity: 'in_room',
              movedInDay: st.day,
              movedInHour: st.timeOfDay,
            };
            // Notifikasi badge HP: penyewa baru mulai pindah masuk.
            pushPhoneBadge(st, 'tenant');
            if (pt.storyArcId) {
              const spArc = ensureStoryProgress(st);
              if (!spArc.spawnedNamedTenants?.includes(pt.storyArcId)) {
                spArc.spawnedNamedTenants?.push(pt.storyArcId);
              }
            }
            // Walk the accepted tenant naturally from the front gate straight into their new room!
            host.walkProspectiveIntoRoom(rIdx);
            st.prospectiveTenant = null;
            st.money += contract.upfrontPayment;
            st.totalEarned += contract.upfrontPayment;
            host.logBankTx(
              `Sewa ${contract.shortLabel} Kamar ${room.id} (${pt.name}) + Deposit ditahan`,
              contract.upfrontPayment,
              'sewa'
            );
            st.tenantsServed += 1;
            host.clampRating(0.08 + match.matchedCount * 0.05, 'routine');
            sfx.playCash();
            host.playPlayerGesture('celebrate', 1.1);
            host.spawnPlayerFeedback('cash');
            host.toast(
              `${pt.name} masuk Kamar ${room.id} (${contract.shortLabel})! Kas +${formatRupiah(contract.upfrontPayment)}.`
            );
            host.syncAndSave();
            host.closeModal();
          };

          const contractOptions = buildRentContractOptions(finalRent, st.day);
          const contractChoices: DialogueChoice[] = contractOptions.map((opt) => {
            const periodShort = getContractPeriodShort(opt.type);
            const cashNote =
              opt.type === 'quarterly'
                ? `kas cair sekaligus ${formatRupiah(opt.upfrontPayment)} untuk 30 hari`
                : `kas di muka ${formatRupiah(opt.upfrontPayment)} berulang tiap ${opt.cycleDays} hari`;
            return {
              label: `${opt.label} — ekuiv. ${formatRupiah(opt.equivalent10Day)}/10 hr · ${formatRupiah(opt.total30Day)}/30 hr`,
              sublabel: `${formatRupiah(opt.cycleRent)}/${periodShort} · ${cashNote} · ${opt.description}`,
              tone: opt.type === 'quarterly' ? 'primary' : opt.type === 'weekly' ? 'default' : 'success',
              onSelect: () => finalizeMoveIn(opt),
            };
          });
          contractChoices.push({
            label: '← Kembali pilih kamar',
            onSelect: () => host.openProspectiveModal('rooms', rentMultiplier),
          });
          sfx.playClick();
          host.openRpgDialogue({
            speakerName: pt.name,
            speakerRole: `Pilih Kontrak Sewa · Kamar ${room.id}`,
            portrait,
            portraitImage: host.portraitImageForTenant(pt),
            text: `Oke Juragan, aku cocok sama Kamar ${room.id}! Mau pakai skema kontrak sewa yang mana?`,
            choices: contractChoices,
          });
        },
      });
    }
    // Tombol keranjang (beli) HANYA untuk yang wajib — yang opsional cukup disebut
    // di keterangan kamar, tidak dibuatkan tombol belanja.
    for (const wish of [...missingWishes.values()].filter((w) => w.isRequired)) {
      const shopTabLabel = wish.kind === 'paint' ? 'Dekor & Cat' : 'Furnitur';
      choices.push({
        label: wish.isRequired
          ? `🛒 Beli ${wish.name} untuk Kamar ${wish.roomId} (${formatRupiah(wish.price)}) — WAJIB`
          : `🛒 Beli ${wish.name} untuk Kamar ${wish.roomId} (${formatRupiah(wish.price)}) — pelengkap (+bonus)`,
        sublabel: wish.isRequired
          ? `Wajib menurut ${pt.name} · buka Toko Online → ${shopTabLabel}`
          : `Opsional — kamar tetap bisa ditempati tanpa ini · buka Toko Online → ${shopTabLabel} · permintaan ${pt.name}`,
        tone: 'primary',
        onSelect: () => {
          sfx.playClick();
          host.closeModal();
          host.openShopForWish?.(wish.kind, wish.id, wish.roomIndex);
          host.toast(
            `Beli ${wish.name} di Toko Online untuk Kamar ${wish.roomId}, lalu temui ${pt.name} lagi di gerbang ya.`,
            'ok'
          );
        },
      });
    }
  }
  choices.push({
    label: 'Batalkan dulu',
    tone: 'danger',
    onSelect: () => {
      sfx.playClick();
      host.closeModal();
    },
  });

  host.openRpgDialogue({
    speakerName: pt.name,
    speakerRole: `Pilih Kamar · ${pt.archetypeLabel}`,
    text: `"Siap Juragan! Saya mau masuk kamar yang mana nih?"`,
    metaHtml: `<b>Permintaan Khusus:</b> ${escapeHtml(pt.wishSummary)}${
      listRequiredRoomWishes(pt).length > 0 || wantedWishes.length > 0
        ? `<br/><b>Status:</b> ${requiredSatisfiedCount}/${listRequiredRoomWishes(pt).length} wajib terpenuhi · ${satisfiedWishCount}/${wantedWishes.length} permintaan ada di kamar siap huni`
        : ''
    }`,
    portrait,
    choices,
  });
}

