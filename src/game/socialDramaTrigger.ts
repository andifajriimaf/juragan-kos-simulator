import type { GameState } from '../types';

export interface SocialDramaTriggerHost {
  readonly state: GameState;
  getEffectiveUnlockLevel(): number;
  portraitImageForTenant(tenant: NonNullable<GameState['rooms'][number]['tenant']>): string;
}

export function triggerSocialDramaIfEligible(
  host: SocialDramaTriggerHost,
  events: string[]
): void {
  const lvl = host.getEffectiveUnlockLevel();
  if (lvl < 2) return;
  if (host.state.activeDrama && !host.state.activeDrama.resolved) return;
  const occupied = host.state.rooms
    .map((r, idx) => ({ r, idx }))
    .filter((x) => x.r.tenant !== null);
  if (occupied.length < 2) return;
  if (host.state.day - (host.state.lastDramaDay ?? 0) < 2) return;
  if (Math.random() > 0.65) return;

  const a = occupied[Math.floor(Math.random() * occupied.length)];
  const others = occupied.filter((x) => x.idx !== a.idx);
  const b = others[Math.floor(Math.random() * others.length)];
  const templates: Array<{
    kind: 'musik_malam' | 'teras_berantakan' | 'jemuran_hilang' | 'masak_bareng';
    title: string;
    desc: string;
  }> = [
    {
      kind: 'musik_malam',
      title: 'Musik Kencang Tengah Malam',
      desc: `${a.r.tenant!.name} (Kamar ${a.r.id}) menyetel musik terlalu kencang sampai ${b.r.tenant!.name} tidak bisa tidur!`,
    },
    {
      kind: 'teras_berantakan',
      title: 'Sandal & Sampah di Teras',
      desc: `${a.r.tenant!.name} & ${b.r.tenant!.name} cekcok soal sandal dan bungkus makanan yang berserakan di teras depan kamar!`,
    },
    {
      kind: 'jemuran_hilang',
      title: 'Kaos Kesayangan Tertukar',
      desc: `Baju ${a.r.tenant!.name} tertukar dengan milik ${b.r.tenant!.name} dan keduanya saling nuduh!`,
    },
    {
      kind: 'masak_bareng',
      title: 'Patungan Masak Bareng Halaman',
      desc: `${a.r.tenant!.name} & ${b.r.tenant!.name} mengajak bikin acara masak mie bareng di halaman kos!`,
    },
  ];
  const pick = templates[Math.floor(Math.random() * templates.length)];
  host.state.lastDramaDay = host.state.day;
  host.state.activeDrama = {
    id: `drama_${host.state.day}_${pick.kind}`,
    kind: pick.kind,
    title: pick.title,
    desc: pick.desc,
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
    text: `[DRAMA KOS] ${pick.title}: ${pick.desc} Yuk temui ${a.r.tenant!.name} di Kamar ${a.r.id} untuk mediasi!`,
    read: false,
  });
  events.push(`💬 Drama Anak Kos: ${pick.title} — temui ${a.r.tenant!.name} (Kamar ${a.r.id})!`);
}
