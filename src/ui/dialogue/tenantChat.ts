import type { TenantData } from '../../types.ts';
import type { DialogueOpenConfig } from './NpcDialogueUI.ts';

type Exchange = readonly [string, string, string, string, string];

function topic(t: TenantData, day: number, roomId: number): Exchange {
  if ((t.satisfaction ?? 72) < 45) return [
    'Juragan, akhir-akhir ini saya agak susah betah. Boleh cerita sebentar?',
    'Boleh. Aku dengerin, kok.', 'Makasih, Juragan. Saya sempat bingung mau mulai cerita dari mana.',
    'Mau istirahat dulu?', 'Iya, kayaknya saya perlu waktu sebentar. Makasih sudah mampir, ya.',
  ];
  const pick = (day + roomId) % 3;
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
  if (t.archetype === 'mahasiswa') return [
    'Catatan kuliah saya penuh gambar kucing, Juragan. Niatnya cuma satu di pojok.',
    'Sekarang ada berapa?', 'Satu kelas, Juragan. Lengkap sama dosennya!',
    'Boleh lihat gambarnya?', 'Boleh, tapi jangan ketawa, ya. Yang ini mirip banget sama dosen saya.',
  ];
  if (t.archetype === 'gamer') return [
    'Tadi hampir menang, Juragan. Tinggal satu langkah, eh, malah salah pencet.',
    'Besok coba lagi, yuk.', 'Boleh! Nanti saya ajarin dulu tombolnya biar nggak kayak saya.',
    'Istirahat dulu, ya.', 'Iya, jempol saya juga kayaknya minta libur.',
  ];
  return [
    'Tadi saya dengar orang bersenandung waktu nyapu. Sekarang lagunya nyangkut di kepala.',
    'Jangan-jangan itu aku.', 'Pantes suaranya akrab! Besok lanjut bait keduanya, ya.',
    'Lagunya apa, tuh?', 'Nah, itu dia. Saya cuma ingat bagian “la la la”-nya.',
  ];
}

export function openTenantChat(
  t: TenantData, day: number, roomId: number, menu: DialogueOpenConfig,
  open: (cfg: DialogueOpenConfig) => void, leave: () => void
): void {
  const [text, a, replyA, b, replyB] = topic(t, day, roomId);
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
