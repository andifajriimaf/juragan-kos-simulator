// Aturan progresi ekspansi & usaha (pure, tanpa DOM/Three.js):
// 0. Rapikan & Cat Bangunan → syarat Taman Hias & Fasad Mewah.
// 0b. Fasad Mewah: sudah Cat Bangunan + kamar 101–103 terisi penuh.
// 1. Lantai 2 Blok A: kamar Lt.1 Blok A (101–103) terisi penuh + 5 kebutuhan pokok lengkap + Fasad Mewah terpasang.
// 1b. Tema Kos: Lantai 2 Blok A jadi + kamar Lt.2 Blok A (201–203) terisi penuh.
// 2. Lahan Blok B: Lantai 2 Blok A jadi + kamar Lt.2 Blok A (201–203) terisi penuh + 5 kebutuhan pokok lengkap.
// 3. Lantai 2 Blok B: Lantai 2 Blok A + Blok B ada + kamar Lt.1 Blok B (301–303) terisi penuh + 5 kebutuhan pokok lengkap.
// 4. Rekrut Kang Ujang: Lahan Blok B sudah dibeli + kamar Lt.1 Blok B (301–303) terisi penuh.
// 5. Laundry Kiloan: Lahan Blok B ada + kamar Lt.1 Blok B (301–303) terisi penuh + penjaga kos (Kang Ujang) direkrut.
// 6. Upgrade Laundry Premium: Laundry dibuka + Staf Laundry (Mbak Rini) direkrut + minimal 10 pelanggan Laundry dilayani.
// 7. Lift Antar Lantai: Lantai 2 Blok B (401–403) sudah dibangun + minimal 1 penghuni di Blok B Lt.2.
// 5 kebutuhan pokok per kamar: Kasur (Busa/Springbed), Pendingin (Kipas/AC), Meja (Belajar/Setup),
// Lemari, dan Kloset. Shower, Wastafel, Dekor, serta upgrade mewah (AC / Springbed via request WA) bersifat opsional.

import type { GameState, RoomState } from '../types.ts';

export const ESSENTIAL_FURNITURE_COUNT = 5;

export const ESSENTIAL_FURNITURE_SUMMARY =
  'Kasur, Kipas/AC, Meja, Lemari, Kloset';

export interface UpgradeRequirementItem {
  label: string;
  met: boolean;
}

function roomsOf(state: GameState, block: 'A' | 'B', floor: 1 | 2): RoomState[] {
  return state.rooms.filter((r) => (r.block ?? 'A') === block && r.floor === floor);
}

export function occupiedCount(rooms: readonly RoomState[]): number {
  return rooms.filter((r) => r.tenant !== null).length;
}

/** Hitung berapa dari 5 kebutuhan pokok yang sudah terpasang di 1 kamar. */
export function roomEssentialsCount(room: RoomState): number {
  const f = room.furniture;
  if (!f) return 0;
  let count = 0;
  if (f.kasur || f.kasur_mewah) count += 1;
  if (f.kipas || f.ac) count += 1;
  if (f.meja || f.meja_bagus) count += 1;
  if (f.lemari) count += 1;
  if (f.kloset) count += 1;
  return count;
}

/** Apakah seluruh kamar pada blok & lantai yang sama dengan kamar ini sudah terisi penuh (syarat request WA AC/Springbed). */
export function isRoomFloorFull(state: GameState, room: RoomState): boolean {
  const blk: 'A' | 'B' = room.block === 'B' || room.id >= 300 ? 'B' : 'A';
  const fl: 1 | 2 =
    room.floor === 2 || (room.id >= 200 && room.id < 300) || room.id >= 400 ? 2 : 1;
  const peers = roomsOf(state, blk, fl);
  return peers.length >= 3 && peers.every((r) => r.tenant !== null);
}

/** Apakah 1 kamar sudah memenuhi seluruh 5 kebutuhan pokok. */
export function isRoomEssentialsComplete(room: RoomState): boolean {
  return roomEssentialsCount(room) >= ESSENTIAL_FURNITURE_COUNT;
}

