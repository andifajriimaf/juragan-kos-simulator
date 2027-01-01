import type { GameState } from '../../types';
import { ensureStoryProgress } from '../../story/story';
import { getEndingSummary, recordEndingAtMilestone } from '../../story/endings';
import {
  addNpcAffinity,
  applyNpcGift,
  canGiftNpcToday,
  formatHeartMeter,
  getAvailableGiftItems,
  getNpcAffinity,
  type VillageNpcId,
} from '../../story/friendship';
import type { QuaterniusCharOptions } from '../../world/QuaterniusCharacterLoader';
import type { DialogueChoice } from './NpcDialogueUI';
import { escapeHtml } from '../html';
import { sfx } from '../../audio';

export interface StoryEpisodesHost {
  getState(): GameState;
  openRpgDialogue(opts: {
    speakerName: string;
    speakerRole?: string;
    text: string;
    portrait?: QuaterniusCharOptions & { isPakRt?: boolean };
    portraitImage?: string;
    choices: DialogueChoice[];
  }): void;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  openStoryChaptersModal(): void;
  clampRating(delta: number): void;
  adjustReputation?(delta: number): void;
  adjustTenantSatisfaction(tenant: NonNullable<GameState['rooms'][number]['tenant']>, delta: number): void;
  logBankTx?(title: string, amount: number, category: 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya'): void;
  spawnPlayerFeedback(kind: 'cash' | 'sparkle' | 'heart' | 'dust' | 'alert'): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  save(): void;
  syncAndSave(): void;
}

/** Dialog kunjungan & perkembangan rivalitas Juragan Somad (Kos Melati). */
export function openRivalSomadVisitDialogue(host: StoryEpisodesHost): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  const alreadyDefeated =
    Boolean(sp.kosMelatiDefeated) || Boolean(sp.seenMilestones?.includes('rival_act3_defeat'));
  const stage = alreadyDefeated ? 3 : (sp.rivalSomadStage ?? 0);
  const kosName = state.kosName || 'Kos Berkah';
  const portrait: QuaterniusCharOptions = {
    gender: 'male',
    outfitStyle: 'batik',
    accessory: 'glasses',
    skinColor: 0xd69e72,
    hairColor: 0x1c1917,
    shirtColor: 0x7f1d1d,
    pantsColor: 0x0f172a,
    customGlbUrl: './models/smooth/juragan-somad.glb',
    customGlbHeight: 1.74,
  };

  const finishStage = (nextStage: number, ratingDelta: number, satDelta: number, toastMsg: string) => {
    sp.rivalSomadStage = nextStage;
    if (nextStage >= 3) sp.kosMelatiDefeated = true;
    if (ratingDelta !== 0) host.clampRating(ratingDelta);
    if (satDelta !== 0) {
      state.rooms.forEach((r) => {
        if (r.tenant) host.adjustTenantSatisfaction(r.tenant, satDelta);
      });
    }
    sfx.playBell();
    host.spawnPlayerFeedback('sparkle');
    host.closeModal();
    host.toast(toastMsg);
    host.syncAndSave();
  };

  if (stage === 0) {
    host.openRpgDialogue({
      speakerName: 'Juragan Somad',
      speakerRole: 'Pemilik Kos Melati (Rival)',
      portrait,
      text: `"Hehehe... jadi ini ${kosName} yang katanya mulai ramai? Jujur aja ya, bangunan warisan begini susah bersaing sama Kos Melati saya. Gimana kalau tanah ini saya beli murah aja sebelum kamu capek ngurus?"`,
      choices: [
        {
          label: 'Tolak tegas! Kosan ini bakal lebih besar dari Kos Melati!',
          sublabel: 'Tunjukkan tekadmu menghadapi rival',
          tone: 'primary',
          onSelect: () =>
            finishStage(1, 0, 0, 'Juragan Somad pergi sambil mendengus! Persaingan resmi dimulai.'),
        },
        {
          label: 'Senyumin aja: "Doain aja ya Pak, rezeki nggak ketukar."',
          sublabel: 'Tanggapi dengan santai & ramah (+4% kepuasan penghuni)',
          tone: 'success',
          onSelect: () =>
            finishStage(1, 0, 4, 'Sikap tenangnya bikin anak kos makin hormat! (+4% kepuasan penghuni)'),
        },
      ],
    });
    return;
  }

