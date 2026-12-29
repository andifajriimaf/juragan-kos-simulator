import type { TenantMoodId } from '../../game/tenant/tenantMood.ts';
import type { TenantData } from '../../types.ts';
import type { DialogueOpenConfig } from './NpcDialogueUI.ts';

type Exchange = readonly [string, string, string, string, string];

interface ChatContext {
  mood: TenantMoodId;
  hearts: number;
}

function topic(t: TenantData, day: number, roomId: number, { mood, hearts }: ChatContext): Exchange {
  const turn = day + roomId;
  if (mood === 'kecewa' || mood === 'kesal' || (t.satisfaction ?? 72) < 45) {
    if (turn % 2 === 0) return [
      mood === 'kesal' ? 'Maaf, Juragan. Tadi saya agak ketus, ya? Lagi banyak pikiran.' : 'Saya sudah beberapa kali mau cerita, tapi bingung mulai dari mana.',
      'Pelan-pelan aja. Aku dengar.', 'Makasih, ya. Rasanya lebih ringan kalau ada yang mau dengar.',
      'Mau tenang dulu sebentar?', 'Iya, boleh. Nanti kalau sudah siap, saya cari Juragan.',
    ];
    return [
      'Juragan, akhir-akhir ini saya agak susah betah. Boleh cerita sebentar?',
      'Boleh. Aku dengerin, kok.', 'Makasih, Juragan. Saya sempat bingung mau mulai cerita dari mana.',
      'Mau istirahat dulu?', 'Iya, kayaknya saya perlu waktu sebentar. Makasih sudah mampir, ya.',
    ];
  }
  if (mood === 'lelah') return turn % 2 === 0 ? [
    'Tadi mau bikin teh, malah lupa masukin tehnya. Capek juga ternyata hari ini.',
    'Jadinya air hangat, dong?', 'Iya, hehe. Baru sadar pas sudah minum setengah gelas.',
    'Istirahat dulu aja, ya.', 'Iya, Juragan. Kayaknya bantal sudah manggil dari tadi.',
  ] : [
    'Juragan, kalau saya banyak menguap, jangan tersinggung, ya. Mata saya berat banget.',
    'Kita sambung lain kali, ya.', 'Makasih sudah ngerti. Saya rebahan dulu sebentar.',
    'Mau ditemani sebentar?', 'Boleh. Duduk diam sebentar juga enak, kok.',
  ];
  const pick = turn % 4;
  if (pick === 0 && hearts >= 4) return [
    'Tadi waktu telepon rumah, saya bilang, “Nanti kalau sudah pulang…” Padahal maksud saya pulang ke kos.',
    'Sudah serasa rumah sendiri, ya?', 'Iya. Ada yang nyapa begitu sampai. Hal kecil begitu yang bikin kangen.',
    'Terus kata orang rumah apa?', 'Ibu ketawa. Katanya, sekarang saya punya dua rumah.',
  ];
  if (pick === 0 && hearts >= 2) return [
    'Juragan, boleh minta pendapat? Saya mau kirim foto kos ke rumah.',
    'Coba dari teras pas sore.', 'Oh iya, cahayanya bagus. Ibu pasti suka.',
    'Ikut masuk fotonya juga, ya.', 'Hehe, betul. Yang paling pengin dilihat Ibu pasti anaknya.',
  ];
  if (pick === 1 && mood === 'ceria') return [
    'Juragan, tadi saya nemu uang di saku celana yang baru dicuci!',
    'Wah, rezeki anak kos!', 'Cukup buat beli gorengan. Mendadak pengin bakwan hangat.',
    'Uangnya ikut bersih, dong?', 'Bersih banget. Sekarang lagi saya jemur bareng kaus kaki!',
  ];
  if (pick === 0) return [
    'Tadi ada yang goreng bawang. Wanginya sampai sini, jadi ingat masakan rumah.',
    'Paling kangen masakan apa?', 'Nasi goreng ibu. Telurnya selalu dibikin garing di pinggir.',
    'Waduh, aku jadi lapar juga.', 'Hehe, kan? Padahal baru kecium bawangnya aja.',
  ];
  if (pick === 1) return [
    'Juragan, kalau lagi banyak pikiran biasanya ngapain?',
    'Duduk di teras sambil minum teh.', 'Boleh juga. Besok kalau lihat saya di teras, temani sebentar, ya.',
    'Aku biasanya telepon orang rumah.', 'Wah, iya. Sudah lama saya nggak dengar bapak cerita soal kebunnya.',
  ];
  if (pick === 2) return dailyLife[t.archetype];
  return [
    'Tadi saya dengar orang bersenandung waktu nyapu. Sekarang lagunya nyangkut di kepala.',
    'Jangan-jangan itu aku.', 'Pantes suaranya akrab! Besok lanjut bait keduanya, ya.',
    'Lagunya apa, tuh?', 'Nah, itu dia. Saya cuma ingat bagian “la la la”-nya.',
  ];
}

