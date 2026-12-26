// Interaksi papan "Tanah Dijual" (lahan ekspansi & lahan sebelah / Kos Blok B)
// dan spanduk "TERIMA KOS" di gerbang. Dipindah dari `performInteraction` di
// `main.ts` supaya tiap kelompok interaksi punya modul sendiri; semua syarat,
// harga, teks, & efeknya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah, GLOBAL_UPGRADES } from '../../data/data.ts';
import { createRoom } from '../../game/save/saveState.ts';
import {
  canOpenBlockB,
  ESSENTIAL_FURNITURE_SUMMARY,
  essentialsCompleteCount,
  occupiedCount,
} from '../../game/progressionRules.ts';
import type { DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';
import { sfx } from '../../audio/index.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Bagian `JuraganKosGame` yang dipakai interaksi lahan & spanduk kos. */
export interface LotAndBannerHost {
  currentState(): GameState;
  /** Buka dialog RPG mode blokir (modalOpen + kontrol pemain dimatikan). */
  openBlockingDialogue(cfg: DialogueOpenConfig): void;
  /** Tutup dialog RPG lalu kembalikan kontrol pemain. */
  closeDialogueAndResume(): void;
  /** Kembalikan kontrol pemain saja (dipanggil saat dialog ditutup sendiri). */
  resumeAfterDialogue(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  ensureRoomsAligned(): void;
  syncAndSave(): void;
  /** Animasi pembangunan ekspansi (dipakai setelah lahan Blok B dibeli). */
  triggerExpansionConstruction(kind: 'lahan_baru', label: string): void;
  openPhone(tab: 'bank'): void;
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  spawnPlayerFeedback(kind: 'sparkle'): void;
  /** Jadwalkan calon penghuni pertama setelah spanduk TERIMA KOS terpasang. */
  scheduleFirstProspectiveAfterLamp(): void;
}

/** Papan "Tanah Dijual" lahan ekspansi yang belum dibuka (segera hadir). */
export function performFutureLotInteraction(host: LotAndBannerHost): void {
  sfx.playClick();
  host.openBlockingDialogue({
    speakerName: 'Papan Tanah Dijual — Lahan Ekspansi',
    speakerRole: 'Segera Hadir',
    text: 'Lahan ekspansi ini masih disiapkan. Tunggu upgrade berikutnya yaaaa!',
    choices: [
      {
        label: 'Oke, Siap!',
        tone: 'primary',
        onSelect: () => host.closeDialogueAndResume(),
      },
    ],
    onClose: () => host.resumeAfterDialogue(),
  });
}

/** Papan "Tanah Dijual" lahan sebelah: syarat Blok B lalu beli Kos Blok B. */
export function performAdjacentLotInteraction(host: LotAndBannerHost): void {
  const st = host.currentState();
  if (st.upgrades.lahan_baru) return;
  // Aturan 2: Lahan Blok B butuh Lt.2 Blok A jadi + kamar 201–203 penuh + 7 kebutuhan pokok lengkap.
  const floor2Rooms = st.rooms.filter((r) => (r.block ?? 'A') === 'A' && r.floor === 2);
  const blockBUnlocked = canOpenBlockB(st);
  if (!blockBUnlocked) {
    sfx.playClick();
    const lt2Status = st.upgrades.lantai_2 ? '✓ Sudah dibangun' : '✗ Belum dibangun (HP → Renovasi → Ekspansi atau Pasar RT 04 → Toko Cat, Dekor & Material)';
    const roomStatus = floor2Rooms.length > 0
      ? `${occupiedCount(floor2Rooms)}/${floor2Rooms.length} kamar Lantai 2 terisi`
      : 'Lantai 2 belum ada';
    const furnStatus = floor2Rooms.length > 0
      ? `${essentialsCompleteCount(floor2Rooms)}/${floor2Rooms.length} kamar lengkap`
      : 'Lantai 2 belum ada';
    host.openBlockingDialogue({
      speakerName: 'Papan Tanah Dijual — Lahan Sebelah',
      speakerRole: 'Belum Terbuka',
      text:
        `Lahan Kos Blok B belum bisa dibeli sekarang.\n\n` +
        `Untuk membuka pembelian lahan ini, selesaikan dulu:\n` +
        `• Bangun Kos Blok A Lantai 2: ${lt2Status}\n` +
        `• Penuhi semua kamar Lantai 2 Blok A (201–203): ${roomStatus}\n` +
        `• Lengkapi 5 kebutuhan pokok kamar 201–203: ${furnStatus}\n` +
        `  (${ESSENTIAL_FURNITURE_SUMMARY})`,
      choices: [
        {
          label: 'Oke, Mengerti',
          tone: 'primary',
          onSelect: () => host.closeDialogueAndResume(),
        },
      ],
      onClose: () => host.resumeAfterDialogue(),
    });
    return;
  }
  const upg = GLOBAL_UPGRADES.find((u) => u.id === 'lahan_baru');
  if (!upg) return;
  const canAfford = st.money >= upg.price;
  sfx.playClick();
  host.openBlockingDialogue({
    speakerName: 'Papan Tanah Dijual — Lahan Sebelah',
    speakerRole: 'Ekspansi Kos Blok B',
    text:
      `Lahan strategis tepat di sebelah kanan kosmu! Harga ${formatRupiah(upg.price)}. ` +
      `Langsung bangun Kos Blok B (+3 kamar VIP 301–303, +${upg.ratingBonus.toFixed(2)} Rating) dan membuka Usaha Sampingan Laundry/Warung serta Kolam Mewah.` +
      (canAfford
        ? `\n\nSaldo saat ini: ${formatRupiah(st.money)}. Siap beli lahan sekarang?`
        : `\n\nSaldo saat ini ${formatRupiah(st.money)} (kurang ${formatRupiah(upg.price - st.money)}). Kamu bisa menabung dulu atau cek pinjaman di m-Banking.`),
    choices: [
      ...(canAfford
        ? [
            {
              label: `Beli Lahan & Bangun Blok B (${formatRupiah(upg.price)})`,
              tone: 'primary' as const,
              onSelect: () => {
                host.closeDialogueAndResume();
                const live = host.currentState();
                if (live.upgrades.lahan_baru) return;
                if (!canOpenBlockB(live) || live.money < upg.price) {
                  host.toast('Syarat pembangunan atau saldo berubah. Cek lagi sebelum membeli lahan.', 'warn');
                  return;
                }
                live.money -= upg.price;
                live.upgrades.lahan_baru = true;
                host.clampRating(upg.ratingBonus);
                host.logBankTx(`Renovasi: ${upg.name}`, -upg.price, 'belanja');
                if (!live.rooms.some((r) => r.id === 301)) {
                  live.rooms.push(
                    createRoom(301, 1, 'B', false, false),
                    createRoom(302, 1, 'B', false, false),
                    createRoom(303, 1, 'B', false, false)
                  );
                }
                host.ensureRoomsAligned();
                host.syncAndSave();
                host.triggerExpansionConstruction('lahan_baru', upg.name);
              },
            },
          ]
        : [
            {
              label: 'Buka m-Banking → Pinjaman',
              tone: 'primary' as const,
              onSelect: () => {
                host.closeDialogueAndResume();
                host.openPhone('bank');
              },
            },
          ]),
      {
        label: 'Nanti Dulu',
        tone: 'default' as const,
        onSelect: () => host.closeDialogueAndResume(),
      },
    ],
    onClose: () => host.resumeAfterDialogue(),
  });
}

/** Spanduk "TERIMA KOS" di gerbang: pasang untuk mempercepat calon penghuni. */
export function performBannerInteraction(host: LotAndBannerHost): void {
  const st = host.currentState();
  const bannerUnlocked = st.tenantsServed > 0 || st.rooms.some((r) => r.tenant !== null);
  if (!bannerUnlocked) {
    sfx.playClick();
    host.toast('Terima penghuni kos pertama dulu, baru misi pasang plang "TERIMA KOS" terbuka!');
    return;
  }
  if (!st.rooms.some((r) => !r.tenant)) {
    sfx.playClick();
    host.toast('Semua kamar sudah penuh! Spanduk "TERIMA KOS" baru perlu dipasang saat ada kamar kosong.');
    return;
  }
  if (st.bannerInstalled) {
    sfx.playClick();
    host.toast('Spanduk "TERIMA KOS" sudah terpasang rapi — calon penghuni makin cepat datang!');
    return;
  }
  st.bannerInstalled = true;
  const firstTimeBanner = st.tenantsServed === 0;
  if (firstTimeBanner) host.clampRating(0.05);
  sfx.playRepair();
  host.playPlayerGesture('celebrate', 1.0);
  host.spawnPlayerFeedback('sparkle');
  if (!st.prospectiveTenant && st.rooms.some((r) => !r.tenant && r.floor === 1 && (r.block ?? 'A') === 'A')) {
    host.scheduleFirstProspectiveAfterLamp();
  }
  host.toast(
    firstTimeBanner
      ? 'Spanduk "TERIMA KOS" terpasang! Calon penghuni segera berdatangan (+0.05 Rating)!'
      : 'Spanduk "TERIMA KOS" dipasang lagi! Calon penyewa makin cepat berdatangan.'
  );
  host.syncAndSave();
}
