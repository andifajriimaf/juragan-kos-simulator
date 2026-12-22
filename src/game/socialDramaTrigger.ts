import type { GameState } from '../types';
import {
  canTriggerDrama,
  computeDramaChance,
  pickDramaKind,
  recordDramaKind,
  relationBetween,
  type DramaKindId,
} from './tenant/dramaRules.ts';

export interface SocialDramaTriggerHost {
  readonly state: GameState;
  getEffectiveUnlockLevel(): number;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
}

const DRAMA_TEXTS: Record<DramaKindId, { title: string; build: (a: string, b: string, roomId: number) => string }> = {
  musik_malam: {
    title: 'Musik Kencang Tengah Malam',
    build: (a, b) => `${a} menyetel musik terlalu kencang sampai ${b} tidak bisa tidur!`,
  },
  rebutan_kamar_mandi: {
    title: 'Rebutan Kamar Mandi Pagi',
    build: (a, b) => `${a} & ${b} berebut kamar mandi pagi sampai salah satu kesiangan!`,
  },
  parkir_motor: {
    title: 'Motor Saling Menghalangi',
    build: (a, b) => `Motor ${a} menghalangi motor ${b} di teras — keduanya cekcok soal parkir!`,
  },
  teras_berantakan: {
    title: 'Sandal & Sampah di Teras',
    build: (a, b) => `${a} & ${b} cekcok soal sandal dan bungkus makanan yang berserakan di teras depan kamar!`,
  },
  jemuran_hilang: {
    title: 'Kaos Kesayangan Tertukar',
    build: (a, b) => `Baju ${a} tertukar dengan milik ${b} dan keduanya saling nuduh!`,
  },
  masak_bareng: {
    title: 'Patungan Masak Bareng Halaman',
    build: (a, b) => `${a} & ${b} mengajak bikin acara masak mie bareng di halaman kos!`,
  },
  piring_numpuk: {
    title: 'Piring Kotor Menumpuk di Wastafel',
    build: (a, b) => `${a} & ${b} saling tuduh soal piring kotor yang menumpuk di wastafel bersama!`,
  },
  antre_jemuran: {
    title: 'Antre Jemuran Penuh',
    build: (a, b) => `Jemuran ${a} menggeser jemuran ${b} di tali jemuran bersama — keduanya kesal!`,
  },
};

export function triggerSocialDramaIfEligible(
  host: SocialDramaTriggerHost,
  events: string[]
): void {
  const lvl = host.getEffectiveUnlockLevel();
  if (lvl < 2) return;
  // P4-25/P4-26: drama aktif, jeda minimal, & peluang dasar 45% (maks 65% saat ramai).
  if (!canTriggerDrama(host.state)) return;
  if (Math.random() > computeDramaChance(host.state)) return;

  const occupied = host.state.rooms
    .map((r, idx) => ({ r, idx }))
    .filter((x) => x.r.tenant !== null);
  if (occupied.length < 2) return;

  const a = occupied[Math.floor(Math.random() * occupied.length)];
  const others = occupied.filter((x) => x.idx !== a.idx);
  const b = others[Math.floor(Math.random() * others.length)];

  // P4-27: jenis drama mengikuti kepribadian penghuni & hubungan kedua kamar.
  const relation = relationBetween(host.state, a.r.id, b.r.id);
  const kind = pickDramaKind(host.state, [a.r.tenant, b.r.tenant], relation);
  if (!kind) return;
  const tmpl = DRAMA_TEXTS[kind];
  const desc = tmpl.build(a.r.tenant!.name, b.r.tenant!.name, a.r.id);

  recordDramaKind(host.state, kind);
  host.state.lastDramaDay = host.state.day;
  host.state.activeDrama = {
    id: `drama_${host.state.day}_${kind}`,
    kind,
    title: tmpl.title,
    desc,
    roomIndex: a.idx,
    tenantA: a.r.tenant!.name,
    tenantB: b.r.tenant!.name,
    dayTriggered: host.state.day,
    resolved: false,
  };
  host.state.whatsappMessages ??= [];
  host.state.whatsappMessages.push({
    id: `wa_drama_${host.state.day}_${Date.now()}`,
    roomIndex: a.idx,
    roomId: a.r.id,
    senderName: a.r.tenant!.name,
    senderRole: 'Grup WA Kos',
    avatarUrl: host.portraitImageForTenant(a.r.tenant!),
    day: host.state.day,
    timeLabel: '07.15',
    text: `[DRAMA KOS] ${tmpl.title}: ${desc} Yuk temui ${a.r.tenant!.name} di Kamar ${a.r.id} untuk mediasi!`,
    read: false,
  });
  events.push(`💬 Drama Anak Kos: ${tmpl.title} — temui ${a.r.tenant!.name} (Kamar ${a.r.id})!`);
}