  if (stage === 1) {
    const stage1Opening = state.upgrades.lahan_baru
      ? state.sideBusiness !== 'none'
        ? 'Wah, berani juga kamu buka Blok B & usaha sampingan ya!'
        : 'Wah, berani juga kamu perluas lahan sampai Blok B ya!'
      : 'Wah, makin ramai dan rapi aja nih kosanmu!';
    host.openRpgDialogue({
      speakerName: 'Juragan Somad',
      speakerRole: 'Pemilik Kos Melati (Rival)',
      portrait,
      text: `"${stage1Opening} Awas aja, minggu ini Kos Melati bakal pasang spanduk diskon besar-besaran biar calon anak kos pindah ke tempat saya semua!"`,
      choices: [
        {
          label: 'Fokus jaga kualitas & kenyamanan kamar kami!',
          sublabel: 'Tidak ikut perang harga',
          tone: 'primary',
          onSelect: () =>
            finishStage(2, 0, 2, 'Kualitas bicara! Kamu tetap fokus menjaga kenyamanan kos.'),
        },
        {
          label: 'Ajak anak kos kumpul di teras biar makin kompak!',
          sublabel: 'Pererat suasana kekeluargaan (+8% kepuasan semua penghuni)',
          tone: 'success',
          onSelect: () =>
            finishStage(2, 0, 8, 'Anak kos makin betah & solid mendukung kosmu! (+8% kepuasan)'),
        },
      ],
    });
    return;
  }

  host.openRpgDialogue({
    speakerName: 'Juragan Somad',
    speakerRole: 'Pemilik Kos Melati (Mantan Rival)',
    portrait,
    text: `"Jujur... saya datang bukan buat ngejek lagi. Rating ${kosName} sekarang nyalip Kos Melati, anak-anak kos di sini juga kelihatan betah banget. Maaf ya dulu sempat ngeremehin. Boleh kapan-kapan saya belajar cara ngelola kos dari kamu?"`,
    choices: [
      {
        label: 'Tentu Pak Somad! Mari sama-sama majuin lingkungan sini!',
        sublabel: 'Rivalitas berakhir damai · +6% kepuasan penghuni',
        tone: 'success',
        onSelect: () =>
          finishStage(3, 0, 6, 'Juragan Somad resmi mengakui kehebatanmu! Rivalitas berakhir penuh hormat.'),
      },
    ],
  });
}

