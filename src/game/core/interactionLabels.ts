// Label prompt yang menyesuaikan keadaan objek (bukan teks statis):
// - Pintu kamar kosong → "Periksa Kamar N", terisi → buka/tutup pintu kamarnya.
// - Lampu kamar → "Perbaiki Lampu" hanya saat rusak, selain itu "Sakelar Lampu".
// Murni (tanpa DOM/THREE) supaya bisa dites & dipanggil tiap frame tanpa alokasi.

import type { GameState, InteractableInfo } from '../../types.ts';

export function resolveInteractionLabel(
  info: InteractableInfo,
  state: Pick<GameState, 'rooms'>
): string {
  if (info.roomIndex === undefined) return info.label;
  const room = state.rooms[info.roomIndex];
  if (!room) return info.label;

  if (info.kind === 'door') {
    // Kamar kosong: pemain membuka pintu untuk memeriksa kamarnya.
    if (!room.tenant) return `Periksa Kamar ${room.id}`;
    return room.doorOpen ? `Tutup Pintu Kamar ${room.id}` : `Buka Pintu Kamar ${room.id}`;
  }

  if (info.kind === 'lamp' && info.id.startsWith('lamp_') && !info.id.startsWith('lamp_switch_')) {
    // Bohlam kamar: aksi "Perbaiki" hanya saat rusak; sakelar lampu sudah punya labelnya sendiri.
    return room.lampBroken ? `Perbaiki Lampu Kamar ${room.id}` : `Sakelar Lampu Kamar ${room.id}`;
  }

  return info.label;
}
