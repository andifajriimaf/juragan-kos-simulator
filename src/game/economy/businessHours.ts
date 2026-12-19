// Jam operasional usaha (Laundry Kiloan & Warung Bu Dewi di seberang).
// Dipakai `main.ts` supaya aturan "buka/tutup" tidak ditulis ulang di banyak
// tempat dan tetap benar walau jam bukanya melewati tengah malam.

import { LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR } from '../../data/data.ts';

/** Jam Warung Bu Dewi di seberang: buka 17.00 sampai 03.00 (lewat tengah malam). */
export const BU_DEWI_OPEN_HOUR = 17;
export const BU_DEWI_CLOSE_HOUR = 3;

/** Jam kerja Kang Ujang (penjaga kos): masuk 06.00, jaga gerbang mulai 17.30, pulang 23.00. */
export const KOS_GUARD_START_HOUR = 6;
export const KOS_GUARD_NIGHT_SHIFT_HOUR = 17.5;
export const KOS_GUARD_HOME_HOUR = 23;

/**
 * Apakah `hour` (0–24, boleh lebih/negatif) ada di rentang jam buka.
 * `openHour > closeHour` berarti buka melewati tengah malam (mis. 17 → 3).
 */
export function isWithinOpenHours(hour: number, openHour: number, closeHour: number): boolean {
  const h = ((hour % 24) + 24) % 24;
  if (openHour === closeHour) return true;
  return openHour < closeHour ? h >= openHour && h < closeHour : h >= openHour || h < closeHour;
}

/** Laundry Kiloan buka 08.00–18.00 — sama dengan jam kerja staf Laundry (Mbak Rini). */
export function isLaundryOpenTime(hour: number): boolean {
  return isWithinOpenHours(hour, LAUNDRY_OPEN_HOUR, LAUNDRY_CLOSE_HOUR);
}

/** Kang Ujang (penjaga kos) bertugas 06.00–23.00; di luar itu dia pulang. */
export function isKosGuardOnDutyTime(hour: number): boolean {
  return isWithinOpenHours(hour, KOS_GUARD_START_HOUR, KOS_GUARD_HOME_HOUR);
}

/** Warung Bu Dewi buka 17.00–03.00. */
export function isBuDewiOpenTime(hour: number): boolean {
  return isWithinOpenHours(hour, BU_DEWI_OPEN_HOUR, BU_DEWI_CLOSE_HOUR);
}