/** Episode cerita Bu Dewi (Warung Pecel, 3 episode). */
export function openBuDewiStoryEpisode(host: StoryEpisodesHost, ep: number): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  const portrait: QuaterniusCharOptions = {
    gender: 'female',
    outfitStyle: 'batik',
    accessory: 'none',
    skinColor: 0xe6b89c,
    hairColor: 0x1c1917,
    shirtColor: 0xd97706,
    pantsColor: 0x1e293b,
    customGlbUrl: './models/smooth/bu-dewi.glb',
  };
  const stories = [
    {
      title: 'Episode 1/3 — Awal Tenda Pecel',
      text: `"Makasih ya Juragan sering mampir & bantu beliin titipan anak kos. Dulu warung ini saya buka nekat modal kompor pinjaman biar anak saya, Raka, bisa lanjut kuliah teknik di Jogja. Sejak kosan Juragan ramai, alhamdulillah tiap malam dagangan hampir selalu habis."`,
      reply: 'Semangat terus Bu Dewi! Anak kos sini juga doyan banget sambalnya.',
      toast: 'Cerita Bu Dewi Ep. 1 selesai! Keakraban lingkungan meningkat (+0,05★ Rating).',
      rating: 0.05,
      sat: 0,
    },
    {
      title: 'Episode 2/3 — Rahasia Sambal Terasi',
      text: `"Ssst, Juragan tahu nggak kenapa anak kos pada ketagihan pecel lele sini? Terasinya saya sangrai pelan pakai daun jeruk purut resep almarhumah ibu saya! Malam ini saya kasih bonus sambal ekstra buat semua penghuni kos Juragan deh!"`,
      reply: 'Wah pasti anak-anak kos pada senang banget nih, Bu!',
      toast: 'Bonus sambal spesial Bu Dewi bikin semua anak kos senang (+6% kepuasan & +0,06★ Rating)!',
      rating: 0.06,
      sat: 6,
    },
    {
      title: 'Episode 3/3 — Kabar Wisuda Raka',
      text: `"Juragan!! Alhamdulillah... tadi sore Raka nelepon, dia resmi lulus cum laude! Semua berkat doa dan pelanggan setia dari kosan Juragan juga. Doain ya, sebentar lagi tenda ini bisa jadi rumah makan kecil bareng anak saya!"`,
      reply: 'Alhamdulillah, selamat ya Bu Dewi! Ikut bangga banget!',
      toast: 'Kisah Bu Dewi tuntas (3/3)! Reputasi kos sebagai tetangga baik melonjak (+0,12★ Rating)!',
      rating: 0.12,
      sat: 5,
    },
  ];
  const s = stories[Math.min(stories.length - 1, ep)];
  host.openRpgDialogue({
    speakerName: 'Bu Dewi',
    speakerRole: `Pemilik Warung Pecel · ${s.title}`,
    portrait,
    text: s.text,
    choices: [
      {
        label: s.reply,
        tone: 'success',
        onSelect: () => {
          sp.buDewiEpisode = Math.max(sp.buDewiEpisode ?? 0, ep + 1);
          addNpcAffinity(state, 'bu_dewi', 15);
          host.clampRating(s.rating);
          if (s.sat > 0) {
            state.rooms.forEach((r) => {
              if (r.tenant) host.adjustTenantSatisfaction(r.tenant, s.sat);
            });
          }
          sfx.playBell();
          host.spawnPlayerFeedback('heart');
          host.closeModal();
          host.toast(s.toast);
          host.syncAndSave();
        },
      },
    ],
  });
}

/** Episode cerita Kang Ujang (Penjaga Kos, 3 episode). */
export function openKangUjangStoryEpisode(host: StoryEpisodesHost, ep: number): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  const portrait: QuaterniusCharOptions = {
    gender: 'male',
    outfitStyle: 'polo',
    accessory: 'cap',
    skinColor: 0xd69e72,
    hairColor: 0x1c1917,
    shirtColor: 0x15803d,
    pantsColor: 0x1e293b,
  };
  const stories = [
    {
      title: 'Episode 1/3 — Kenangan Kos Warisan',
      text: `"Dulu waktu kosan ini baru 3 kamar dan temboknya masih kusam, almarhum pemilik lama sering bilang ke saya: 'Jang, kosan kecil nggak apa-apa, yang penting penghuninya merasa punya rumah.' Lihat sekarang di tangan Juragan, rasanya beliau pasti senyum bangga."`,
      reply: 'Makasih udah cerita, Kang. Kita jaga amanah itu bareng-bareng ya.',
      toast: 'Cerita Kang Ujang Ep. 1 selesai! (+0,05★ Rating)',
      rating: 0.05,
      sat: 0,
    },
    {
      title: 'Episode 2/3 — Kejadian Paling Heboh',
      text: `"Hehe kalau diinget-inget lucu, Juragan. Dulu pernah ada anak kos panik jam 2 pagi gara-gara lupa naruh kunci kamar — kita bongkar taman sampai gerbang, eh ternyata kuncinya nyangkut di saku celana yang lagi dipakai sendiri!"`,
      reply: 'Hahaha ada-ada aja! Untung ada Kang Ujang yang sabar jaga malam.',
      toast: 'Obrolan akrab bareng Kang Ujang Ep. 2 selesai! (+4% kepuasan penghuni)',
      rating: 0.04,
      sat: 4,
    },
    {
      title: 'Episode 3/3 — Janji Penjaga Kos',
      text: `"Juragan, mau nanti kosan ini sampai 2 lantai, Blok B, atau buka cabang di mana pun, selama saya masih kuat pegang sapu dan senter ronda, saya siap jagain kosan ini sepenuh hati. Terima kasih sudah selalu menghargai kerja saya!"`,
      reply: 'Kang Ujang udah kayak keluarga sendiri di kos ini!',
      toast: 'Kisah Kang Ujang tuntas (3/3)! Semangat seluruh kos melonjak (+0,10★ Rating & +6% kepuasan)!',
      rating: 0.1,
      sat: 6,
    },
  ];
  const s = stories[Math.min(stories.length - 1, ep)];
  host.openRpgDialogue({
    speakerName: 'Kang Ujang',
    speakerRole: `Staf Penjaga Kos · ${s.title}`,
    portrait,
    text: s.text,
    choices: [
      {
        label: s.reply,
        tone: 'success',
        onSelect: () => {
          sp.kangUjangEpisode = Math.max(sp.kangUjangEpisode ?? 0, ep + 1);
          addNpcAffinity(state, 'kang_ujang', 15);
          host.clampRating(s.rating);
          if (s.sat > 0) {
            state.rooms.forEach((r) => {
              if (r.tenant) host.adjustTenantSatisfaction(r.tenant, s.sat);
            });
          }
          sfx.playBell();
          host.spawnPlayerFeedback('heart');
          host.closeModal();
          host.toast(s.toast);
          host.syncAndSave();
        },
      },
    ],
  });
}

