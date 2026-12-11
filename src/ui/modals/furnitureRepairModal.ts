import { sfx } from '../../audio';
import { formatRp as formatRupiah, FURNITURE_CATALOG } from '../../data/data';
import { type applyRatingDelta, ECONOMY_CONFIG } from '../../data/economyConfig';
import { ensureStoryProgress, getCurrentPlayerLevel } from '../../story/story';
import type { FurnitureType, GameState } from '../../types';
import type { NpcDialogueUI } from '../dialogue/NpcDialogueUI';
import type { QuaterniusCharOptions } from '../../world/QuaterniusCharacterLoader';

export interface FurnitureRepairModalHost {
  readonly state: GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  portraitForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): QuaterniusCharOptions;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
  portraitForStreetNpc(name: string): QuaterniusCharOptions;
  openRpgDialogue(cfg: Parameters<NpcDialogueUI['open']>[0]): void;
  logBankTx(
    title: string,
    amount: number,
    category: 'sewa' | 'usaha' | 'belanja' | 'perbaikan' | 'lainnya'
  ): void;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  clampRating(delta: number, source?: Parameters<typeof applyRatingDelta>[2]): void;
  syncAndSave(): void;
  closeModal(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
}

/** Membuka dialog servis furnitur rusak (Teknisi Resmi vs Tukang Murah vs Tunda). */
export function openFurnitureRepairModalDialog(
  host: FurnitureRepairModalHost,
  roomIndex: number,
  fId: FurnitureType
): void {
  const room = host.state.rooms[roomIndex];
  const t = room?.tenant;
  const itemDef = FURNITURE_CATALOG.find((f) => f.id === fId);
  const basePrice = itemDef?.price ?? 250_000;
  const isEarlyLevel = getCurrentPlayerLevel(host.state) <= 5;
  const officialCost = host.state.testMode
    ? 0
    : Math.max(20_000, Math.round((basePrice * (isEarlyLevel ? 0.15 : 0.3)) / 5_000) * 5_000);
  const cheapCost = host.state.testMode
    ? 0
    : Math.round((officialCost * ECONOMY_CONFIG.maintenance.cheapTechCostRatio) / 5_000) * 5_000;

  host.openRpgDialogue({
    speakerName: t?.name ?? `Kamar ${room.id}`,
    speakerRole: `Servis Barang Rusak · Kamar ${room.id}`,
    text: `"Juragan, ${itemDef?.name ?? fId} di Kamar ${room.id} kondisinya udah di bawah 30% & rusak nih! Mau panggil tukang murah atau teknisi resmi?"`,
    metaHtml: `Kondisi saat ini: <b>${Math.round(room.furnitureCondition?.[fId] ?? 20)}%</b>`,
    portrait: t ? host.portraitForTenant(t) : host.portraitForStreetNpc('Pak RT Hendra'),
    portraitImage: t ? host.portraitImageForTenant(t) : undefined,
    choices: [
      {
        label: `Teknisi Resmi Bergaransi (−${formatRupiah(officialCost)})`,
        sublabel: 'Kondisi 100% aman awet · Kepuasan penghuni +10 · Rating +0,05★',
        tone: 'success',
        onSelect: () => {
          if (host.state.money < officialCost) {
            sfx.playAlert();
            host.toast('Saldo belum cukup untuk Teknisi Resmi!', 'warn');
            return;
          }
          host.state.money -= officialCost;
          if (officialCost > 0) {
            host.logBankTx(`Servis Resmi ${itemDef?.name ?? fId} (Kamar ${room.id})`, -officialCost, 'perbaikan');
          }
          room.furnitureCondition = { ...(room.furnitureCondition ?? {}), [fId]: 100 };
          if (room.cheapRepairRiskUntilDay) delete room.cheapRepairRiskUntilDay[fId];
          if (t) host.adjustTenantSatisfaction(t, 10);
          host.clampRating(0.05, 'cleanliness');
          ensureStoryProgress(host.state).complaintsResolvedCount += 1;
          sfx.playCash();
          host.toast(`${itemDef?.name ?? fId} Kamar ${room.id} kinclong 100% bergaransi!`);
          host.syncAndSave();
          host.closeModal();
        },
      },
      {
        label: `Tukang Murah Keliling (−${formatRupiah(cheapCost)})`,
        sublabel: 'Hemat 50%, tapi 40% peluang rusak lagi dalam 3 hari!',
        tone: 'primary',
        onSelect: () => {
          if (host.state.money < cheapCost) {
            sfx.playAlert();
            host.toast('Saldo belum cukup untuk Tukang Murah!', 'warn');
            return;
          }
          host.state.money -= cheapCost;
          if (cheapCost > 0) {
            host.logBankTx(`Servis Tukang Murah ${itemDef?.name ?? fId} (Kamar ${room.id})`, -cheapCost, 'perbaikan');
          }
          room.furnitureCondition = { ...(room.furnitureCondition ?? {}), [fId]: 78 };
          room.cheapRepairRiskUntilDay = {
            ...(room.cheapRepairRiskUntilDay ?? {}),
            [fId]: host.state.day + ECONOMY_CONFIG.maintenance.cheapTechRebreakWindowDays,
          };
          if (t) host.adjustTenantSatisfaction(t, 5);
          ensureStoryProgress(host.state).complaintsResolvedCount += 1;
          sfx.playCash();
          host.toast(
            `Tukang murah selesai memperbaiki ${itemDef?.name ?? fId} (semoga tidak kambuh 3 hari ini!).`,
            'warn'
          );
          host.syncAndSave();
          host.closeModal();
        },
      },
      {
        label: 'Tunda dulu (risiko penghuni makin kecewa)',
        onSelect: () => {
          host.ensureRisk().lateRepairsCount = (host.ensureRisk().lateRepairsCount ?? 0) + 1;
          sfx.playClick();
          host.closeModal();
        },
      },
    ],
  });
}