const dailyLife: Record<TenantData['archetype'], Exchange> = {
  mahasiswa: [
    'Catatan kuliah saya penuh gambar kucing, Juragan. Niatnya cuma satu di pojok.',
    'Sekarang ada berapa?', 'Satu kelas, Juragan. Lengkap sama dosennya!',
    'Boleh lihat gambarnya?', 'Boleh, tapi jangan ketawa, ya. Yang ini mirip banget sama dosen saya.',
  ],
  gamer: [
    'Tadi hampir menang, Juragan. Tinggal satu langkah, eh, malah salah pencet.',
    'Besok coba lagi, yuk.', 'Boleh! Nanti saya ajarin dulu tombolnya biar nggak kayak saya.',
    'Istirahat dulu, ya.', 'Iya, jempol saya juga kayaknya minta libur.',
  ],
  karyawan: [
    'Tadi di kantor ada yang bawa bekal persis punya saya. Kotaknya sama, warnanya juga sama.',
    'Sempat ketukar?', 'Hampir! Untung saya ingat, saya nggak bawa sambal sebanyak itu.',
    'Besok kasih nama, deh.', 'Iya, sekalian tulis “jangan lupa bawa pulang”. Sering ketinggalan juga, hehe.',
  ],
  anak_rantau: [
    'Tadi dengar orang ngobrol pakai bahasa kampung saya. Rasanya pengin ikut nimbrung.',
    'Jadi kenalan, nggak?', 'Jadi! Ternyata rumahnya cuma beda dua gang dari rumah nenek.',
    'Kangen rumah, ya?', 'Iya. Dengar logatnya sebentar saja rasanya sudah dekat lagi.',
  ],
  kreator: [
    'Akhirnya rekaman saya selesai. Ada suara tukang bakso lewat pas bagian penutup.',
    'Masuk rekaman juga?', 'Jelas banget! Malah lebih lantang dari suara saya.',
    'Biarkan aja, lucu tuh.', 'Iya, sekalian jadi tanda waktunya makan, hehe.',
  ],
  desainer: [
    'Saya lagi pilih warna buat poster. Menurut Juragan, hijau daun atau kuning mangga?',
    'Hijau daun, adem.', 'Iya, kayak lihat kebun habis hujan. Cocok buat latarnya.',
    'Kuning mangga, dong.', 'Wah, jadi kebayang judul besar warna kuning. Biar kelihatan dari jauh!',
  ],
  wfh: [
    'Enaknya kerja dari kamar, perjalanan ke kantor cuma tiga langkah.',
    'Kalau pulang kerja gimana?', 'Nah, itu susahnya. Laptop sudah tutup, kerjaan masih kepikiran.',
    'Sesekali cari angin, yuk.', 'Boleh. Sudah seharian pemandangannya layar sama tembok.',
  ],
};

export function openTenantChat(
  t: TenantData, day: number, roomId: number, menu: DialogueOpenConfig,
  open: (cfg: DialogueOpenConfig) => void, leave: () => void,
  context: ChatContext = { mood: 'tenang', hearts: 0 }
): void {
  const [text, a, replyA, b, replyB] = topic(t, day, roomId, context);
  const { speakerName, speakerRole, portrait, portraitImage } = menu;
  const speaker = { speakerName, speakerRole, portrait, portraitImage };
  const answer = (reply: string) => open({
    ...speaker, text: reply,
    choices: [
      { label: 'Ada yang mau kubahas.', tone: 'primary', onSelect: () => open(menu) },
      { label: 'Aku pamit dulu, ya.', onSelect: leave },
    ],
  });
  open({
    ...speaker, text,
    choices: [
      { label: a, tone: 'primary', onSelect: () => answer(replyA) },
      { label: b, onSelect: () => answer(replyB) },
    ],
  });
}