/** Dialog selebrasi Pak RT saat milestone bab utama tercapai. */
export function openChapterCelebrationDialogue(host: StoryEpisodesHost, chapterId: number): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  if (!sp.celebratedChapters) sp.celebratedChapters = [];
  if (!sp.celebratedChapters.includes(chapterId)) sp.celebratedChapters.push(chapterId);
  host.save();
  const kosName = state.kosName || 'Kos Berkah';
  const pakRtPortrait: QuaterniusCharOptions & { isPakRt?: boolean } = {
    gender: 'male',
    outfitStyle: 'batik',
    accessory: 'glasses',
    skinColor: 0xd69e72,
    hairColor: 0x334155,
    shirtColor: 0x475569,
    pantsColor: 0x1e293b,
    isPakRt: true,
  };
  const map: Record<number, { role: string; text: string }> = {
    3: {
      role: 'Ketua RT 04 · Perayaan Lantai 1 Penuh',
      text: `"Selamat ya Juragan! Dari kos warisan yang dulu kumuh, sekarang seluruh kamar Lantai 1 ${kosName} sudah penuh & lingkungan gang ikut kelihatan bersih! Warga RT 04 bangga banget!"`,
    },
    10: {
      role: 'Ketua RT 04 · Peresmian Lantai 2',
      text: `"Luar biasa, Lantai 2 ${kosName} resmi berdiri megah! Dulu cuma mimpi dari 3 kamar warisan, sekarang jadi kosan bertingkat kebanggaan warga RT 04. Tetap jaga keakraban sama anak kos ya!"`,
    },
    13: {
      role: 'Ketua RT 04 · Juara Lomba Kos se-Kecamatan',
      text: `"SELAMAT JUARA 1!! Juri kecamatan sepakat ${kosName} menang telak di kategori kebersihan, estetika, dan keharmonisan penghuni! Siap menuju puncak Taipan Properti!"`,
    },
    20: {
      role: 'Ketua RT 04 · Ekspansi Blok B & Usaha RT 04',
      text: `"Hebat banget! Lahan sebelah akhirnya hidup jadi Blok B yang rame & asri! Bukan cuma cuan, tapi juga bikin RT 04 makin hidup bareng warga & anak kos sekitar."`,
    },
  };
  const info = map[chapterId];
  if (!info) {
    host.openStoryChaptersModal();
    return;
  }
  addNpcAffinity(state, 'pak_rt', 10);
  host.openRpgDialogue({
    speakerName: 'Pak RT Hendra',
    speakerRole: info.role,
    portrait: pakRtPortrait,
    text: info.text,
    choices: [
      {
        label: 'Terima kasih Pak RT Hendra! Ayo terus kembangkan kosan!',
        tone: 'success',
        onSelect: () => {
          host.closeModal();
          host.openStoryChaptersModal();
        },
      },
    ],
  });
}

