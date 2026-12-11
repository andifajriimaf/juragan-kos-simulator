// Modal "Calon Anak Kos" di gerbang: obrolan tanya-jawab (jelaskan ramah /
// promo DP 10% / tarif premium +15% / tolak sopan) lalu pilih kamar kosong
// untuk ditempati. Dipindah dari `main.ts` supaya modal punya modul sendiri;
// teks, peluang setuju, & urutan pilihannya tidak diubah.

import type { GameState, RoomState } from '../../types.ts';
import {
  computeRoomRent,
  evaluateTenantRoomMatch,
  formatRp as formatRupiah,
  FURNITURE_CATALOG,
  getWallPaint,
  roomHasBed,
} from '../../data/data.ts';
import { computeDeposit, getRatingTierInfo, nextRentBillDay } from '../../data/economyConfig.ts';
import { computeEffectiveRoomRent } from '../../game/economy/roomRent.ts';
import { appendNeighborReactionWa } from '../../game/neighborWa.ts';
import { ensureStoryProgress } from '../../story/story.ts';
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
    const q = openingQuestions[pt.name.length % openingQuestions.length];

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
          const parts = missingPrefs.map((fId) => {
            const item = FURNITURE_CATALOG.find((c) => c.id === fId);
            return `${item?.name ?? fId} (${formatRupiah(item?.price ?? 0)})`;
          });
          const total = missingPrefs.reduce(
            (sum, fId) => sum + (FURNITURE_CATALOG.find((c) => c.id === fId)?.price ?? 0),
            0
          );
          const afford = st.money >= total
            ? 'uangmu cukup'
            : `uangmu kurang ${formatRupiah(total - st.money)} — kumpulkan dari sewa dulu`;
          issues.push(
            `Belum dilengkapi ${parts.join(', ')}. Beli di Toko [B] kategori Furnitur (total ${formatRupiah(total)}; ${afford}), lalu pasang di kamar kosongnya`
          );
        }
        if (pt.preferredPaint && emptyReady.every((r) => r.wallPaint !== pt.preferredPaint)) {
          const paint = getWallPaint(pt.preferredPaint);
          issues.push(
            `Warna cat kamar belum sesuai maunya (Cat ${paint.name} ${formatRupiah(paint.price)} di Toko [B] kategori Cat, lalu cat kamar kosongnya)`
          );
        }
        const minRent = Math.min(
          ...emptyReady.map((r) =>
            Math.round(
              computeRoomRent(r.furniture, r.wallPaint, st.upgrades.fasad_mewah, st.kosTheme) * mult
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
          metaHtml: `<b style="color:#b91c1c;">Alasan menolak &amp; kekurangan kos:</b><br/>${metaList}`,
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

function openProspectiveRooms(host: ProspectiveModalHost, st: GameState, pt: NonNullable<GameState['prospectiveTenant']>, portrait: ReturnType<ProspectiveModalHost['portraitForTenant']>, rentMultiplier: number): void {
  const readyRooms = st.rooms
    .map((room, rIdx) => ({ room, rIdx }))
    .filter(({ room }) => !room.tenant && roomHasBed(room));

  const choices: DialogueChoice[] = [];
  if (readyRooms.length === 0) {
    choices.push({
      label: 'Belum ada kamar kosong yang punya Kasur (Beli di Toko [B] dulu)',
      disabled: true,
      onSelect: () => {},
    });
  } else {
    // A tenant never needs a perfect match: unmet wishes only shrink the rent bonus.
    // Precompute matches so the closest room can be flagged as the recommendation.
    const matches = readyRooms.map(({ room }) => evaluateTenantRoomMatch(pt, room));
    let bestIdx = 0;
    for (let i = 1; i < matches.length; i++) {
      if (matches[i].matchedCount > matches[bestIdx].matchedCount) bestIdx = i;
    }
    const missingCostOf = (room: RoomState): number => {
      let cost = 0;
      for (const fId of pt.preferredFurniture ?? []) {
        const ok =
          Boolean(room.furniture[fId]) ||
          (fId === 'kasur' && Boolean(room.furniture.kasur_mewah)) ||
          (fId === 'meja' && Boolean(room.furniture.meja_bagus)) ||
          (fId === 'kipas' && Boolean(room.furniture.ac));
        if (!ok) cost += FURNITURE_CATALOG.find((c) => c.id === fId)?.price ?? 0;
      }
      if (pt.preferredPaint && room.wallPaint !== pt.preferredPaint) cost += getWallPaint(pt.preferredPaint).price;
      return cost;
    };
    type RoomMatch = ReturnType<typeof evaluateTenantRoomMatch>;
    const placeInRoom = (room: RoomState, rIdx: number, rent: number, match: RoomMatch) => {
      const depositAmt = computeDeposit(rent);
      room.tenant = {
        ...pt,
        rentStatus: 'paid',
        daysStayed: 1,
        nextBillDay: nextRentBillDay(st.day),
        agreedRent: rent,
        depositPaid: depositAmt,
        satisfaction: pt.satisfaction ?? 76,
        lastSatisfactionDelta: 0,
        matchScore: match.matchedCount,
        activity: 'in_room',
        movedInDay: st.day,
        movedInHour: st.timeOfDay,
      };
      if (pt.storyArcId) {
        const spArc = ensureStoryProgress(st);
        if (!spArc.spawnedNamedTenants?.includes(pt.storyArcId)) {
          spArc.spawnedNamedTenants?.push(pt.storyArcId);
        }
      }
      // Walk the accepted tenant naturally from the front gate straight into their new room!
      host.walkProspectiveIntoRoom(rIdx);
      st.prospectiveTenant = null;
      st.money += rent;
      st.totalEarned += rent;
      host.logBankTx(`Sewa bulan ke-1 Kamar ${room.id} (${pt.name}) + Deposit ditahan`, rent, 'sewa');
      st.tenantsServed += 1;
      host.clampRating(0.08 + match.matchedCount * 0.05, 'routine');
      sfx.playCash();
      host.playPlayerGesture('celebrate', 1.1);
      host.spawnPlayerFeedback('cash');
      host.toast(
        `${pt.name} masuk Kamar ${room.id}! Sewa +${formatRupiah(rent)} (Deposit ${formatRupiah(depositAmt)} aman ditahan).`
      );
      // Pak RT reacts to the new resident on WhatsApp (registration note), once per day.
      appendNeighborReactionWa(st, 'moved_in');
      host.syncAndSave();
      host.closeModal();
    };

    // A well-matching room above the tenant's budget gets a persuasion ("lobby") dialogue
    // instead of a dead disabled choice: talk them into it and they pay budget + match
    // bonus; fail and you simply return to the room list.
    const openOverBudgetLobby = (room: RoomState, rIdx: number, finalRent: number, match: RoomMatch) => {
      const agreedRent = Math.min(finalRent, pt.dailyBudget + match.bonusRent);
      const overagePct = Math.max(0, (finalRent - pt.dailyBudget) / Math.max(1, pt.dailyBudget));
      const chance = Math.max(0.08, Math.min(0.85, 0.3 + match.matchedCount * 0.12 - overagePct * 0.5));
      const matchedLabels = match.labels.filter((l) => l.startsWith('✓')).join(', ');
      host.openRpgDialogue({
        speakerName: pt.name,
        speakerRole: `${pt.archetypeLabel} · Kamar ${room.id}`,
        text: `"Harga Kamar ${room.id} (${formatRupiah(finalRent)}/10 hari) di atas budget saya... tapi kamar ini cocok ${match.matchedCount}/${match.totalWishes} (${matchedLabels}). Memang sebagus itu ya, Juragan?"`,
        metaHtml: `<b>Budget maks:</b> ${formatRupiah(pt.dailyBudget)}/10 hari<br/><span style="opacity:.85">Kalau berhasil dibujuk, ${escapeHtml(pt.name)} membayar semampunya: <b>${formatRupiah(agreedRent)}/10 hari</b> (budget + bonus kecocokan ${formatRupiah(match.bonusRent)}).</span>`,
        portrait,
        choices: [
          {
            label: 'Yakinkan: "Fasilitasnya sepadan — saya kasih harga semampunya!"',
            sublabel: `Peluang setuju ${Math.round(chance * 100)}% · Sewa disepakati ${formatRupiah(agreedRent)}/10 hari`,
            tone: 'success',
            onSelect: () => {
              if (Math.random() < chance) {
                sfx.playBell();
                host.openRpgDialogue({
                  speakerName: pt.name,
                  speakerRole: `${pt.archetypeLabel} · Deal!`,
                  text: `"Ya sudah Juragan, saya yakin kamar ini sepadan. ${formatRupiah(agreedRent)}/10 hari ya, deal!"`,
                  portrait,
                  choices: [
                    {
                      label: `Tempatkan ${pt.name} di Kamar ${room.id} (${formatRupiah(agreedRent)}/10 hari)`,
                      tone: 'success',
                      onSelect: () => placeInRoom(room, rIdx, agreedRent, match),
                    },
                  ],
                });
              } else {
                sfx.playAlert();
                host.openRpgDialogue({
                  speakerName: pt.name,
                  speakerRole: pt.archetypeLabel,
                  text: `"Maaf Juragan, tetap kemahalan buat saya... budget saya mentok ${formatRupiah(pt.dailyBudget)}/10 hari."`,
                  portrait,
                  choices: [
                    {
                      label: 'Kembali pilih kamar lain',
                      onSelect: () => host.openProspectiveModal('rooms', rentMultiplier),
                    },
                  ],
                });
              }
            },
          },
          {
            label: 'Batal, lihat kamar lain saja',
            onSelect: () => host.openProspectiveModal('rooms', rentMultiplier),
          },
        ],
      });
    };

    let roomPos = -1;
    for (const { room, rIdx } of readyRooms) {
      roomPos += 1;
      const baseRentRaw = computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme);
      const tierMult = getRatingTierInfo(st.rating).rentMultiplier;
      const baseRent = computeEffectiveRoomRent(
        baseRentRaw,
        tierMult,
        st.risk?.rentMarkupPct ?? 0,
        room.customRentDelta
      );
      const match = matches[roomPos];
      const isBestMatch = roomPos === bestIdx && match.totalWishes > 0 && match.matchedCount > 0;
      const finalRent = Math.round((baseRent + match.bonusRent) * rentMultiplier);
      const hasAC = Boolean(room.furniture.ac);
      const acWarning = pt.needsAC && !hasAC;
      const floorWarning = pt.storyArcId === 'mbah_darmi' && room.floor !== 1;
      const overBudget = baseRent > pt.dailyBudget + match.bonusRent + 80_000;
      const lobbyable = overBudget && !acWarning && !floorWarning && match.matchedCount >= 2;
      const canAccept = !acWarning && !floorWarning && !overBudget;
      const reason = floorWarning
        ? 'Mbah Darmi wajib Lantai 1!'
        : acWarning
        ? 'Wajib AC!'
        : overBudget
        ? lobbyable
          ? `Di atas budget · cocok ${match.matchedCount}/${match.totalWishes} — bisa dibujuk`
          : 'Di atas budget'
        : match.matchedCount > 0
        ? `★ Cocok ${match.matchedCount}/${match.totalWishes} (+${formatRupiah(match.bonusRent)})`
        : 'Siap huni';
      const missingCost = missingCostOf(room);
      const buyHint =
        isBestMatch && missingCost > 0
          ? ` Kurangnya bisa dibeli di Toko [B] seharga ${formatRupiah(missingCost)} lalu dipasang di kamar ini.`
          : '';
      choices.push({
        label: lobbyable
          ? `Bujuk ${pt.name} untuk Kamar ${room.id} (${formatRupiah(finalRent)}/10 hari)`
          : `Tempatkan di Kamar ${room.id} (${formatRupiah(finalRent)}/10 hari)`,
        sublabel: `${isBestMatch ? '★ Paling cocok buat dia · ' : ''}${reason}${match.labels.length > 0 ? ' · ' + match.labels.join(', ') : ''}${buyHint}`,
        tone: canAccept ? 'success' : lobbyable ? 'primary' : 'default',
        disabled: !canAccept && !lobbyable,
        onSelect: lobbyable
          ? () => openOverBudgetLobby(room, rIdx, finalRent, match)
          : () => placeInRoom(room, rIdx, finalRent, match),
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
    metaHtml: `<b>Permintaan Khusus:</b> ${escapeHtml(pt.wishSummary)}<br/><span style="opacity:.85">Tidak harus cocok semua — kamar mana pun yang kosong boleh ditempati. Tiap permintaan yang cocok menambah bonus sewa Rp15rb (semua cocok +Rp25rb), jadi pilih kamar bertanda ★ Paling cocok bila ada.</span>`,
    portrait,
    choices,
  });
}

