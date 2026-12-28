// F6-12: sapaan ringan mengikuti profesi, sifat, waktu, dan cuaca.
// Dipakai dalam pool mood yang sudah ada, tanpa mengambil alih keluhan/tagihan.
import type { GameState, TenantData } from '../../types.ts';
import { tenantMoodLines, type TenantMoodLook } from './tenantMood.ts';

export function contextualTenantLines(
  tenant: TenantData,
  mood: TenantMoodLook,
  hour: number,
  weather: GameState['weather']
): readonly string[] {
  const lines = [...tenantMoodLines(mood.id)];
  const band = hour < 11 ? 'pagi' : hour < 15 ? 'siang' : hour < 18.5 ? 'sore' : 'malam';
  const activity = tenant.activity ?? 'in_room';
  const intro = `Selamat ${band}, Juragan.`;
  const moodTail = mood.tone === 'negatif' ? 'Belakangan ini saya masih kurang nyaman.'
    : mood.id === 'lelah' ? 'Saya ingin istirahat sebentar.'
      : 'Juragan sendiri gimana kabarnya?';
  if (tenant.archetype === 'mahasiswa') lines.push(`${intro} Baru baca dua halaman catatan kuliah, eh, sudah ngantuk. ${moodTail}`);
  else if (tenant.archetype === 'karyawan') lines.push(`${intro} Tadi teman kerja tanya soal kos di sini. ${moodTail}`);
  else if (tenant.archetype === 'gamer') lines.push(`${intro} Kalau suara main saya kedengaran dari luar, bilang, ya. ${moodTail}`);
  else if (tenant.archetype === 'anak_rantau') lines.push(`${intro} Baru ditelepon Ibu. Yang ditanya duluan selalu “Sudah makan belum?” ${moodTail}`);
  else if (tenant.archetype === 'wfh' || tenant.archetype === 'desainer' || tenant.archetype === 'kreator') {
    lines.push(`${intro} Kerja dari kamar bikin saya suka lupa waktu. ${moodTail}`);
  } else lines.push(`${intro} ${moodTail}`);

  if (tenant.trait === 'rapi') lines.push(`Saya usahakan kamar tetap rapi, Juragan. ${moodTail}`);
  else if (tenant.trait === 'ramah') lines.push(`Senang Juragan mampir. ${moodTail}`);
  else if (tenant.trait === 'pelit') lines.push(`Lagi hitung pengeluaran bulanan, Juragan. ${moodTail}`);
  else if (tenant.trait === 'berisik') lines.push(`Saya coba jaga suara supaya tetangga nyaman. ${moodTail}`);
  else if (tenant.trait === 'jorok') lines.push(`Saya perlu luangin waktu beres-beres kamar. ${moodTail}`);

  if (weather === 'rain') lines.push(`Hujan begini jadi pengin mi kuah pakai telur, Juragan. ${moodTail}`);
  else if (weather === 'cloudy') lines.push(`Wah, mendung. Semoga jemuran keburu kering. ${moodTail}`);
  if (activity === 'chatting_yard' || activity === 'garden_bench') lines.push(`Anginnya enak di sini. Duduk sebentar, yuk. ${moodTail}`);
  if (mood.tone === 'positif' && tenant.matchScore > 0) lines.push('Suka banget sama kamar dan dekorasinya, Juragan. Betah deh!');
  return lines;
}
