// Katalog skenario Mode Tes (pure data): titik mulai yang bisa dipilih pemain
// tanpa harus memainkan gim dari awal. Dipakai UI Pengaturan & layar judul.

export type TestModeVariant =
  | 'money-only'
  | 'blok-a-full'
  | 'blok-a-lt2-full'
  | 'all-full'
  | 'unlock-all';

/** Konfigurasi bebas Mode Tes (ala custom room): pemain mencentang sendiri isinya. */
export interface TestScenarioConfig {
  /** Saldo Rp50jt + bebas uang selama Mode Tes. */
  moneyUnlimited: boolean;
  /** Nomor kamar yang mulai dalam keadaan terisi penghuni (101-103, 201-203, 301-303, 401-403). */
  filledRoomIds: number[];
  /** Kamar terisi mulai dengan semua furnitur lengkap. */
  furnitureComplete: boolean;
  /** Kang Ujang (penjaga kos) langsung direkrut. */
  staffHired: boolean;
  /** Laundry Kiloan langsung dibangun (butuh Blok B + penjaga). */
  laundryOpen: boolean;
}

export const TEST_CUSTOM_ROOM_CHOICES: ReadonlyArray<{ id: number; label: string }> = [
  { id: 101, label: '101' }, { id: 102, label: '102' }, { id: 103, label: '103' },
  { id: 201, label: '201' }, { id: 202, label: '202' }, { id: 203, label: '203' },
  { id: 301, label: '301' }, { id: 302, label: '302' }, { id: 303, label: '303' },
  { id: 401, label: '401' }, { id: 402, label: '402' }, { id: 403, label: '403' },
];

export const TEST_SCENARIOS: ReadonlyArray<{ id: TestModeVariant; label: string; desc: string }> = [
  { id: 'money-only', label: '💰 Duit Saja', desc: 'Saldo Rp50jt, semua aset dibeli sendiri dari awal.' },
  { id: 'blok-a-full', label: '🏠 Blok A Penuh', desc: 'Kamar 101–103 terisi + furnitur lengkap. Siap uji syarat Lantai 2.' },
  { id: 'blok-a-lt2-full', label: '🏢 Blok A Lt.2 Penuh', desc: 'Lantai 2 dibangun, semua kamar Blok A terisi & furnitur lengkap. Siap uji Blok B.' },
  { id: 'all-full', label: '🏙️ Semua Blok Penuh', desc: 'Blok A + B + Lt.2 kedua blok dibangun & penuh, penjaga direkrut, laundry siap dibuka lewat papan.' },
  { id: 'unlock-all', label: '✨ Showcase Lengkap', desc: 'Semua upgrade terbuka + demo penghuni, ojol, & laundry aktif.' },
];
