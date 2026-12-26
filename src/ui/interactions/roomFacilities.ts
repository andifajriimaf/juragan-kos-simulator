// Interaksi fasilitas kamar di `main.ts`: router WiFi (`wifi`), saklar
// lampu / kipas / lampu kamar mandi (`lamp`), dan pasang furnitur
// (`furniture_slot`). Dipindah dari `performInteraction`; semua teks,
// syarat izin masuk kamar, & efeknya tidak diubah.

import type { FurnitureType, GameState } from '../../types.ts';
import { formatRp as formatRupiah, FURNITURE_CATALOG, computeRoomRent } from '../../data/data.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { repairRoomLamp, roomLampNeedsRepair } from '../../game/core/roomLampState.ts';
import { repairRoomAc, roomAcNeedsRepair } from '../../game/core/roomAcState.ts';
import type { DialogueChoice, DialogueOpenConfig } from '../dialogue/NpcDialogueUI.ts';
import { sfx } from '../../audio/index.ts';
import { computeRepairCostWithTiming } from '../../game/core/minigameBonuses.ts';
import {
  getContractPeriodText,
  scaleMonthlyRentForContract,
} from '../../game/economy/rentContracts.ts';
import type { BankTxCategory } from './lotAndBanner.ts';

/** Bagian `JuraganKosGame` yang dipakai interaksi fasilitas kamar. */
export interface RoomFacilitiesHost {
  currentState(): GameState;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  syncAndSave(): void;
  closeModal(): void;
  requestTenantRoomPermission(roomIndex: number, what: string, onAllow: () => void): void;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  openQuickRepairMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  scheduleFirstProspectiveAfterLamp(): void;
  playPlayerGesture(gesture: 'repair' | 'router' | 'bulb', duration?: number): void;
  spawnPlayerFeedback(kind: 'sparkle'): void;
  spawnRoomFeedback(roomIndex: number, kind: 'sparkle'): void;
}

/** Router WiFi kos: restart saat rusak, atau sekadar cek sinyal. */
export function performWifiInteraction(host: RoomFacilitiesHost): void {
  const st = host.currentState();
  if (st.wifiBroken) {
    host.openQuickRepairMinigame(
      'Restart Router WiFi',
      'Ketuk saat jarum di zona hijau untuk merestart router agar internet kos lancar lagi (+0,15★ Rating)!',
      () => {
        st.wifiBroken = false;
        host.clampRating(0.15);
        sfx.playRepair();
        host.playPlayerGesture('router', 1.5);
        host.spawnPlayerFeedback('sparkle');
        host.toast('Router WiFi lancar lagi! Rating +0,15★ & penghuni kembali tenang.');
        host.syncAndSave();
      }
    );
  } else {
    sfx.playClick();
    host.toast('WiFi lancar jaya! Sinyal hijau semua.');
  }
}

/** AC kamar rusak: perbaiki lewat mini-game ketuk, pulihkan kondisi & selesaikan keluhan AC. */
export function performAcInteraction(host: RoomFacilitiesHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (!room) return;
  if (!roomAcNeedsRepair(room)) {
    sfx.playClick();
    host.toast(`AC Kamar ${room.id} dingin & sehat! Tidak ada yang perlu diperbaiki.`);
    return;
  }
  host.openQuickRepairMinigame(
    `Perbaiki AC Kamar ${room.id}`,
    'Ketuk saat jarum di zona hijau untuk servis AC — kamar adem lagi & keluhan penghuni beres (+0,15★ Rating)!',
    () => {
      repairRoomAc(room);
      host.clampRating(0.15);
      sfx.playRepair();
      host.playPlayerGesture('repair', 1.4);
      host.spawnRoomFeedback(roomIndex, 'sparkle');
      host.toast(`AC Kamar ${room.id} dingin lagi! Keluhan AC beres (+0,15★ Rating).`);
      host.syncAndSave();
    }
  );
}

