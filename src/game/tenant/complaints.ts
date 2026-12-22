import { getWallPaint } from '../../data/data.ts';
import type { RoomState, TenantComplaint } from '../../types.ts';

export interface ComplaintSpawnContext {
  blockAFull?: boolean;
  /** True jika semua kamar di blok & lantai yang sama dengan targetRoom sudah terisi penuh. */
  floorFull?: boolean;
  hasWifiPro?: boolean;
  hasRakSepatu?: boolean;
  occupiedCount?: number;
  /** True jika Servis Preventif Mingguan Kang Ujang sedang aktif (meredam kerusakan darurat). */
  preventiveActive?: boolean;
}

/** C-24: pilih variasi pesan keluhan secara deterministik (tanpa menambah undian acak). */
function pickComplaintMessage(variants: readonly string[], day: number, roomId: number): string {
  const idx = Math.abs(Math.floor(day) + Math.floor(roomId)) % variants.length;
  return variants[idx];
}

/** Pick a random complaint/request for a room; AC/WiFi/Rak Sepatu only appear when relevant. */
export function createRandomComplaintForRoom(
  targetRoom: RoomState,
  day: number,
  random: () => number = Math.random,
  chapterLevel = 6,
  ctx?: ComplaintSpawnContext
): TenantComplaint {
  const earlyScale = chapterLevel <= 5 ? 0.4 : 1;
  const scaleRepair = (base: number) => Math.max(15_000, Math.round((base * earlyScale) / 5_000) * 5_000);
  const preventive = Boolean(ctx?.preventiveActive);
  const emergencies: Omit<TenantComplaint, 'id' | 'resolved'>[] = [
    ...(!preventive
      ? [
          {
            kind: 'mati_lampu' as const,
            message: pickComplaintMessage(
              [
                'Juragan! Lampu kamar saya mati & MCB jepret, butuh tukang listrik nih!',
                'Juragan, lampu kamar saya mendadak padam! Kayaknya sekring/MCB-nya jepret, tolong dicek ya.',
              ],
              day,
              targetRoom.id
            ),
            rewardMoney: 0,
            repairCost: scaleRepair(95_000),
          },
          {
            kind: 'plafon_rusak' as const,
            message: pickComplaintMessage(
              [
                'Aduh Juragan, plafon kamar saya rusak & bocor netes air! Tolong segera dibetulin!',
                'Juragan, plafon kamar saya retak dan netes-netes air kalau hujan! Bisa dipanggilkan tukang?',
              ],
              day,
              targetRoom.id
            ),
            rewardMoney: 0,
            repairCost: scaleRepair(175_000),
          },
        ]
      : []),
    ...(targetRoom.wallPaint === 'sage'
      ? [
          {
            kind: 'paint' as const,
            targetPaint: 'biru' as const,
            message: pickComplaintMessage(
              [
                'Juragan, saya pengen ganti cat tembok kamar jadi Biru Langit biar segar. Saya ganti biaya cat + bonus Rp 10.000!',
                'Juragan, tembok kamar saya kusam. Boleh dicat Biru Langit? Biaya cat & bonusnya saya tanggung (+Rp 10.000)!',
              ],
              day,
              targetRoom.id
            ),
            rewardMoney: getWallPaint('biru').price + 10_000,
          },
        ]
      : [
          {
            kind: 'paint' as const,
            targetPaint: 'sage' as const,
            message: pickComplaintMessage(
              [
                'Juragan, saya pengen ganti cat tembok kamar jadi Sage Green biar adem. Saya ganti biaya cat + bonus Rp 10.000!',
                'Juragan, kamar saya butuh nuansa baru. Boleh dicat Sage Green? Biaya cat + bonus Rp 10.000 saya kasih!',
              ],
              day,
              targetRoom.id
            ),
            rewardMoney: getWallPaint('sage').price + 10_000,
          },
        ]),
  ];
  if (!preventive && targetRoom.furniture.ac) {
    emergencies.push({
      kind: 'ac_bocor',
      message: 'Juragan, AC kamar saya bocor netes air nih! Tolong panggil teknisi AC ya.',
      rewardMoney: 0,
      repairCost: scaleRepair(135_000),
    });
  }
  if (ctx?.floorFull && !targetRoom.furniture.ac) {
    emergencies.push({
      kind: 'ac',
      message:
        'Juragan, kosan di lantai ini udah penuh & siang lumayan gerah! Boleh upgrade kamar saya pasang AC? Saya siap harga sewa kamar naik +Rp 260.000/10 hr kok 😊 (Klik "Buka Toko" di bawah → Furnitur → AC Dingin)',
      rewardMoney: 0,
    });
  }
  if (ctx?.floorFull && !targetRoom.furniture.kasur_mewah) {
    emergencies.push({
      kind: 'kasur_mewah',
      message:
        'Juragan, pengen tidur makin empuk nih — boleh upgrade kamar saya ke Kasur Springbed? Saya siap harga sewa kamar naik +Rp 160.000/10 hr ya 😊 (Klik "Buka Toko" di bawah → Furnitur → Kasur Springbed)',
      rewardMoney: 0,
    });
  }
  if (ctx?.blockAFull && !ctx.hasWifiPro) {
    emergencies.push({
      kind: 'wifi_pro',
      message:
        'Juragan, kosan makin rame jadi WiFi sering lemot dipakai bareng-bareng! Bisa upgrade ke Router WiFi Fiber 100Mbps? (Klik "Buka Toko" di bawah → Renovasi → Fasilitas)',
      rewardMoney: 0,
    });
  }
  if ((ctx?.occupiedCount ?? 0) >= 2 && !ctx?.hasRakSepatu) {
    emergencies.push({
      kind: 'rak_sepatu',
      message:
        'Juragan, sandal & sepatu di teras mulai berantakan nih. Boleh pasang Rak Sepatu Bersama? (Klik "Buka Toko" di bawah → Renovasi → Fasilitas)',
      rewardMoney: 0,
    });
  }
  const pick = emergencies[Math.floor(random() * emergencies.length)];
  return {
    ...pick,
    id: `emg_${day}_${targetRoom.id}_${Math.floor(random() * 999)}`,
    resolved: false,
  };
}
