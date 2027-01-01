// Audit cerita personal penghuni (C-29) & hubungan sosial dengan alumni (C-30).
// - C-29: cerita pribadi untuk penghuni lama (min. hari tinggal) + progres per penghuni.
// - C-30: hubungan dengan mantan penghuni (alumni) — kedekatan, cooldown kabar,
//   & peluang kunjungan/oleh-oleh berikutnya.
// Murni tanpa DOM/Three.js; semua data dibaca dari state & katalog cerita.

import type { GameState } from '../../types.ts';
import { fitsTenant, orderTopics, type TenantProfile } from '../../story/tenantTopics.ts';
import { rivalrySettled } from '../../story/rivalContinuity.ts';
import { TENANT_SIDE_STORIES } from '../../story/sideStories.ts';

export const LONG_STAY_MIN_DAYS = 30;
export const ALUMNI_GIFT_COOLDOWN_DAYS = 6;

export interface TenantStoryRow {
  readonly roomId: number;
  readonly tenantName: string;
  readonly daysStayed: number;
  readonly completedCount: number;
  readonly availableCount: number;
  readonly longStayAvailable: number;
  readonly nextStoryTitle: string | null;
}

export interface TenantStoriesAudit {
  readonly totalStories: number;
  readonly longStayStories: number;
  readonly tenantCount: number;
  readonly rows: readonly TenantStoryRow[];
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/**
 * C-29: cerita pribadi yang tersedia untuk satu penghuni (menghormati syarat
 * cerita lanjutan & minimal hari tinggal).
 */
export function getAvailableSideStoriesForTenant(
  completedSideStories: readonly string[],
  tenant: TenantProfile,
  choices: Readonly<Record<string, 'A' | 'B'>> = {},
  state?: GameState
): typeof TENANT_SIDE_STORIES {
  const days = Math.max(0, Math.floor(tenant.daysStayed ?? 0));
  const topics = TENANT_SIDE_STORIES.filter((s) => {
    if (!fitsTenant(s.id, tenant)) return false;
    if (state) {
      switch (s.id) {
        case 'laundry_numpuk_akhir_pekan':
          if (state.sideBusiness !== 'laundry') return false;
          break;
        case 'staf_mbak_rini_lembur':
        case 'mbak_rini_kursus_setrika':
          if (state.sideBusiness !== 'laundry' || !state.laundryStaffHired) return false;
          break;
        case 'staf_kang_ujang_libur':
          if (!state.staffHired) return false;
          break;
        case 'alumni_kembali':
        case 'reuni_alumni_kos':
          if (!state.story?.alumni?.length) return false;
          break;
        case 'spanduk_somad_lahan_kiri':
          if (rivalrySettled(state)) return false;
          break;
      }
    }
    if (completedSideStories.includes(`${s.id}_${tenant.name}`)) return false;
    if (s.requiresCompleted) {
      const hasPrev = completedSideStories.includes(`${s.requiresCompleted}_${tenant.name}`);
      if (!hasPrev) return false;
      if (s.requiresChoice && choices[`${s.requiresCompleted}_${tenant.name}`] !== s.requiresChoice) return false;
    }
    if ((s.minDaysStayed ?? 0) > days) return false;
    return true;
  });
  return orderTopics(topics, tenant);
}

/** C-29: evaluasi cerita personal penghuni lama untuk seluruh penghuni aktif. */
export function evaluateTenantStories(state: GameState): TenantStoriesAudit {
  const completed = Array.isArray(state.story?.completedSideStories)
    ? state.story.completedSideStories
    : [];
  const rows: TenantStoryRow[] = [];
  let longStayStories = 0;
  for (const story of TENANT_SIDE_STORIES) {
    if ((story.minDaysStayed ?? 0) >= LONG_STAY_MIN_DAYS) longStayStories += 1;
  }
  for (const room of state.rooms ?? []) {
    const t = room.tenant;
    if (!t) continue;
    const daysStayed = Math.max(0, Math.floor(t.daysStayed ?? 0));
    const completedCount = completed.filter((id) => id.endsWith(`_${t.name}`)).length;
    const available = getAvailableSideStoriesForTenant(completed, t, state.story?.sideStoryChoices, state);
    const longStayAvailable = available.filter(
      (s) => (s.minDaysStayed ?? 0) >= LONG_STAY_MIN_DAYS
    ).length;
    rows.push({
      roomId: room.id,
      tenantName: t.name,
      daysStayed,
      completedCount,
      availableCount: available.length,
      longStayAvailable,
      nextStoryTitle: available.length > 0 ? available[0].title : null,
    });
  }
  const totalAvailable = rows.reduce((sum, r) => sum + r.availableCount, 0);
  const longStayAvailable = rows.reduce((sum, r) => sum + r.longStayAvailable, 0);
  const summary =
    rows.length === 0
      ? `Belum ada penghuni · ${TENANT_SIDE_STORIES.length} cerita pribadi tersedia (${longStayStories} khusus penghuni lama ≥${LONG_STAY_MIN_DAYS} hari).`
      : `${rows.length} penghuni · ${totalAvailable} cerita pribadi tersisa${longStayAvailable > 0 ? ` (${longStayAvailable} cerita penghuni lama terbuka)` : ''} · ${longStayStories} cerita khusus penghuni lama di katalog.`;
  const advice =
    rows.length === 0
      ? 'Isi kamar & ajak penghuni ngobrol untuk membuka cerita pribadi.'
      : longStayAvailable > 0
        ? 'Penghuni lama sudah membuka cerita personal khusus — ajak ngobrol lewat modal penghuni untuk melanjutkan ceritanya.'
        : 'Ajak penghuni ngobrol tiap hari untuk menyelesaikan cerita pribadi & membuka lanjutan ceritanya.';
  return {
    totalStories: TENANT_SIDE_STORIES.length,
    longStayStories,
    tenantCount: rows.length,
    rows,
    summary,
    advice,
    key: `stories:${state.day}:${TENANT_SIDE_STORIES.length}:${longStayStories}:${rows.length}:${totalAvailable}`,
  };
}

// ── C-30: hubungan sosial dengan mantan penghuni (alumni) ────────────────────

export type AlumniRelationTier = 'dekat' | 'hangat' | 'jarang';

export interface AlumniRelationRow {
  readonly name: string;
  readonly roomId: number;
  readonly archetype: string;
  readonly leftDay: number;
  readonly daysSinceLeft: number;
  readonly tier: AlumniRelationTier;
  readonly tierLabel: string;
  readonly nextGiftInDays: number;
  readonly note: string;
}

export interface AlumniRelationsAudit {
  readonly rows: readonly AlumniRelationRow[];
  readonly alumniCount: number;
  readonly closeCount: number;
  readonly nextGiftInDays: number | null;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/** C-30: hubungan sosial dengan para alumni & peluang kunjungan/oleh-oleh berikutnya. */
export function evaluateAlumniRelations(state: GameState): AlumniRelationsAudit {
  const sp = state.story;
  const alumni = Array.isArray(sp?.alumni) ? sp.alumni : [];
  const day = Math.max(1, Math.floor(Number.isFinite(state.day) ? state.day : 1));
  const lastGiftDay = sp?.lastAlumniGiftDay ?? -99;
  const sinceGift = day - lastGiftDay;
  const nextGiftInDays =
    alumni.length === 0 ? null : Math.max(0, ALUMNI_GIFT_COOLDOWN_DAYS - sinceGift);

  let closeCount = 0;
  const rows: AlumniRelationRow[] = alumni.map((a) => {
    const daysSinceLeft = Math.max(0, day - (a.day ?? day));
    const tier: AlumniRelationTier =
      a.relationship !== undefined
        ? a.relationship >= 80 ? 'dekat' : a.relationship >= 60 ? 'hangat' : 'jarang'
        : daysSinceLeft <= 14 ? 'dekat' : daysSinceLeft <= 45 ? 'hangat' : 'jarang';
    if (tier === 'dekat') closeCount += 1;
    const tierLabel =
      tier === 'dekat' ? 'Dekat (baru pindah)' : tier === 'hangat' ? 'Hangat' : 'Jarang kabar';
    return {
      name: a.name,
      roomId: a.roomId,
      archetype: a.archetype,
      leftDay: a.day,
      daysSinceLeft,
      tier,
      tierLabel,
      nextGiftInDays: nextGiftInDays ?? 0,
      note: `${a.name} (eks K.${a.roomId}) · ${tierLabel} · pindah ${daysSinceLeft} hari lalu${nextGiftInDays === 0 ? ' · siap kirim kabar' : ` · kabar berikutnya ±${nextGiftInDays ?? 0} hari lagi`}.`,
    };
  });
  const summary =
    rows.length === 0
      ? 'Belum ada alumni — hubungan dengan mantan penghuni muncul setelah ada yang pindah.'
      : `${rows.length} alumni · ${closeCount} masih dekat${nextGiftInDays !== null ? ` · kabar/oleh-oleh berikutnya ±${nextGiftInDays} hari lagi` : ''}.`;
  const advice =
    rows.length === 0
      ? 'Jaga hubungan baik dengan penghuni — saat mereka pindah, mereka jadi alumni yang bisa mengirim kabar & referensi.'
      : 'Alumni dekat bisa mengirim kabar, oleh-oleh, testimoni ★★★★★, atau referensi teman baru — pertahankan hubungan baik dengan penghuni sekarang.';
  return {
    rows,
    alumniCount: rows.length,
    closeCount,
    nextGiftInDays,
    summary,
    advice,
    key: `alumni:${day}:${rows.length}:${closeCount}:${nextGiftInDays ?? 'x'}`,
  };
}
