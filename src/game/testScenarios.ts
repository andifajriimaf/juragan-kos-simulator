// Katalog skenario Mode Tes (pure data): titik mulai yang bisa dipilih pemain
// tanpa harus memainkan gim dari awal. Dipakai UI Pengaturan & layar judul.

export type TestModeVariant =
  | 'money-only'
  | 'blok-a-full'
  | 'blok-a-lt2-full'
  | 'all-full'
  | 'unlock-all';

export const TEST_SCENARIOS: ReadonlyArray<{ id: TestModeVariant; label: string; desc: string }> = [
  { id: 'money-only', label: '💰 Duit Saja', desc: 'Saldo Rp50jt, semua aset dibeli sendiri dari awal.' },
  { id: 'blok-a-full', label: '🏠 Blok A Penuh', desc: 'Kamar 101–103 terisi + furnitur lengkap. Siap uji syarat Lantai 2.' },
  { id: 'blok-a-lt2-full', label: '🏢 Blok A Lt.2 Penuh', desc: 'Lantai 2 dibangun, semua kamar Blok A terisi & furnitur lengkap. Siap uji Blok B.' },
  { id: 'all-full', label: '🏙️ Semua Blok Penuh', desc: 'Blok A + B + Lt.2 kedua blok dibangun & penuh, penjaga direkrut, laundry buka.' },
  { id: 'unlock-all', label: '✨ Showcase Lengkap', desc: 'Semua upgrade terbuka + demo penghuni, ojol, & laundry aktif.' },
];
