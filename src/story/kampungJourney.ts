import type { GameState } from '../types.ts';
import { getSeasonalFestivalForDay } from './events.ts';
import { warungSpecial } from '../game/sideZone/warungSpecial.ts';
import { getDailyHotItem } from '../game/sideZone/shippingBinRules.ts';

const chapters: [number, string, string][] = [
  [5, 'Pulang ke Kampung', 'Dulu Ayah membuka gerbang ini tiap pagi. Sekarang giliranmu menyambut penghuni.'],
  [10, 'Rumah Kedua', 'Kenali selera penghuni sebelum menambah kamar di lantai dua.'],
  [15, 'Harapan Baru', 'Ikuti festival bersama warga untuk merayakan hidupnya kembali kos keluarga.'],
  [20, 'Tetangga dan Persaingan', 'Siapkan lahan Blok B agar lebih banyak penghuni bisa tinggal di sini.'],
  [30, 'Merintis Usaha', 'Pastikan penghuni Blok B bisa menggunakan layanan laundry.'],
  [40, 'Keluarga Besar Kos', 'Tambah ruang untuk tetangga baru di lantai dua Blok B.'],
  [50, 'Perubahan RT 04', 'Jadikan halaman tempat warga berkumpul di tepi kolam koi.'],
  [60, 'Juragan Terkenal', 'Pelanggan datang dari luar RT. Siapkan layanan laundry premium.'],
  [70, 'Jejak Keluarga', 'Saat memilih wajah baru kos, ingat teras tempat Ayah menerima tamu.'],
  [80, 'Kampung Impian', 'Bisakah semua kamar terisi tanpa kehilangan kehangatan rumah?'],
  [90, 'Ujian Terbesar', 'Bawa nama baik RT 04 ke seluruh kota.'],
  [99, 'Warisan Juragan', 'Ingat para penghuni dan alumni yang membuat kos keluarga terasa seperti rumah.'],
  [100, 'Legenda Juragan Kampung', 'Dari tiga kamar peninggalan orang tua, tumbuh keluarga besar RT 04.'],
];

export function journeyChapter(level: number) {
  const [end, title, goal] = chapters.find(([end]) => level <= end) ?? chapters[chapters.length - 1];
  return { end, title, goal };
}

export function tomorrowNews(st: GameState): string {
  const day = st.day + 1;
  const event = getSeasonalFestivalForDay(day);
  if (event) return 'Besok · ' + event.festival.title;
  if (day % 2 === 0) return 'Besok Bu Dewi butuh ' + warungSpecial(st, day).ingredients;
  const item = getDailyHotItem(day, st);
  return 'Besok · ' + item.label + ' +' + Math.round(item.bonusRate * 100) + '% di Kotak Kirim';
}