/** Saklar lampu ganda kamar: bohlam, lampu kamar, kipas angin, lampu WC. */
export function performLampInteraction(host: RoomFacilitiesHost, roomIndex: number): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (!room) return;
  const lampComplaint =
    room.tenant?.complaint &&
    !room.tenant.complaint.resolved &&
    room.tenant.complaint.kind === 'mati_lampu'
      ? room.tenant.complaint
      : null;
  const isBroken = roomLampNeedsRepair(room);
  const roomLampOn = room.lampOn !== false;
  const bathLampOn = room.bathLampOn !== false;
  const fanOn = room.fanOn !== false;
  const choices: DialogueChoice[] = [];

  if (isBroken) {
    const cost = lampComplaint?.repairCost ?? 25_000;
    choices.push({
      label: `Perbaiki & Ganti Bohlam Kamar ${room.id} (-${formatRupiah(cost)})`,
      sublabel: 'Lampu kamar rusak/mati — ganti bohlam baru biar terang lagi',
      tone: 'primary',
      onSelect: () => {
        if (host.currentState() !== st || st.rooms[roomIndex] !== room || !roomLampNeedsRepair(room)) return;
        if (st.money < cost) {
          sfx.playAlert();
          host.toast(`Uang kurang! Butuh ${formatRupiah(cost)} buat beli bohlam.`, 'danger');
          return;
        }
        host.openQuickRepairMinigame(
          `Pasang Bohlam Kamar ${room.id}`,
          `Sambung kabel & pasang bohlam baru (biaya normal −${formatRupiah(cost)}; sempurna di zona hijau hemat 40%!)`,
          (perfect) => {
            if (host.currentState() !== st || st.rooms[roomIndex] !== room || !roomLampNeedsRepair(room)) return;
            const liveComplaint = room.tenant?.complaint;
            const activeComplaint = liveComplaint?.kind === 'mati_lampu' && !liveComplaint.resolved ? liveComplaint : null;
            if (activeComplaint !== lampComplaint) {
              host.toast('Kondisi lampu berubah. Buka ulang servis untuk melanjutkan.', 'warn');
              return;
            }
            const finalCost = computeRepairCostWithTiming(cost, Boolean(perfect));
            if (st.money < finalCost) {
              host.toast(`Uang kurang! Butuh ${formatRupiah(finalCost)} buat beli bohlam.`, 'danger');
              return;
            }
            if (!repairRoomLamp(st, room)) return;
            st.money -= finalCost;
            if (perfect && room.cheapRepairRiskUntilDay) {
              room.cheapRepairRiskUntilDay = {};
            }
            if (!lampComplaint) ensureStoryProgress(st).complaintsResolvedCount += 1;
            host.logBankTx(`Ganti Bohlam Kamar ${room.id}`, -finalCost, 'perbaikan');
            host.clampRating(0.15);
            sfx.playRepair();
            host.playPlayerGesture('bulb', 1.25);
            host.spawnRoomFeedback(roomIndex, 'sparkle');
            host.toast(
              perfect
                ? `✨ Servis sempurna! Bohlam K.${room.id} menyala terang (−${formatRupiah(finalCost)}, hemat 40%!)`
                : `Bohlam Kamar ${room.id} menyala terang (−${formatRupiah(finalCost)}, +0,15★ Rating)!`
            );
            host.syncAndSave();
            host.scheduleFirstProspectiveAfterLamp();
          }
        );
      },
    });
  } else {
    choices.push({
      label: roomLampOn ? `Matikan Lampu Kamar ${room.id}` : `Nyalakan Lampu Kamar ${room.id}`,
      sublabel: roomLampOn ? 'Saat ini: MENYALA' : 'Saat ini: MATI',
      tone: roomLampOn ? 'default' : 'primary',
      onSelect: () => {
        host.closeModal();
        host.requestTenantRoomPermission(
          roomIndex,
          roomLampOn ? 'mematikan lampu kamar' : 'menyalakan lampu kamar',
          () => {
            room.lampOn = !roomLampOn;
            sfx.playSwitch(room.lampOn);
            host.toast(room.lampOn ? `Lampu Kamar ${room.id} dinyalakan.` : `Lampu Kamar ${room.id} dimatikan.`);
            host.syncAndSave();
          }
        );
      },
    });
  }

  if (!isBroken && room.furniture.kipas) {
    choices.push({
      label: fanOn ? `Matikan Kipas Angin Kamar ${room.id}` : `Nyalakan Kipas Angin Kamar ${room.id}`,
      sublabel: fanOn ? 'Saat ini: BERPUTAR' : 'Saat ini: MATI',
      tone: fanOn ? 'default' : 'primary',
      onSelect: () => {
        host.closeModal();
        room.fanOn = !fanOn;
        sfx.playSwitch(room.fanOn);
        host.toast(room.fanOn ? `Kipas Angin Kamar ${room.id} dinyalakan.` : `Kipas Angin Kamar ${room.id} dimatikan.`);
        host.syncAndSave();
      },
    });
  }

  if (!isBroken) {
    choices.push({
      label: bathLampOn ? `Matikan Lampu Kamar Mandi ${room.id}` : `Nyalakan Lampu Kamar Mandi ${room.id}`,
      sublabel: bathLampOn ? 'Saat ini: MENYALA' : 'Saat ini: MATI',
      tone: bathLampOn ? 'default' : 'primary',
      onSelect: () => {
        host.closeModal();
        host.requestTenantRoomPermission(
          roomIndex,
          bathLampOn ? 'mematikan lampu kamar mandi' : 'menyalakan lampu kamar mandi',
          () => {
            room.bathLampOn = !bathLampOn;
            sfx.playSwitch(room.bathLampOn);
            host.toast(
              room.bathLampOn
                ? `Lampu Kamar Mandi ${room.id} dinyalakan.`
                : `Lampu Kamar Mandi ${room.id} dimatikan.`
            );
            host.syncAndSave();
          }
        );
      },
    });
  }

  choices.push({
    label: 'Tutup',
    onSelect: () => {
      sfx.playClick();
      host.closeModal();
    },
  });

  sfx.playClick();
  host.openRpgDialogue({
    speakerName: `Saklar Lampu Kamar ${room.id}`,
    speakerRole: 'Saklar Ganda · Kamar & Kamar Mandi',
    portrait: {
      gender: st.player.gender,
      outfitStyle: st.player.outfitStyle,
      skinColor: st.player.skinColor,
      hairColor: st.player.hairColor,
      shirtColor: st.player.shirtColor,
      pantsColor: st.player.pantsColor,
    },
    text: isBroken
      ? `Bohlam & aliran lampu Kamar ${room.id} sedang rusak/mati. Perbaiki & ganti bohlamnya dulu sebelum saklar bisa dipakai:`
      : `Pilih lampu yang ingin dinyalakan atau dimatikan di Kamar ${room.id}:`,
    choices,
  });
}

/** Slot furnitur kosong: pasang 1 item dari stok gudang ke kamar. */
export function performFurnitureSlotInteraction(
  host: RoomFacilitiesHost,
  roomIndex: number,
  slotType: FurnitureType
): void {
  const st = host.currentState();
  const room = st.rooms[roomIndex];
  if (room && st.inventory[slotType] > 0 && !room.furniture[slotType]) {
    st.inventory[slotType] -= 1;
    room.furniture[slotType] = true;
    const item = FURNITURE_CATALOG.find((c) => c.id === slotType)!;
    host.clampRating(item.ratingBonus);
    sfx.playPlace();
    host.playPlayerGesture('repair', 0.9);
    host.spawnRoomFeedback(roomIndex, 'sparkle');
    const contractType = room.tenant?.contractType;
    const cycleRent = scaleMonthlyRentForContract(
      computeRoomRent(room.furniture, room.wallPaint, st.upgrades.fasad_mewah, st.kosTheme),
      contractType,
      st.day
    );
    host.toast(`${item.name} dipasang di Kamar ${room.id}! Sewa naik jadi ${formatRupiah(cycleRent)}/${getContractPeriodText(contractType)}.`);
    host.syncAndSave();
  }
}