/** Jumlah kamar dalam daftar yang sudah lengkap 7 kebutuhan pokoknya. */
export function essentialsCompleteCount(rooms: readonly RoomState[]): number {
  return rooms.filter((r) => isRoomEssentialsComplete(r)).length;
}

function floorEssentialsComplete(state: GameState, block: 'A' | 'B', floor: 1 | 2): boolean {
  const rooms = roomsOf(state, block, floor);
  return rooms.length >= 3 && rooms.every((r) => isRoomEssentialsComplete(r));
}

/** Kamar lantai dasar Blok A (101–103) semua ada penghuninya. */
export function groundFloorFullyOccupied(state: GameState): boolean {
  const rooms = roomsOf(state, 'A', 1);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** 7 kebutuhan pokok lengkap di semua kamar lantai dasar Blok A (101–103). */
export function groundFloorFurnitureComplete(state: GameState): boolean {
  return floorEssentialsComplete(state, 'A', 1);
}

/** Syarat bangun Lantai 2 Blok A (aturan 1): kamar 101–103 penuh, 7 pokok lengkap, & Fasad Mewah terpasang. */
export function canBuildFloor2(state: GameState): boolean {
  return (
    groundFloorFullyOccupied(state) &&
    groundFloorFurnitureComplete(state) &&
    Boolean(state.upgrades.fasad_mewah)
  );
}

/** Kamar Lantai 2 Blok A (201–203) semua terisi. */
export function floor2RoomsFilled(state: GameState): boolean {
  const rooms = roomsOf(state, 'A', 2);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** 7 kebutuhan pokok lengkap di semua kamar Lantai 2 Blok A (201–203). */
export function floor2FurnitureComplete(state: GameState): boolean {
  return floorEssentialsComplete(state, 'A', 2);
}

/** Syarat buka Lahan Blok B (aturan 2): Lt.2 Blok A jadi + kamar 201–203 penuh + 7 pokok lengkap. */
export function canOpenBlockB(state: GameState): boolean {
  return (
    Boolean(state.upgrades.lantai_2) &&
    floor2RoomsFilled(state) &&
    floor2FurnitureComplete(state)
  );
}

/** Kamar Blok B lantai 1 (301–303) semua terisi. */
export function blockBFloor1Filled(state: GameState): boolean {
  const rooms = roomsOf(state, 'B', 1);
  return rooms.length >= 3 && rooms.every((r) => r.tenant !== null);
}

/** 7 kebutuhan pokok lengkap di semua kamar Blok B lantai 1 (301–303). */
export function blockBFloor1FurnitureComplete(state: GameState): boolean {
  return floorEssentialsComplete(state, 'B', 1);
}

/** Syarat bangun Lantai 2 Blok B: Lt.2 Blok A + Blok B ada + kamar 301–303 penuh + 7 pokok lengkap. */
export function canBuildBlockBFloor2(state: GameState): boolean {
  return (
    Boolean(state.upgrades.lantai_2) &&
    Boolean(state.upgrades.lahan_baru) &&
    blockBFloor1Filled(state) &&
    blockBFloor1FurnitureComplete(state)
  );
}

/** Bangunan luar sudah dirapikan/dicat (tidak lagi kumuh). */
export function isBuildingPainted(state: GameState): boolean {
  return Boolean(
    (state.exteriorPaint && state.exteriorPaint !== 'default') ||
      state.upgrades.fasad_mewah ||
      (state.kosTheme && state.kosTheme !== 'klasik'),
  );
}

/** Syarat beli Taman Hias & Kolam Mini: bangunan sudah dicat/rapi (bukan kos kumuh). */
export function canBuyTamanMewah(state: GameState): boolean {
  return isBuildingPainted(state);
}

/** Syarat beli Renovasi Fasad Mewah: bangunan sudah dicat + kamar 101–103 terisi penuh. */
export function canBuyFasadMewah(state: GameState): boolean {
  return isBuildingPainted(state) && groundFloorFullyOccupied(state);
}

/** Syarat buka kustomisasi Tema Kos: Lantai 2 sudah jadi + kamar 201–203 terisi penuh. */
export function canUseKosTheme(state: GameState): boolean {
  return Boolean(state.upgrades.lantai_2) && floor2RoomsFilled(state);
}

export const HIDDEN_UPGRADE_IDS: readonly (keyof GameState['upgrades'])[] = [
  'cctv_gerbang',
  'talang_air',
  'mcb_baru',
];

/** Upgrade yang sementara disembunyikan dari Toko karena belum punya model 3D/GLB. */
export function isHiddenUpgrade(id: keyof GameState['upgrades']): boolean {
  return HIDDEN_UPGRADE_IDS.includes(id);
}

/** Ada anak kos yang sedang komplain WiFi lemot (belum selesai). */
export function hasWifiProRequest(state: GameState): boolean {
  return state.rooms.some(
    (r) => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'wifi_pro',
  );
}

/** Syarat beli Router WiFi Fiber: Blok A Lt.1 penuh (3/3) + ada anak kos yang komplain WiFi lemot di WA. */
export function canBuyWifiPro(state: GameState): boolean {
  return groundFloorFullyOccupied(state) && hasWifiProRequest(state);
}

/** Ringkasan syarat belum terpenuhi untuk Router WiFi Fiber (toast). */
export function wifiProMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  const rooms = roomsOf(state, 'A', 1);
  if (!groundFloorFullyOccupied(state)) {
    missing.push(`penuhi kamar Blok A Lt.1 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  if (!hasWifiProRequest(state)) {
    missing.push('tunggu ada anak kos yang komplain WiFi lemot di WA');
  }
  return missing;
}

/** Ada anak kos yang sedang meminta Rak Sepatu di WA (belum selesai). */
export function hasRakSepatuRequest(state: GameState): boolean {
  return state.rooms.some(
    (r) => r.tenant?.complaint && !r.tenant.complaint.resolved && r.tenant.complaint.kind === 'rak_sepatu',
  );
}

/** Syarat beli Rak Sepatu: hanya terbuka ketika ada penghuni yang meminta Rak Sepatu di WA. */
export function canBuyRakSepatu(state: GameState): boolean {
  return hasRakSepatuRequest(state);
}

/** Ringkasan syarat belum terpenuhi untuk Rak Sepatu (toast). */
export function rakSepatuMissingRequirements(state: GameState): string[] {
  return hasRakSepatuRequest(state) ? [] : ['tunggu ada anak kos yang minta Rak Sepatu di WA'];
}

export const LAUNDRY_PREMIUM_MIN_CUSTOMERS = 10;

/** Penjaga kos (Kang Ujang) sudah direkrut — syarat buka laundry. */
export function hasKosGuard(state: GameState): boolean {
  return Boolean(state.staffHired);
}

/** Syarat rekrut Kang Ujang: Lahan Blok B sudah dibeli + kamar Lt.1 Blok B (301–303) penuh. */
export function canHireKosGuard(state: GameState): boolean {
  return Boolean(state.upgrades.lahan_baru) && blockBFloor1Filled(state);
}

/** Checklist syarat rekrut Kang Ujang untuk ditampilkan di tab Staf HP. */
export function getKosGuardRequirements(state: GameState): UpgradeRequirementItem[] {
  const rooms = roomsOf(state, 'B', 1);
  const total = Math.max(rooms.length, 3);
  const hasBlokB = Boolean(state.upgrades.lahan_baru);
  return [
    { label: 'Beli Lahan Blok B dulu', met: hasBlokB },
    {
      label: hasBlokB
        ? `Kamar 301–303 terisi penuh (${occupiedCount(rooms)}/${total})`
        : 'Kamar 301–303 terisi penuh (0/3)',
      met: blockBFloor1Filled(state),
    },
  ];
}

/** Ringkasan syarat belum terpenuhi untuk rekrut Kang Ujang (toast). */
export function kosGuardMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!state.upgrades.lahan_baru) {
    missing.push('beli Lahan Blok B dulu');
  }
  const rooms = roomsOf(state, 'B', 1);
  if (!blockBFloor1Filled(state)) {
    missing.push(`penuhi kamar 301–303 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  return missing;
}

/** Syarat buka Laundry Kiloan Blok B: Blok B dibeli + kamar Lt.1 Blok B (301–303) penuh + Kang Ujang direkrut. */
export function canOpenLaundry(state: GameState): boolean {
  return Boolean(state.upgrades.lahan_baru) && blockBFloor1Filled(state) && hasKosGuard(state);
}

/** Jumlah total pelanggan Laundry yang pernah dilayani. */
export function totalLaundryServed(state: GameState): number {
  return Math.max(state.story?.laundryServedCount ?? 0, state.laundry?.todayCustomersServed ?? 0);
}

/** Syarat Upgrade Laundry Premium: Laundry dibuka + Mbak Rini direkrut + minimal 10 pelanggan dilayani. */
export function canUpgradeLaundryMewah(state: GameState): boolean {
  return (
    state.sideBusiness === 'laundry' &&
    Boolean(state.laundryStaffHired) &&
    totalLaundryServed(state) >= LAUNDRY_PREMIUM_MIN_CUSTOMERS
  );
}

/** Ringkasan syarat belum terpenuhi untuk Upgrade Laundry Premium (toast). */
export function laundryMewahMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (state.sideBusiness !== 'laundry') {
    missing.push('buka usaha Laundry Kiloan dulu');
  }
  if (!state.laundryStaffHired) {
    missing.push('rekrut Mbak Rini (Staf Laundry)');
  }
  const served = totalLaundryServed(state);
  if (served < LAUNDRY_PREMIUM_MIN_CUSTOMERS) {
    missing.push(`layani minimal ${LAUNDRY_PREMIUM_MIN_CUSTOMERS} pelanggan Laundry (${served}/${LAUNDRY_PREMIUM_MIN_CUSTOMERS})`);
  }
  return missing;
}

/** Minimal 1 kamar di Blok B Lantai 2 (401–403) sudah terisi penghuni. */
export function blockBFloor2HasTenant(state: GameState): boolean {
  return occupiedCount(roomsOf(state, 'B', 2)) >= 1;
}

/** Syarat Pasang Lift: Lantai 2 Blok B sudah dibangun + minimal 1 penghuni di Blok B Lt.2 (401–403). */
export function canBuildLift(state: GameState): boolean {
  return Boolean(state.upgrades.blok_b_lantai_2) && blockBFloor2HasTenant(state);
}

/** Ringkasan syarat belum terpenuhi untuk Pasang Lift (toast). */
export function liftMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!state.upgrades.blok_b_lantai_2) {
    missing.push('bangun Lantai 2 Blok B (Kamar 401–403) dulu');
  }
  const occ = occupiedCount(roomsOf(state, 'B', 2));
  if (occ < 1) {
    missing.push(`isi minimal 1 kamar di Blok B Lt.2 (${occ}/1)`);
  }
  return missing;
}