/** Modal Epilog Ending Utama saat menyelesaikan Bab 15 — disatukan dengan 6 ending `endings.ts`. */
export function openEpilogueEndingModal(host: StoryEpisodesHost): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  sp.epilogueSeen = true;
  const summary = getEndingSummary(state);
  recordEndingAtMilestone(state, 'epilogue');
  host.save();
  const kosName = escapeHtml(state.kosName || 'Kos Berkah');
  const tenants = state.rooms.filter((r) => r.tenant).map((r) => r.tenant!);
  const endingTitle = escapeHtml(summary.title);
  const endingDesc = `${escapeHtml(summary.subtitle)} — ${escapeHtml(summary.body)}`;

  const tenantLines = tenants.map(
    (t) =>
      `<li><b>${escapeHtml(t.name)}</b> (${escapeHtml(t.archetypeLabel)}) — ${t.storyArcDone ? 'cerita pribadinya tuntas; siap melangkah ke masa depan' : t.storyArcFailed ? 'masih menyimpan kenangan yang belum selesai' : (t.satisfaction ?? 80) >= 75 ? 'merasa kos ini rumah kedua' : 'berharap keadaan kos makin baik'} · kepuasan <b>${Math.round(t.satisfaction ?? 80)}%</b>.</li>`
  );
  const npcLines = [
    (sp.buDewiEpisode ?? 0) >= 3
      ? '<li><b>Bu Dewi (Warung Pecel)</b> — anaknya Raka lulus cum laude & warung malamnya makin ramai berkat anak kosmu.</li>'
      : '<li><b>Bu Dewi (Warung Pecel)</b> — tetap setia menemani malam anak kos dengan pecel lele & sambal hangat.</li>',
    state.staffHired
      ? '<li><b>Kang Ujang (Staf Kos)</b> — tetap jadi penjaga paling setia yang membuat gerbang & halaman selalu aman.</li>'
      : '',
    (sp.mbakRiniEpisode ?? 0) >= 3
      ? '<li><b>Mbak Rini (Staf Laundry)</b> — sukses membangun layanan laundry andalan RT 04 dengan aroma lavender khasnya.</li>'
      : '',
    (sp.pakRtEpisode ?? 0) >= 3
      ? '<li><b>Pak RT Hendra (Ketua RT 04)</b> — bangga melihat amanah kos warisan orang tuamu tumbuh jadi kebanggaan kampung.</li>'
      : '',
    (sp.rivalSomadStage ?? 0) >= 3 || sp.kosMelatiDefeated
      ? '<li><b>Juragan Somad (Kos Melati)</b> — rivalitas berakhir damai; kini ia justru sering bertukar ilmu pengelolaan kos denganmu.</li>'
      : '',
  ]
    .filter(Boolean)
    .join('');

  host.openModal(
    '✨ Harapan Baru · Kos keluarga kembali hidup',
    `
      <div style="text-align:center;background:linear-gradient(135deg,#fef3c7,#fde68a);border:2px solid #f59e0b;border-radius:14px;padding:12px;margin-bottom:10px;">
        <div style="font-size:11px;font-weight:800;color:#92400e;letter-spacing:0.6px;text-transform:uppercase;">KISAH AWAL TUNTAS · HARI KE-${state.day}</div>
        <div style="font-size:17px;font-weight:900;color:#78350f;margin:4px 0;">${endingTitle.replace(/^Ending\s*[:–-]?\s*/i, "")}</div>
        <div style="font-size:12.5px;color:#451a03;line-height:1.45;">${endingDesc}</div>
        <div style="font-size:12px;margin-top:6px;">${state.tenantsServed} penghuni terlayani · ${sp.alumni?.length ?? 0} alumni · ${sp.completedCharacterArcs?.length ?? 0} arc tuntas</div>
      </div>
      <div style="font-size:12px;font-weight:800;color:#0f172a;margin-bottom:5px;">📖 Kabar Anak Kos ${kosName} & Sahabat Sekitar:</div>
      <ul style="margin:0 0 12px 16px;padding:0;font-size:12px;color:#334155;line-height:1.5;">
        ${tenantLines.join('')}
        ${npcLines}
      </ul>
      <button id="btn-epilogue-continue" class="btn-success" style="width:100%;font-weight:800;">
        Lanjut ke Level 16 · Tetangga dan Persaingan
      </button>
    `
  );
  document.getElementById('btn-epilogue-continue')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

