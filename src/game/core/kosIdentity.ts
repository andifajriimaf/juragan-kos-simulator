import type { FurnitureType, GameState, KosIdentity, RoomState } from '../../types.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { computeRoomClass } from '../economy/roomRent.ts';

export const identities = {
  mahasiswa: { title: 'Mahasiswa', icon: '🎓', benefit: 'Calon penyewa datang 15% lebih cepat.' },
  karyawan: { title: 'Karyawan', icon: '💼', benefit: 'Risiko telat bayar turun 20% saat jatuh tempo.' },
  asri: { title: 'Asri', icon: '🌿', benefit: 'Peluang panen emas di kebun utama naik 5 poin persentase.' },
  premium: { title: 'Premium', icon: '✨', benefit: 'Sewa baru VIP naik hingga Rp25.000 per 10 hari jika semua selera cocok dan anggaran cukup.' },
  keluarga: { title: 'Kekeluargaan', icon: '🏡', benefit: 'Loyalitas setiap penghuni bertambah 5 poin, maksimal 100.' },
} satisfies Record<KosIdentity, { title: string; icon: string; benefit: string }>;

export function isIdentity(value: unknown): value is KosIdentity {
  return typeof value === 'string' && Object.hasOwn(identities, value);
}

type Rule = readonly [label: string, met: boolean];
function path(id: KosIdentity, ...rules: [Rule, Rule, Rule]) {
  const score = rules.filter(([, met]) => met).length;
  return { id, rules, score, ready: score === rules.length };
}

function usable(room: RoomState, item: FurnitureType) {
  return Boolean(room.furniture[item]) &&
    (room.furnitureCondition?.[item] ?? 100) >= ECONOMY_CONFIG.maintenance.brokenThreshold;
}

// Evaluate only at day change or when opening the room app. Effects use the morning snapshot.
export function identityPaths(st: GameState) {
  const rooms = st.rooms;
  const occupied = rooms.flatMap(room => room.tenant ? [{ room, tenant: room.tenant }] : []);
  const plants = rooms.some(r => usable(r, 'tanaman')) || Boolean(st.yardDecor?.pot_gantung || st.yardDecor?.gazebo_taman);
  const green = st.leftLotGarden;
  const prepared = (r: RoomState) => usable(r, 'kasur') || usable(r, 'kasur_mewah');
  const student = occupied.filter(({ tenant }) => tenant.archetype === 'mahasiswa');
  const worker = occupied.filter(({ tenant }) => tenant.archetype === 'karyawan' || tenant.archetype === 'wfh');
  const log = st.story?.tenantDecisionLog;
  const friendly = Array.isArray(log) && log.some(d => d?.loyaltyDelta > 0 && d.day <= st.day &&
    occupied.some(({ room, tenant }) => room.id === d.roomId && tenant.name === d.tenantName &&
      d.day >= (tenant.movedInDay ?? st.day - tenant.daysStayed)));
  return [
    path('mahasiswa',
      ['Ada mahasiswa', student.length > 0],
      ['Meja belajar di kamar mahasiswa', student.some(({ room: r }) => usable(r, 'meja') || usable(r, 'meja_bagus'))],
      ['Dua kamar punya kasur', rooms.filter(prepared).length >= 2]),
    path('karyawan',
      ['Ada karyawan atau pekerja WFH', worker.length > 0],
      ['Lemari di kamar pekerja', worker.some(({ room: r }) => usable(r, 'lemari'))],
      ['AC atau meja bagus di kamar pekerja', worker.some(({ room: r }) => usable(r, 'ac') || usable(r, 'meja_bagus'))]),
    path('asri',
      ['Ada penghuni', occupied.length > 0],
      ['Tanaman kamar, pot gantung, atau gazebo', plants],
      ['Ada tanaman di kebun utama', Boolean(green?.plots.some(p => p.unlocked && p.crop))]),
    path('premium',
      ['Ada penghuni', occupied.length > 0],
      ['Kamar VIP dengan kasur mewah dan AC', rooms.some(r => usable(r, 'kasur_mewah') && usable(r, 'ac') && computeRoomClass(r).id === 'vip')],
      ['Rating minimal 4 bintang', st.rating >= 4]),
    path('keluarga',
      ['Dua penghuni atau lebih', occupied.length >= 2],
      ['Semua penghuni puas minimal 75%', occupied.length > 0 && occupied.every(({ tenant }) => (tenant.satisfaction ?? 0) >= 75)],
      ['Bantu penghuni, misalnya beri tempo sewa', Boolean(friendly)]),
  ];
}

export function identityPlan(st: GameState) {
  const paths = identityPaths(st);
  const ready = paths.filter(item => item.ready);
  const next = ready.find(p => p.id === st.kosFocus) ?? ready.find(p => p.id === st.kosIdentity) ?? ready[0];
  return { paths, next: next?.id };
}

export function refreshIdentity(st: GameState) {
  if (st.testMode || st.kosIdentityDay === st.day) return;
  const before = st.kosIdentity;
  const { next } = identityPlan(st);
  st.kosIdentityDay = st.day;
  st.kosIdentity = next;
  if (next === before) return;
  if (!next) return 'Ciri khas kos sedang tumbuh lagi. Lihat syaratnya di HP → Kamar Kos → Kelola kamar.';
  const info = identities[next];
  return info.icon + ' Kos ' + info.title + ' · ' + info.benefit;
}

export function premiumRentBonus(st: GameState, room: RoomState, wishes: number, matched: number, base: number, budget: number) {
  if (!Number.isFinite(budget) || st.kosIdentity !== 'premium' || !wishes || matched !== wishes || computeRoomClass(room).id !== 'vip') return 0;
  return Math.max(0, Math.min(25_000, Math.floor((budget - base) / 5_000) * 5_000));
}