/** Checklist syarat terstruktur untuk ditampilkan di kartu Renovasi HP. */
export function getUpgradeRequirements(
  state: GameState,
  upgradeId: keyof GameState['upgrades'],
): UpgradeRequirementItem[] {
  if (upgradeId === 'wifi_pro') {
    const rooms = roomsOf(state, 'A', 1);
    const total = Math.max(rooms.length, 3);
    return [
      {
        label: `Blok A Lt.1 terisi penuh (${occupiedCount(rooms)}/${total})`,
        met: groundFloorFullyOccupied(state),
      },
      {
        label: 'Ada anak kos komplain WiFi lemot di WA',
        met: hasWifiProRequest(state),
      },
    ];
  }
  if (upgradeId === 'rak_sepatu') {
    return [
      {
        label: 'Ada anak kos meminta Rak Sepatu di WA',
        met: hasRakSepatuRequest(state),
      },
    ];
  }
  if (upgradeId === 'taman_mewah') {
    return [
      {
        label: 'Rapikan & Cat Bangunan dulu',
        met: isBuildingPainted(state),
      },
    ];
  }
  if (upgradeId === 'fasad_mewah') {
    const rooms = roomsOf(state, 'A', 1);
    const total = Math.max(rooms.length, 3);
    return [
      {
        label: 'Rapikan & Cat Bangunan dulu',
        met: isBuildingPainted(state),
      },
      {
        label: `Kamar 101–103 terisi (${occupiedCount(rooms)}/${total})`,
        met: groundFloorFullyOccupied(state),
      },
    ];
  }
  if (upgradeId === 'lantai_2') {
    const rooms = roomsOf(state, 'A', 1);
    const total = Math.max(rooms.length, 3);
    return [
      {
        label: `Kamar 101–103 terisi (${occupiedCount(rooms)}/${total})`,
        met: groundFloorFullyOccupied(state),
      },
      {
        label: `5 pokok kamar 101–103 lengkap (${essentialsCompleteCount(rooms)}/${total} kamar)`,
        met: groundFloorFurnitureComplete(state),
      },
      {
        label: 'Renovasi Fasad Mewah Blok A terpasang',
        met: Boolean(state.upgrades.fasad_mewah),
      },
    ];
  }
  if (upgradeId === 'lahan_baru') {
    const rooms = roomsOf(state, 'A', 2);
    const total = Math.max(rooms.length, 3);
    const hasLt2 = Boolean(state.upgrades.lantai_2);
    return [
      {
        label: 'Bangun Lantai 2 Blok A',
        met: hasLt2,
      },
      {
        label: hasLt2
          ? `Kamar 201–203 terisi (${occupiedCount(rooms)}/${total})`
          : 'Kamar 201–203 terisi (0/3)',
        met: floor2RoomsFilled(state),
      },
      {
        label: hasLt2
          ? `5 pokok kamar 201–203 lengkap (${essentialsCompleteCount(rooms)}/${total} kamar)`
          : '5 pokok kamar 201–203 lengkap (0/3 kamar)',
        met: floor2FurnitureComplete(state),
      },
    ];
  }
  if (upgradeId === 'blok_b_lantai_2') {
    const rooms = roomsOf(state, 'B', 1);
    const total = Math.max(rooms.length, 3);
    const hasBlokB = Boolean(state.upgrades.lantai_2 && state.upgrades.lahan_baru);
    return [
      {
        label: 'Bangun Lt.2 Blok A & Beli Blok B',
        met: hasBlokB,
      },
      {
        label: hasBlokB
          ? `Kamar 301–303 terisi (${occupiedCount(rooms)}/${total})`
          : 'Kamar 301–303 terisi (0/3)',
        met: blockBFloor1Filled(state),
      },
      {
        label: hasBlokB
          ? `5 pokok kamar 301–303 lengkap (${essentialsCompleteCount(rooms)}/${total} kamar)`
          : '5 pokok kamar 301–303 lengkap (0/3 kamar)',
        met: blockBFloor1FurnitureComplete(state),
      },
    ];
  }
  if (upgradeId === 'lift') {
    const hasBlokBLt2 = Boolean(state.upgrades.blok_b_lantai_2);
    const occ = occupiedCount(roomsOf(state, 'B', 2));
    return [
      { label: 'Bangun Lantai 2 Blok B (Kamar 401–403)', met: hasBlokBLt2 },
      {
        label: hasBlokBLt2
          ? `Minimal 1 penghuni di Blok B Lt.2 (${Math.min(1, occ)}/1)`
          : 'Minimal 1 penghuni di Blok B Lt.2 (0/1)',
        met: blockBFloor2HasTenant(state),
      },
    ];
  }
  if (upgradeId === 'laundry_mewah') {
    const served = totalLaundryServed(state);
    return [
      { label: 'Buka Usaha Laundry Kiloan dulu', met: state.sideBusiness === 'laundry' },
      { label: 'Rekrut Mbak Rini (Staf Laundry)', met: Boolean(state.laundryStaffHired) },
      {
        label: `Layani min. ${LAUNDRY_PREMIUM_MIN_CUSTOMERS} pelanggan Laundry (${Math.min(LAUNDRY_PREMIUM_MIN_CUSTOMERS, served)}/${LAUNDRY_PREMIUM_MIN_CUSTOMERS})`,
        met: served >= LAUNDRY_PREMIUM_MIN_CUSTOMERS,
      },
    ];
  }
  if (upgradeId === 'kolam_mewah') {
    return [
      { label: 'Beli Lahan Blok B dulu', met: Boolean(state.upgrades.lahan_baru) },
    ];
  }
  return [];
}