/** Episode cerita Mbak Rini (Staf Laundry Kos, 3 episode). */
export function openMbakRiniStoryEpisode(host: StoryEpisodesHost, ep: number): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  const portrait: QuaterniusCharOptions = {
    gender: 'female',
    outfitStyle: 'polo',
    accessory: 'none',
    skinColor: 0xe6b89c,
    hairColor: 0x1c1917,
    shirtColor: 0x0284c7,
    pantsColor: 0x1e293b,
  };
  const stories = [
    {
      title: 'Episode 1/3 — Mesin Cuci Pertama',
      text: `"Makasih banget ya Juragan sudah percaya sama saya pegang laundry kos. Dulu sebelum di sini, saya cuci baju tetangga pakai papan gilesan sampai tangan pegal tiap malam. Sekarang bisa kerja teratur sambil tetap antar anak sekolah!"`,
      reply: 'Kerja Mbak Rini rapi banget, anak kos juga selalu puas!',
      toast: 'Cerita Mbak Rini Ep. 1 selesai! (+0,05★ Rating & kedekatan ♥ naik)',
      rating: 0.05,
      sat: 3,
    },
    {
      title: 'Episode 2/3 — Racikan Pewangi Rahasia',
      text: `"Juragan, tahu nggak kenapa anak kos suka banget bau cucian sini? Saya racik sedikit pewangi melati campur minyak kayu putih tipis — bikin baju nggak apek meski musim hujan! Hari ini sprei semua kamar saya kasih aroma spesial gratis!"`,
      reply: 'Wah perhatian banget, Mbak! Pasti kamar jadi makin wangi!',
      toast: 'Racikan pewangi Mbak Rini bikin seluruh kos wangi (+5% kepuasan & +0,06★ Rating)!',
      rating: 0.06,
      sat: 5,
    },
    {
      title: 'Episode 3/3 — Mimpi Laundry Andalan RT 04',
      text: `"Juragan, berkat gaji rutin dan bonus dari kosan ini, tabungan pendidikan anak saya akhirnya aman! Suatu hari nanti saya pengen bikin sudut setrika uap di sini jadi layanan laundry paling rapi se-RT 04. Terima kasih sudah jadi bos yang hangat!"`,
      reply: 'Ayo wujudkan bareng, Mbak Rini! Kos ini bangga punya Mbak.',
      toast: 'Kisah Mbak Rini tuntas (3/3)! (+0,10★ Rating & +6% kepuasan penghuni)!',
      rating: 0.1,
      sat: 6,
    },
  ];
  const s = stories[Math.min(stories.length - 1, ep)];
  host.openRpgDialogue({
    speakerName: 'Mbak Rini',
    speakerRole: `Staf Laundry Kos · ${s.title}`,
    portrait,
    text: s.text,
    choices: [
      {
        label: s.reply,
        tone: 'success',
        onSelect: () => {
          sp.mbakRiniEpisode = Math.max(sp.mbakRiniEpisode ?? 0, ep + 1);
          addNpcAffinity(state, 'mbak_rini', 15);
          host.clampRating(s.rating);
          if (s.sat > 0) {
            state.rooms.forEach((r) => {
              if (r.tenant) host.adjustTenantSatisfaction(r.tenant, s.sat);
            });
          }
          sfx.playBell();
          host.spawnPlayerFeedback('heart');
          host.closeModal();
          host.toast(s.toast);
          host.syncAndSave();
        },
      },
    ],
  });
}

