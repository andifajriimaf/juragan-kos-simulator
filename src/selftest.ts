import type { GameState } from './types';
import {
  ACHIEVEMENTS,
  CHARACTER_ARCS,
  createNamedArcTenant,
  ensureStoryProgress,
  getEndingSummary,
  recordEndingIfNeeded,
  STORY_CHAPTERS,
  syncAlumni,
  TENANT_SIDE_STORIES,
} from './story';
import { ECONOMY_CONFIG, getRatingTierInfo } from './economyConfig';
import { applySalaryOffer, getStaffMorale, getStaffSalary } from './game/staffSalary';

export interface SelfTestResult {
  name: string;
  pass: boolean;
  detail: string;
}

/**
 * Cek logika inti game tanpa dependency test runner.
 * Jalankan dengan membuka game dengan query `?selftest=1`.
 */
export function runSelfTests(): SelfTestResult[] {
  const results: SelfTestResult[] = [];
  const check = (name: string, fn: () => boolean, detail: string) => {
    let pass = false;
    let info = detail;
    try {
      pass = fn();
    } catch (err) {
      info = `${detail} (error: ${String(err)})`;
    }
    results.push({ name, pass, detail: info });
  };

  const baseState = (): GameState =>
    ({
      kosName: 'Kos Berkah',
      player: { name: 'Juragan', gender: 'male' },
      money: 1_000_000,
      day: 1,
      timeOfDay: 7.5,
      rating: 3.0,
      rooms: [
        { id: 101, floor: 1, block: 'A', tenant: null, furniture: {}, trashSpots: [] },
        { id: 102, floor: 1, block: 'A', tenant: null, furniture: {}, trashSpots: [] },
        { id: 103, floor: 1, block: 'A', tenant: null, furniture: {}, trashSpots: [] },
      ],
      inventory: {},
      upgrades: {},
      sideBusiness: 'none',
      wifiBroken: false,
      trashSpots: [],
      prospectiveTenant: null,
      nightGuest: { active: false },
      ojolOrder: { active: false },
      totalEarned: 0,
      tenantsServed: 0,
    }) as unknown as GameState;

  const chapter = (id: number) => STORY_CHAPTERS.find((c) => c.id === id)!;
  const mission = (chapterId: number, missionId: string) =>
    chapter(chapterId).missions.find((m) => m.id === missionId)!;

  check(
    'Level 3: tanam tanaman hias menyelesaikan misi renovasi',
    () => {
      const st = baseState();
      st.plantStock = { bonsai: 0, maple: 1 };
      return mission(3, 'l3_renovate').isDone(st);
    },
    'plantStock.maple = 1 harus dihitung sebagai renovasi'
  );

  check(
    'Level 3: cat luar / tema fasad menyelesaikan misi renovasi',
    () => {
      const st = baseState();
      st.exteriorPaint = 'sage';
      return mission(3, 'l3_renovate').isDone(st);
    },
    'exteriorPaint != default harus dihitung'
  );

  check(
    'Level 3: renovasi belum selesai pada save baru',
    () => mission(3, 'l3_renovate').isDone(baseState()) === false,
    'save baru tidak boleh dianggap sudah renovasi'
  );

  check(
    'Level 1: misi furnitur selesai dengan 2 barang',
    () => {
      const st = baseState();
      st.rooms[0].furniture = { kasur: true, lemari: true } as never;
      return mission(1, 'l1_upgrade').isDone(st);
    },
    '2 furnitur di satu kamar cukup'
  );

  check(
    'Level 3: isi 3 kamar Lantai 1 menyelesaikan misi full_f1',
    () => {
      const st = baseState();
      st.rooms.forEach((r) => {
        r.tenant = { name: 'Tamu', rentStatus: 'paid' } as never;
      });
      return mission(3, 'l3_full_f1').isDone(st);
    },
    '3 kamar terisi dianggap penuh'
  );

  check(
    'Story progress lama dimigrasikan tanpa error',
    () => {
      const st = baseState();
      const sp = ensureStoryProgress(st);
      return Array.isArray(sp.completedSideStories) && Array.isArray(sp.claimedChapters);
    },
    'ensureStoryProgress harus mengisi field lama'
  );

  check(
    'Tier rating 1.0-5.0 konsisten',
    () => {
      const tiers = [1.0, 2.4, 2.5, 3.2, 4.4, 5.0].map((r) => getRatingTierInfo(r));
      return tiers.every((t) => typeof t.loanAllowed === 'boolean');
    },
    'getRatingTierInfo harus mengembalikan tier untuk semua rating'
  );

  check(
    'Angka ekonomi positif & konsisten',
    () =>
      ECONOMY_CONFIG.debt.bankMonthlyInterestRate > 0 &&
      ECONOMY_CONFIG.debt.sharkMonthlyInterestRate > ECONOMY_CONFIG.debt.bankMonthlyInterestRate &&
      ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays > 0,
    'bunga rentenir > bank dan fleeAfterLateDays > 0'
  );

  check(
    'Ending Bangkrut dipilih saat kas minus & ada utang',
    () => {
      const st = baseState();
      st.money = -100_000;
      st.risk = { loanBalance: 500_000 } as never;
      return getEndingSummary(st).id === 'bangkrut';
    },
    'uang minus + pinjaman aktif harus memicu ending bangkrut'
  );

  check(
    'Ending Sahabat dipilih saat 5 arc & 8 cerita pribadi tuntas',
    () => {
      const st = baseState();
      st.story = {
        prologueSeen: true,
        claimedChapters: [],
        completedSideStories: ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'],
        complaintsResolvedCount: 0,
        rentsCollectedCount: 0,
        completedCharacterArcs: ['dimas', 'sari', 'ucok', 'rina_tono', 'mbah_darmi'],
      } as never;
      return getEndingSummary(st).id === 'sahabat';
    },
    'arc dan cerita pribadi lengkap harus memicu ending sahabat'
  );

  check(
    'Level 16 punya cerita khusus, bukan template angka',
    () => {
      const ch = chapter(16);
      return ch.title.includes('Papan Nama') && ch.narrative.length > 40;
    },
    'Level 16 harus memakai EARLY_MASTER_BEATS'
  );

  check(
    'Level 31 & 40 punya cerita khusus',
    () => {
      const l31 = chapter(31);
      const l40 = chapter(40);
      return l31.title.includes('Se-Kota') && l40.title.includes('Juragan Properti Sejati');
    },
    'Level 31 & 40 harus memakai EARLY_MASTER_BEATS'
  );

  check(
    'Level 41-100 punya beat cerita tiap 5 level',
    () => {
      const l45 = chapter(45);
      const l75 = chapter(75);
      const l100 = chapter(100);
      return (
        l45.title.includes('Gang Seberang') &&
        l75.title.includes('Lokasi Foto') &&
        l100.title.includes('Seratus Level') &&
        l45.narrative.length > 40 &&
        l100.narrative.length > 40
      );
    },
    'Level 45, 75, dan 100 harus memakai LATE_MASTER_BEATS'
  );

  check(
    'Level master tanpa beat memakai narasi jenjang yang berbeda',
    () => {
      const l43 = chapter(43);
      const l61 = chapter(61);
      return l43.narrative.length > 40 && l43.narrative !== l61.narrative;
    },
    'MASTER_TIER_NARRATIVES harus dipakai per jenjang'
  );

  check(
    'Negosiasi gaji staf: naik diterima, potongan besar bisa ditolak',
    () => {
      const st = baseState();
      const naik = applySalaryOffer(st, 'ujang', 560_000, () => 0.99);
      const ditolak = applySalaryOffer(st, 'ujang', 300_000, () => 0);
      return (
        naik.accepted &&
        naik.reason === 'naik' &&
        getStaffSalary(st, 'ujang') === 560_000 &&
        getStaffMorale(st, 'ujang') > 60 &&
        !ditolak.accepted &&
        ditolak.salary === 560_000
      );
    },
    'applySalaryOffer harus menaikkan gaji/moral & menolak potongan ekstrem'
  );

  check(
    'Koleksi ending mencatat ending sekali saja',
    () => {
      const st = baseState();
      st.money = -100_000;
      st.risk = { loanBalance: 500_000 } as never;
      ensureStoryProgress(st).endingSeen = true;
      const first = recordEndingIfNeeded(st);
      const second = recordEndingIfNeeded(st);
      return first === 'bangkrut' && second === null && (st.story?.seenEndings?.length ?? 0) === 1;
    },
    'recordEndingIfNeeded harus mencatat sekali & idempoten'
  );

  check(
    'Achievement ending terbuka dari koleksi ending',
    () => {
      const st = baseState();
      ensureStoryProgress(st).seenEndings = ['emas'];
      const first = ACHIEVEMENTS.find((a) => a.id === 'ending_first');
      const gold = ACHIEVEMENTS.find((a) => a.id === 'ending_gold');
      const sahabat = ACHIEVEMENTS.find((a) => a.id === 'ending_sahabat');
      return Boolean(first?.isUnlocked(st) && gold?.isUnlocked(st) && !sahabat?.isUnlocked(st));
    },
    'achievement ending_first & ending_gold terbuka, ending_sahabat belum'
  );

  check(
    'Arc baru Bayu & Anggita punya 3 langkah',
    () => {
      const bayu = CHARACTER_ARCS.bayu;
      const anggita = CHARACTER_ARCS.anggita;
      return Boolean(bayu && bayu.steps.length === 3 && anggita && anggita.steps.length === 3);
    },
    'CHARACTER_ARCS harus memuat bayu & anggita dengan 3 langkah'
  );

  check(
    'Arc Fajar & Lintang tersedia dengan 3 langkah',
    () => {
      const fajar = CHARACTER_ARCS.fajar;
      const lintang = CHARACTER_ARCS.lintang;
      return Boolean(fajar && fajar.steps.length === 3 && lintang && lintang.steps.length === 3);
    },
    'CHARACTER_ARCS harus memuat fajar & lintang dengan 3 langkah'
  );

  check(
    'createNamedArcTenant membuat tenant untuk arc baru',
    () => {
      const t = createNamedArcTenant('anggita');
      return t.storyArcId === 'anggita' && t.name === 'Anggita' && t.daysStayed === 0;
    },
    'preset Anggita harus membuat TenantData valid'
  );

  check(
    'Cerita staf (Mbak Rini & Kang Ujang) dan alumni tersedia',
    () => {
      const ids = new Set(TENANT_SIDE_STORIES.map((s) => s.id));
      return ids.has('staf_mbak_rini_lembur') && ids.has('staf_kang_ujang_libur') && ids.has('alumni_kembali');
    },
    'TENANT_SIDE_STORIES harus memuat cerita staf & alumni'
  );

  check(
    'Alumni mencatat penghuni yang pindah sekali saja',
    () => {
      const st = baseState();
      st.rooms[0].tenant = { name: 'Tamu Lama' } as never;
      syncAlumni(st);
      st.rooms[0].tenant = null;
      const first = syncAlumni(st);
      const second = syncAlumni(st);
      return first?.name === 'Tamu Lama' && second === null && (st.story?.alumni?.length ?? 0) === 1;
    },
    'syncAlumni harus mencatat alumni sekali & idempoten'
  );

  return results;
}

/** Tampilkan hasil self-test di console, toast, dan modal sederhana. */
export function showSelfTestResults(
  results: SelfTestResult[],
  onToast: (msg: string, variant?: 'ok' | 'warn' | 'danger') => void
) {
  // eslint-disable-next-line no-console
  console.table(results);
  const failed = results.filter((r) => !r.pass);
  onToast(
    failed.length === 0
      ? `Self-test lolos semua (${results.length} cek).`
      : `Self-test: ${failed.length}/${results.length} gagal — cek console.`,
    failed.length === 0 ? 'ok' : 'danger'
  );
  const rows = results
    .map(
      (r) =>
        `<div style="padding:6px 8px;border-radius:8px;background:${r.pass ? '#f0fdf4' : '#fef2f2'};color:${r.pass ? '#166534' : '#991b1b'};font-size:12.5px;font-weight:700;margin-bottom:4px;">${r.pass ? '✓' : '✗'} ${r.name}<div style="font-weight:400;font-size:11.5px;color:#57534e;">${r.detail}</div></div>`
    )
    .join('');
  return rows;
}
