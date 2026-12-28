import type { DialogueOpenConfig } from './NpcDialogueUI.ts';

const chats = [
  {
    line: 'Juragan, sambalnya sedikit aja, ya? Kemarin bilang begitu, eh, nambah tiga kali!',
    replies: [
      ['Hehe, malam ini dua kali aja, Bu.', 'Dua kali, ya? Sini, Ibu kasih mangkuk kecil sendiri. Biar nggak bolak-balik.'],
      ['Salah rempeyeknya, Bu. Enak banget!', 'Oh, pantes! Tiap Juragan mampir, yang tinggal di kaleng cuma remahannya.'],
    ],
  },
  {
    line: 'Tadi ada anak kos makan di sini sambil telepon ibunya. Katanya, biar serasa makan bareng di rumah.',
    replies: [
      ['Dulu aku juga begitu, Bu.', 'Iya, Ibu ingat. Kadang Ibu juga ikut disapa dari seberang telepon, kan?'],
      ['Besok aku ajak makan bareng, deh.', 'Duduk di ujung sini aja, ya. Kalau kurang kursi, panggil Ibu.'],
    ],
  },
  {
    line: 'Juragan, ini rantangnya dibawa pulang, ya. Tadi Ibu masak sayur asem kebanyakan.',
    replies: [
      ['Kok tahu aku suka sayur asem, Bu?', 'Lha, tiap Ibu masak sayur asem, Juragan selalu tanya, “Jagungnya masih ada, Bu?”'],
      ['Besok aku balikin isi pisang goreng, ya?', 'Kalau begitu, besok kita makan di teras. Tehnya biar Ibu yang bikin.'],
    ],
  },
] as const;

interface ChatHost {
  openRpgDialogue(config: DialogueOpenConfig): void;
  openBuDewiWarungModal(): void;
  closeModal(): void;
}

/** Obrolan santai berganti tiap malam, terpisah dari hadiah dan progres episode. */
export function openWarungChat(host: ChatHost, day: number): void {
  const chat = chats[(day - 1) % chats.length];
  const speaker = {
    speakerName: 'Bu Dewi',
    speakerRole: 'Warung Pecel',
    portrait: {
      gender: 'female', outfitStyle: 'batik', accessory: 'none',
      skinColor: 0xe6b89c, hairColor: 0x1c1917, shirtColor: 0xd97706, pantsColor: 0x1e293b,
      customGlbUrl: './models/smooth/bu-dewi.glb',
    },
  } as const;
  host.openRpgDialogue({
    ...speaker,
    text: chat.line,
    choices: chat.replies.map(([label, text], index) => ({
      label,
      tone: index === 0 ? 'primary' : 'default',
      onSelect: () => host.openRpgDialogue({
        ...speaker,
        text,
        choices: [
          { label: 'Lihat menu dulu, Bu.', tone: 'primary', onSelect: () => host.openBuDewiWarungModal() },
          { label: 'Aku pamit dulu, ya, Bu.', onSelect: () => host.closeModal() },
        ],
      }),
    })),
  });
}