/** Episode cerita Pak RT Hendra (Ketua RT 04 — Sejarah Kos Warisan, 3 episode). */
export function openPakRtStoryEpisode(host: StoryEpisodesHost, ep: number): void {
  const state = host.getState();
  const sp = ensureStoryProgress(state);
  const kosName = state.kosName || 'Kos Berkah';
  const portrait: QuaterniusCharOptions & { isPakRt?: boolean } = {
    gender: 'male',
    outfitStyle: 'batik',
    accessory: 'glasses',
    skinColor: 0xd69e72,
    hairColor: 0x334155,
    shirtColor: 0x475569,
    pantsColor: 0x1e293b,
    isPakRt: true,
  };
  const stories = [
    {
      title: 'Episode 1/3 — Awal Mula 3 Kamar Warisan',
      text: `"Nak, kamu tahu nggak dulu waktu almarhum bapakmu bangun 3 kamar pertama di sini, semen dan batanya kami angkut ramai-ramai sama warga RT 04? Beliau selalu bilang: 'Pak RT, nanti kalau anak perantau kemalaman cari tempat tinggal, suruh mampir sini dulu.'"`,
      reply: 'Baru tahu ceritanya, Pak RT... bikin makin sayang sama kos ini.',
      toast: 'Cerita Pak RT Hendra Ep. 1 selesai! (+0,05★ Rating & kedekatan ♥ naik)',
      rating: 0.05,
      sat: 3,
    },
    {
      title: 'Episode 2/3 — Kenangan Kerja Bakti Pertama',
      text: `"Dulu Kebun & Danau itu cuma semak belukar tempat anak-anak cari layangan putus. Waktu pertama kali dibersihkan bareng orang tuamu dan Bu Dewi, kami makan nasi bungkus sambil duduk di batu. Lihat sekarang makin asri, hati saya rasanya adem banget."`,
      reply: 'InsyaAllah kita rawat terus Kebun & Danau & RT 04 bareng-bareng, Pak!',
      toast: 'Cerita Pak RT Hendra Ep. 2 selesai! (+0,07★ Rating & +4% kepuasan penghuni)',
      rating: 0.07,
      sat: 4,
    },
    {
      title: 'Episode 3/3 — Amanah untuk Generasi Berikutnya',
      text: `"Melihat ${kosName} sekarang — anak kos rukun, warung Bu Dewi ramai, Kebun & Danau hidup — saya yakin almarhum orang tuamu tersenyum lega di atas sana. Kamu bukan cuma juragan kos, Nak, kamu sudah jadi penjaga kehangatan RT 04."`,
      reply: 'Terima kasih banyak sudah selalu membimbing saya, Pak RT Hendra!',
      toast: 'Kisah Pak RT Hendra tuntas (3/3)! (+0,12★ Rating & +8% kepuasan penghuni)!',
      rating: 0.12,
      sat: 8,
    },
  ];
  const s = stories[Math.min(stories.length - 1, ep)];
  host.openRpgDialogue({
    speakerName: 'Pak RT Hendra',
    speakerRole: `Ketua RT 04 · ${s.title}`,
    portrait,
    text: s.text,
    choices: [
      {
        label: s.reply,
        tone: 'success',
        onSelect: () => {
          sp.pakRtEpisode = Math.max(sp.pakRtEpisode ?? 0, ep + 1);
          addNpcAffinity(state, 'pak_rt', 15);
          host.clampRating(s.rating);
          if (s.sat > 0) {
            state.rooms.forEach((r) => {
              if (r.tenant) host.adjustTenantSatisfaction(r.tenant, s.sat);
            });
          }
          sfx.playBell();
          host.spawnPlayerFeedback('heart');
          host.closeModal();
          host.toast(s.toast);
          host.syncAndSave();
        },
      },
    ],
  });
}