/** Ringkasan syarat yang belum terpenuhi untuk Fasad Mewah (untuk pesan toast). */
export function fasadMewahMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!isBuildingPainted(state)) {
    missing.push('Rapikan & Cat Bangunan dulu');
  }
  const rooms = roomsOf(state, 'A', 1);
  if (!groundFloorFullyOccupied(state)) {
    missing.push(`penuhi kamar 101–103 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  return missing;
}

/** Ringkasan syarat yang belum terpenuhi untuk Lantai 2 (untuk pesan toast). */
export function floor2MissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  const rooms = roomsOf(state, 'A', 1);
  if (!groundFloorFullyOccupied(state)) {
    missing.push(`penuhi kamar 101–103 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  if (!groundFloorFurnitureComplete(state)) {
    missing.push(
      `lengkapi 5 kebutuhan pokok kamar 101–103 (${essentialsCompleteCount(rooms)}/${Math.max(rooms.length, 3)} kamar)`,
    );
  }
  if (!state.upgrades.fasad_mewah) {
    missing.push('pasang Renovasi Fasad Mewah Blok A dulu');
  }
  return missing;
}

/** Ringkasan syarat yang belum terpenuhi untuk Blok B (untuk pesan toast). */
export function blockBMissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!state.upgrades.lantai_2) {
    missing.push('bangun Lantai 2 Blok A dulu');
    return missing;
  }
  const rooms = roomsOf(state, 'A', 2);
  if (!floor2RoomsFilled(state)) {
    missing.push(`penuhi kamar 201–203 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  if (!floor2FurnitureComplete(state)) {
    missing.push(
      `lengkapi 5 kebutuhan pokok kamar 201–203 (${essentialsCompleteCount(rooms)}/${Math.max(rooms.length, 3)} kamar)`,
    );
  }
  return missing;
}

/** Ringkasan syarat yang belum terpenuhi untuk Lantai 2 Blok B (untuk pesan toast). */
export function blockBFloor2MissingRequirements(state: GameState): string[] {
  const missing: string[] = [];
  if (!state.upgrades.lantai_2 || !state.upgrades.lahan_baru) {
    missing.push('bangun Lantai 2 Blok A & beli Lahan Blok B dulu');
    return missing;
  }
  const rooms = roomsOf(state, 'B', 1);
  if (!blockBFloor1Filled(state)) {
    missing.push(`penuhi kamar 301–303 (${occupiedCount(rooms)}/${Math.max(rooms.length, 3)})`);
  }
  if (!blockBFloor1FurnitureComplete(state)) {
    missing.push(
      `lengkapi 5 kebutuhan pokok kamar 301–303 (${essentialsCompleteCount(rooms)}/${Math.max(rooms.length, 3)} kamar)`,
    );
  }
  return missing;
}

export type ExpansionReminderId =
  | 'lantai_2'
  | 'lahan_baru'
  | 'lift'
  | 'blok_b_lantai_2'
  | 'laundry'
  | 'laundry_mewah';

export interface ExpansionReminderSpec {
  id: ExpansionReminderId;
  role: string;
  actionTarget: 'renovasi' | 'adjacent_lot' | 'side_business';
  actionLabel: string;
  actionSublabel: string;
  dismissLabel: string;
  text: (kosName: string, playerName: string) => string;
}

const EXPANSION_REMINDER_SPECS: readonly ExpansionReminderSpec[] = [
  {
    id: 'lantai_2',
    role: 'Ketua RT 04 · Kabar Ekspansi #1',
    actionTarget: 'renovasi',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung buka HP → Renovasi untuk Bangun Lantai 2 Blok A',
    dismissLabel: 'Nanti Saja',
    text: (kos, player) =>
      `"Wah mantap, ${player}! Semua kamar lantai dasar ${kos} (101–103) sudah penuh dan 5 kebutuhan pokoknya lengkap semua. Sekarang kamu sudah bisa Bangun Lantai 2 Blok A (+3 kamar 201–203)!"`,
  },
  {
    id: 'lahan_baru',
    role: 'Ketua RT 04 · Kabar Ekspansi #2',
    actionTarget: 'adjacent_lot',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung ke depan Papan Tanah Dijual Blok B biar tinggal beli',
    dismissLabel: 'Nanti Saja',
    text: (kos, player) =>
      `"Luar biasa, ${player}! Lantai 2 Blok A ${kos} (201–203) sudah penuh dan 5 kebutuhan pokoknya lengkap. Lahan Blok B di sebelah kanan sekarang resmi terbuka dan siap dibeli!"`,
  },
  {
    id: 'lift',
    role: 'Ketua RT 04 · Kabar Ekspansi #3',
    actionTarget: 'renovasi',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung buka HP → Renovasi untuk Pasang Lift Antar Lantai',
    dismissLabel: 'Nanti Saja',
    text: (_kos, player) =>
      `"Selamat, ${player}! Lantai 2 Blok B (401–403) sudah berdiri dan mulai terisi penghuni. Sekarang kamu sudah bisa Pasang Lift Antar Lantai biar anak kos makin nyaman!"`,
  },
  {
    id: 'blok_b_lantai_2',
    role: 'Ketua RT 04 · Kabar Ekspansi #4',
    actionTarget: 'renovasi',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung buka HP → Renovasi untuk Bangun Lantai 2 Blok B',
    dismissLabel: 'Nanti Saja',
    text: (_kos, player) =>
      `"Keren banget, ${player}! Kamar Blok B Lantai 1 (301–303) sudah penuh dan 5 kebutuhan pokoknya lengkap. Sekarang saatnya Bangun Lantai 2 Blok B (+3 kamar 401–403 + jembatan balkon)!"`,
  },
  {
    id: 'laundry',
    role: 'Ketua RT 04 · Kabar Usaha #5',
    actionTarget: 'side_business',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung buka menu Buka Usaha Laundry Kiloan',
    dismissLabel: 'Nanti Saja',
    text: (_kos, player) =>
      `"Bagus, ${player}! Kang Ujang sudah menjaga kos dan Lahan Blok B juga sudah siap. Syarat Buka Usaha Laundry Kiloan sudah terpenuhi — mau langsung buka sekarang?"`,
  },
  {
    id: 'laundry_mewah',
    role: 'Ketua RT 04 · Kabar Usaha #6',
    actionTarget: 'renovasi',
    actionLabel: 'Upgrade Sekarang',
    actionSublabel: 'Langsung buka HP → Renovasi untuk Upgrade Laundry Premium',
    dismissLabel: 'Nanti Saja',
    text: (kos, player) =>
      `"Laundry Kiloan ${kos} makin ramai sampai tembus 10+ pelanggan dan Mbak Rini sudah sigap membantu, ${player}! Sekarang kamu sudah memenuhi syarat Upgrade Laundry Premium ke gedung besar!"`,
  },
];

function isExpansionReminderReady(state: GameState, id: ExpansionReminderId): boolean {
  switch (id) {
    case 'lantai_2':
      return !state.upgrades.lantai_2 && canBuildFloor2(state);
    case 'lahan_baru':
      return !state.upgrades.lahan_baru && canOpenBlockB(state);
    case 'lift':
      return !state.upgrades.lift && canBuildLift(state);
    case 'blok_b_lantai_2':
      return !state.upgrades.blok_b_lantai_2 && canBuildBlockBFloor2(state);
    case 'laundry':
      return state.sideBusiness !== 'laundry' && canOpenLaundry(state);
    case 'laundry_mewah':
      return !state.upgrades.laundry_mewah && canUpgradeLaundryMewah(state);
  }
}

/** Ambil dialog pengingat Pak RT Hendra berikutnya yang syaratnya baru terpenuhi & belum pernah tampil. */
export function getNextExpansionReminder(state: GameState): ExpansionReminderSpec | null {
  const seen = state.seenExpansionReminders ?? [];
  for (const spec of EXPANSION_REMINDER_SPECS) {
    if (seen.includes(spec.id)) continue;
    if (isExpansionReminderReady(state, spec.id)) return spec;
  }
  return null;
}
