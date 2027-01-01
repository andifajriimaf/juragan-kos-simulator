import { alumniWedding, residentLetter } from './courtyard.ts';
import type { AlumniEntry, GameState, TenantData } from '../../types.ts';
import { evaluateAllNeighborPairs } from './neighborChemistry.ts';

export type Visit = 'reuni' | 'berbagi';
type Moment = {
  text: string;
  sender: string;
  roomIndex: number;
  residents: TenantData[];
  satisfaction: number;
  rating: number;
};

const careers = new Map([
  ['mahasiswa', 'Aku sudah mulai kerja. Rasanya baru kemarin begadang di kos.'],
  ['karyawan', 'Akhirnya aku dipercaya memimpin tim di kantor.'],
  ['anak_rantau', 'Sekarang aku punya warung kecil di kampung halaman.'],
  ['gamer', 'Timku baru menang turnamen antarkota!'],
  ['kreator', 'Video pertamaku tentang hidup di kos masih sering ditonton.'],
  ['desainer', 'Sekarang aku buka studio desain sendiri.'],
  ['wfh', 'Sekarang aku mengajar kelas daring dari rumah.'],
]);

export function alumniLetter(st: GameState, person: AlumniEntry): string {
  const log = st.story?.tenantDecisionLog;
  const decision = Array.isArray(log) && log.slice().reverse().find(entry => entry?.tenantName === person.name &&
    entry.roomId === person.roomId && entry.day <= person.day && entry.loyaltyDelta > 0);
  const memory = decision && decision.kind === 'kasih_tempo' ? 'Makasih dulu sudah kasih waktu buat bayar kos.'
    : decision && decision.kind === 'selesaikan_keluhan' ? 'Masih ingat waktu Juragan cepat tanggap beresin keluhanku.'
    : decision && decision.kind === 'dukung_cerita' ? 'Dukungan Juragan waktu itu berarti banget.'
    : 'Aku masih ingat kamar ' + person.roomId + '.';
  return memory + ' ' + (careers.get(person.archetype) ?? 'Sekarang aku sudah betah di tempat baru.');
}

export function availableVisit(st: GameState) {
  const sp = st.story;
  const list = sp?.alumni;
  if (!sp || !Array.isArray(list) || st.testMode || list.some(a => a.visit && !a.visit.completed) ||
      st.day - (sp.lastVisitDay ?? -10) < 5) return;
  for (let index = list.length - 1; index >= 0; index--) {
    const person = list[index];
    if (!person.visit && person.reason === 'pindah_baik' && (person.relationship ?? 0) >= 50 &&
        st.day >= person.day + 3) return { index, person };
  }
}

export function inviteAlumni(st: GameState, index: number, kind: Visit) {
  const offer = availableVisit(st);
  if (!offer || index !== offer.index || (kind !== 'reuni' && kind !== 'berbagi')) return false;
  offer.person.visit = { kind, day: st.day + 1, completed: false };
  return true;
}

function visitMorning(st: GameState): Moment | undefined {
  const sp = st.story;
  const person = sp?.alumni?.find(a => a.visit && !a.visit.completed && a.visit.day <= st.day);
  if (!sp || !person?.visit) return;
  const visit = person.visit;
  visit.completed = true;
  sp.lastVisitDay = st.day;
  const reunion = visit.kind === 'reuni';
  const residents = st.rooms.flatMap(r => r.tenant ? [r.tenant] : []);
  const text = reunion
    ? residents.length ? 'Seru banget sarapan bareng anak kos di teras tadi. Lain kali aku bawa gorengan lagi!'
      : 'Senang bisa sarapan berdua di teras lama. Makasih sudah menyambutku!'
    : 'Tadi aku berbagi pengalaman merantau di pertemuan RT. Pak RT titip salam buat Juragan!';
  return { text, sender: person.name, roomIndex: -1, residents,
    satisfaction: reunion ? 5 : 0, rating: !reunion ? 0.08 : residents.length ? 0 : 0.03 };
}

// Only current neighbours need a record. A replacement in the same room starts fresh.
function neighbourMorning(st: GameState): Moment | undefined {
  const sp = st.story!;
  const old = Array.isArray(sp.kosFriends) ? sp.kosFriends : [];
  const today: NonNullable<typeof sp.kosFriends> = [];
  let moment: Moment | undefined;
  for (const pair of evaluateAllNeighborPairs(st.rooms)) {
    if (pair.kind !== 'harmony') continue;
    const roomIndex = st.rooms.findIndex(r => r.id === pair.roomAId);
    const a = st.rooms[roomIndex].tenant!;
    const b = st.rooms.find(r => r.id === pair.roomBId)!.tenant!;
    const bond = old.find(x => x?.a === a.id && x.b === b.id) ??
      { a: a.id, b: b.id, since: st.day, stage: 0 };
    today.push(bond);
    const age = st.day - bond.since + 1;
    if (moment || bond.stage >= 2 || age < (bond.stage === 0 ? 3 : 7) ||
        st.day - (sp.lastKosMomentDay ?? -10) < 3 ||
        Math.min(a.satisfaction ?? 80, b.satisfaction ?? 80) < 60) continue;
    bond.stage++;
    const text = bond.stage === 1
      ? 'Tadi aku kenalan sama ' + b.name + ' waktu sarapan. Ternyata banyak kesamaan!'
      : 'Aku dan ' + b.name + ' sekarang sering ' + sharedActivity(a, b) + '. Jadi makin betah di sini.';
    moment = { text, sender: a.name, roomIndex, residents: [a, b], satisfaction: bond.stage === 1 ? 2 : 4, rating: 0 };
  }
  sp.kosFriends = today;
  return moment;
}

function sharedActivity(a: TenantData, b: TenantData) {
  const pair = [a.archetype, b.archetype];
  if (pair.includes('gamer')) return 'mabar pakai headset biar tetangga bisa tidur';
  if (pair.includes('desainer')) return 'tukar ide desain sambil ngopi';
  if (pair.includes('mahasiswa')) return 'belajar bareng di teras';
  if (pair.includes('karyawan')) return 'berangkat kerja bareng';
  return 'tukar cerita setelah selesai kerja';
}

export function kosLifeMorning(st: GameState): Moment | undefined {
  const sp = st.story;
  if (!sp || st.testMode || sp.lastKosMomentDay === st.day) return;
  const moment = visitMorning(st) ?? residentLetter(st) ?? neighbourMorning(st) ?? alumniWedding(st);
  if (moment) {
    sp.lastKosMomentDay = st.day;
    const history = Array.isArray(sp.kosMoments) ? sp.kosMoments : [];
    sp.kosMoments = [...history.slice(-7), { day: st.day, sender: moment.sender, text: moment.text }];
  }
  return moment;
}

// Opt-in only, on the last paid day. Never cancel a pending order or an active story.
export function canSayGoodbye(st: GameState, index: number) {
  const t = st.rooms[index]?.tenant;
  return !!t && !st.testMode && t.daysStayed >= 10 && t.nextBillDay === st.day + 1 &&
    t.rentStatus === 'paid' && (t.satisfaction ?? 0) >= 75 && (t.loyalty ?? 50) >= 50 &&
    (!t.storyArcId || t.storyArcDone === true) && !t.storyArcFailed &&
    (!t.complaint || t.complaint.resolved) && !t.rentNegotiation && !t.moveOutOnCycleEnd &&
    !t.partialRentPaid && st.buDewiOrder?.roomIndex !== index &&
    !(st.ojolOrder?.active && st.ojolOrder.roomIndex === index);
}