/** Dialog kasih bingkisan (hasil kebun / ikan mancing / kopi hangat) & picu Heart Event ala Harvest Moon. */
export function openNpcGiftDialogue(
  host: StoryEpisodesHost,
  npcId: VillageNpcId,
  npcName: string,
  npcRole: string,
  portrait: QuaterniusCharOptions & { isPakRt?: boolean }
): void {
  const state = host.getState();
  const points = getNpcAffinity(state, npcId);
  const meter = formatHeartMeter(points);

  if (!canGiftNpcToday(state, npcId)) {
    host.openRpgDialogue({
      speakerName: npcName,
      speakerRole: `${npcRole} · Kedekatan ${meter}`,
      portrait,
      text: `"Terima kasih ya bingkisan tadi, masih hangat banget rasanya! Besok kalau mampir lagi kita ngobrol santai lagi ya."`,
      choices: [
        {
          label: 'Siap, sampai ketemu besok!',
          tone: 'primary',
          onSelect: () => host.closeModal(),
        },
      ],
    });
    return;
  }

  const items = getAvailableGiftItems(state);
  const choices: DialogueChoice[] = items.map((item) => ({
    label: item.label,
    sublabel: item.sublabel,
    tone: item.cost === 0 ? 'success' : 'primary',
    onSelect: () => {
      const res = applyNpcGift(state, npcId, item.id);
      if (!res.applied) {
        sfx.playAlert();
        host.toast(res.reactionText, 'warn');
        return true;
      }
      if (res.costPaid > 0) {
        host.logBankTx?.(`Bingkisan untuk ${npcName}`, -res.costPaid, 'lainnya');
      }
      sfx.playBell();
      host.spawnPlayerFeedback('heart');
      const newMeter = formatHeartMeter(res.pointsAfter);
      host.toast(`💝 ${npcName} senang sekali! Kedekatan ${newMeter} (+${res.delta})`, 'ok');
      host.syncAndSave();

      if (res.unlockedHeartEvent) {
        const he = res.unlockedHeartEvent;
        host.openRpgDialogue({
          speakerName: he.npcName,
          speakerRole: `${he.npcRole} · ${he.title}`,
          portrait,
          text: he.text,
          choices: [
            {
              label: 'Senang banget mendengarnya! ♥',
              sublabel: he.rewardText,
              tone: 'success',
              onSelect: () => {
                const sp = ensureStoryProgress(state);
                sp.seenHeartEvents ??= [];
                if (!sp.seenHeartEvents.includes(he.id)) {
                  sp.seenHeartEvents.push(he.id);
                }
                host.clampRating(he.ratingDelta);
                host.adjustReputation?.(he.reputationDelta);
                if (he.satisfactionAllDelta > 0) {
                  state.rooms.forEach((r) => {
                    if (r.tenant) host.adjustTenantSatisfaction(r.tenant, he.satisfactionAllDelta);
                  });
                }
                sfx.playBell();
                host.spawnPlayerFeedback('sparkle');
                host.toast(`✨ Heart Event ${he.npcName} selesai! (${he.rewardText})`, 'ok');
                host.closeModal();
                host.syncAndSave();
              },
            },
          ],
        });
        return;
      }

      host.openRpgDialogue({
        speakerName: npcName,
        speakerRole: `${npcRole} · Kedekatan ${newMeter}`,
        portrait,
        text: res.reactionText,
        choices: [
          {
            label: 'Sama-sama! Senang bisa berbagi.',
            tone: 'success',
            onSelect: () => host.closeModal(),
          },
        ],
      });
    },
  }));

  choices.push({
    label: 'Nanti saja',
    tone: 'default',
    onSelect: () => host.closeModal(),
  });

  host.openRpgDialogue({
    speakerName: npcName,
    speakerRole: `${npcRole} · Kedekatan ${meter}`,
    portrait,
    text: `Mau kasih bingkisan apa ke ${npcName} hari ini? (Hasil panen & ikan mancing Kebun & Danau bikin kedekatan ♥ naik lebih cepat!)`,
    choices,
  });
}
