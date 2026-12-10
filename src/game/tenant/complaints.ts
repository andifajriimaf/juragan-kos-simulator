import { getWallPaint } from '../../data/data.ts';
import type { RoomState, TenantComplaint } from '../../types.ts';

/** Pick a random emergency complaint for a room; AC issues only appear when the room has an AC. */
export function createRandomComplaintForRoom(
  targetRoom: RoomState,
  day: number,
  random: () => number = Math.random,
  chapterLevel = 6
): TenantComplaint {
  const earlyScale = chapterLevel <= 5 ? 0.4 : 1;
  const scaleRepair = (base: number) => Math.max(15_000, Math.round((base * earlyScale) / 5_000) * 5_000);
  const emergencies: Omit<TenantComplaint, 'id' | 'resolved'>[] = [
    {
      kind: 'mati_lampu',
      message: 'Juragan! Lampu kamar saya mati & MCB jepret, butuh tukang listrik nih!',
      rewardMoney: 0,
      repairCost: scaleRepair(95_000),
    },
    {
      kind: 'plafon_rusak',
      message: 'Aduh Juragan, plafon kamar saya rusak & bocor netes air! Tolong segera dibetulin!',
      rewardMoney: 0,
      repairCost: scaleRepair(175_000),
    },
    {
      kind: 'paint',
      targetPaint: 'sage',
      message: 'Juragan, saya pengen ganti cat tembok kamar jadi Sage Green biar adem. Saya ganti biaya cat + bonus Rp 10.000!',
      rewardMoney: getWallPaint('sage').price + 10_000,
    },
  ];
  if (targetRoom.furniture.ac) {
    emergencies.push({
      kind: 'ac_bocor',
      message: 'Juragan, AC kamar saya bocor netes air nih! Tolong panggil teknisi AC ya.',
      rewardMoney: 0,
      repairCost: scaleRepair(135_000),
    });
  }
  const pick = emergencies[Math.floor(random() * emergencies.length)];
  return {
    ...pick,
    id: `emg_${day}_${targetRoom.id}_${Math.floor(random() * 999)}`,
    resolved: false,
  };
}
