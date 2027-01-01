// Jam operasional usaha (Laundry Kiloan & Warung Bu Dewi di seberang).
// Dipakai `main.ts` supaya aturan "buka/tutup" tidak ditulis ulang di banyak
// tempat dan tetap benar walau jam bukanya melewati tengah malam.

import { LAUNDRY_CLOSE_HOUR, LAUNDRY_OPEN_HOUR } from '../../data/data.ts';

// Sisakan waktu untuk membereskan warung sebelum jam kos berhenti pada 23.30.
export const BU_DEWI_ARRIVAL_HOUR = 16.25;
export const BU_DEWI_OPEN_HOUR = 17;
export const BU_DEWI_CLOSE_HOUR = 23;
export const BU_DEWI_HOURS = BU_DEWI_OPEN_HOUR + '.00–' + BU_DEWI_CLOSE_HOUR + '.00';

export function canStartWarungVisit(hour: number): boolean {
  return isWithinOpenHours(hour, BU_DEWI_OPEN_HOUR, BU_DEWI_CLOSE_HOUR - 0.5);
}

export function isBuDewiPreparing(hour: number): boolean {
  return isWithinOpenHours(hour, BU_DEWI_ARRIVAL_HOUR, BU_DEWI_OPEN_HOUR);
}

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

/** Jadwal Mbak Rini, terpisah dari papan buka/tutup Laundry. */
export function isRiniShiftTime(hour: number): boolean {
  return isWithinOpenHours(hour, LAUNDRY_OPEN_HOUR, LAUNDRY_CLOSE_HOUR);
}

/** Kang Ujang (penjaga kos) bertugas 06.00–23.00; di luar itu dia pulang. */
export function isKosGuardOnDutyTime(hour: number): boolean {
  return isWithinOpenHours(hour, KOS_GUARD_START_HOUR, KOS_GUARD_HOME_HOUR);
}

/** Warung Bu Dewi buka 17.00–23.00. */
export function isBuDewiOpenTime(hour: number): boolean {
  return isWithinOpenHours(hour, BU_DEWI_OPEN_HOUR, BU_DEWI_CLOSE_HOUR);
}
