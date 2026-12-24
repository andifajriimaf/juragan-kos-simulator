// Estimasi balik modal SETIAP investasi (A-7):
// menyatukan furnitur, cat dinding, upgrade global/pembangunan, tema kos, usaha Laundry,
// & target investasi akhir ke dalam satu daftar. Semua angka dihitung dari kenaikan sewa
// aktual / laba Laundry aktual dengan asumsi okupansi penuh (bukan janji pasti).

import type { GameState } from '../../types.ts';
import {
  FURNITURE_CATALOG,
  GLOBAL_UPGRADES,
  KOS_THEME_CATALOG,
  SIDE_BUSINESS_CATALOG,
  WALL_PAINT_CATALOG,
  formatRp,
} from '../../data/data.ts';
import { BILLING_CYCLE_DAYS } from '../../data/economyConfig.ts';
import {
  FULL_OCCUPANCY_NOTE,
  estimateFurniturePayback,
  estimateGlobalUpgradePayback,
  estimatePaintPayback,
  estimateThemePayback,
} from './renovationPayback.ts';
import { estimateLaundryDailyProfit } from './laundryAudit.ts';
import {
  LATE_GAME_INVESTMENT_CATALOG,
  LATE_GAME_INVESTMENT_IDS,
  isInvestmentGoalCompleted,
} from './lateGameInvestment.ts';

export type InvestmentKind =
  | 'furniture'
  | 'paint'
  | 'upgrade'
  | 'theme'
  | 'laundry'
  | 'late_investment';

export interface InvestmentPaybackRow {
  readonly id: string;
  readonly kind: InvestmentKind;
  readonly icon: string;
  readonly label: string;
  readonly cost: number;
  readonly gainPerCycle: number;
  readonly cycles: number | null;
  readonly days: number | null;
  readonly note: string;
}

export interface InvestmentPaybackAudit {
  readonly referenceRoomId: number | null;
  readonly rows: readonly InvestmentPaybackRow[];
  readonly bestId: string | null;
  readonly bestPaybackDays: number | null;
  readonly summary: string;
  readonly advice: string;
  readonly key: string;
}

/**
 * Daftar estimasi balik modal seluruh investasi yang belum dimiliki, diurutkan dari
 * yang paling cepat balik modal. Investasi non-sewa ditandai `cycles: null`.
 */
export function buildInvestmentPaybackAudit(st: GameState): InvestmentPaybackAudit {
  const rows: InvestmentPaybackRow[] = [];
  const refRoom = st.rooms.find((r) => !r.tenant) ?? st.rooms[0];

  if (refRoom) {
    for (const item of FURNITURE_CATALOG) {
      if (refRoom.furniture[item.id]) continue;
      const est = estimateFurniturePayback(st, refRoom, item.id);
      rows.push({
        id: `furniture:${item.id}`,
        kind: 'furniture',
        icon: '🛋️',
        label: `${item.name} (K.${refRoom.id})`,
        cost: est.cost,
        gainPerCycle: est.rentIncrease10Day,
        cycles: est.cycles,
        days: est.days,
        note: est.note,
      });
    }
    for (const paint of WALL_PAINT_CATALOG) {
      if (refRoom.wallPaint === paint.id) continue;
      const est = estimatePaintPayback(st, refRoom, paint.id);
      rows.push({
        id: `paint:${paint.id}`,
        kind: 'paint',
        icon: '🎨',
        label: `Cat ${paint.name} (K.${refRoom.id})`,
        cost: est.cost,
        gainPerCycle: est.rentIncrease10Day,
        cycles: est.cycles,
        days: est.days,
        note: est.note,
      });
    }
  }

  for (const upg of GLOBAL_UPGRADES) {
    if (st.upgrades[upg.id]) continue;
    const est = estimateGlobalUpgradePayback(st, upg.id);
    rows.push({
      id: `upgrade:${upg.id}`,
      kind: 'upgrade',
      icon: '🔧',
      label: upg.name,
      cost: est.cost,
      gainPerCycle: est.rentIncrease10Day,
      cycles: est.cycles,
      days: est.days,
      note: est.cycles === null ? 'Manfaat non-sewa (rating & fasilitas).' : est.note,
    });
  }

  for (const theme of KOS_THEME_CATALOG) {
    if (st.kosTheme === theme.id) continue;
    const owned = theme.id === 'klasik' || Boolean(st.unlockedThemes?.includes(theme.id));
    if (owned) continue;
    const est = estimateThemePayback(st, theme.id);
    rows.push({
      id: `theme:${theme.id}`,
      kind: 'theme',
      icon: '🏠',
      label: `Tema ${theme.name}`,
      cost: est.cost,
      gainPerCycle: est.rentIncrease10Day,
      cycles: est.cycles,
      days: est.days,
      note: est.note,
    });
  }

  const laundrySpec = SIDE_BUSINESS_CATALOG.find((b) => b.id === 'laundry');
  if (laundrySpec && st.sideBusiness !== 'laundry') {
    // Perkiraan bila Laundry dibuka (pakai mesin & pelanggan default dari state saat ini).
    const projected: GameState = { ...st, sideBusiness: 'laundry' };
    const est = estimateLaundryDailyProfit(projected);
    const perCycle = Math.round(est.netProfit * BILLING_CYCLE_DAYS);
    const cost = st.testMode ? 0 : laundrySpec.price;
    const cycles = perCycle > 0 ? Math.ceil(cost / perCycle) : cost <= 0 ? 0 : null;
    rows.push({
      id: 'laundry',
      kind: 'laundry',
      icon: '🧺',
      label: laundrySpec.name,
      cost,
      gainPerCycle: perCycle,
      cycles,
      days: cycles === null ? null : cycles * BILLING_CYCLE_DAYS,
      note: `Perkiraan bila dibuka: ±${est.customersServed} pelanggan/hari · laba bersih ${formatRp(est.netProfit)}/hari (setelah bahan, listrik, air).`,
    });
  }

  for (const id of LATE_GAME_INVESTMENT_IDS) {
    if (isInvestmentGoalCompleted(st, id)) continue;
    const spec = LATE_GAME_INVESTMENT_CATALOG[id];
    const profit = Math.round(spec.target * spec.profitPct);
    const note =
      spec.payoutPct === 0
        ? `Donasi abadi — dana tidak kembali · ${spec.benefitLabel}`
        : `Kembali +${formatRp(profit)} saat target selesai · ${spec.benefitLabel}`;
    rows.push({
      id: `late:${id}`,
      kind: 'late_investment',
      icon: spec.icon,
      label: spec.name,
      cost: spec.target,
      gainPerCycle: 0,
      cycles: null,
      days: null,
      note,
    });
  }

  rows.sort((a, b) => (a.days ?? Number.POSITIVE_INFINITY) - (b.days ?? Number.POSITIVE_INFINITY));
  let best: InvestmentPaybackRow | null = null;
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].days !== null && rows[i].cycles !== null && (rows[i].cycles ?? 0) > 0) {
      best = rows[i];
      break;
    }
  }
  if (!best) {
    for (let i = 0; i < rows.length; i++) {
      if (rows[i].days !== null) {
        best = rows[i];
        break;
      }
    }
  }

  const summary =
    rows.length === 0
      ? 'Semua investasi yang tersedia sudah dimiliki.'
      : best && best.days !== null
        ? `Balik modal tercepat: ${best.label} ±${best.days} hari (${best.cycles} siklus · ${formatRp(best.cost)}). Total ${rows.length} investasi dievaluasi.`
        : `Total ${rows.length} investasi dievaluasi — belum ada yang menaikkan sewa langsung.`;
  const advice =
    rows.length === 0
      ? 'Tidak ada investasi tersisa — fokus ke target akhir & kualitas penghuni.'
      : `Prioritaskan balik modal tercepat; ${rows.filter((r) => r.kind === 'late_investment').length > 0 ? 'target investasi akhir bersifat opsional (bukan balik modal sewa). ' : ''}${FULL_OCCUPANCY_NOTE}`;
  return {
    referenceRoomId: refRoom ? refRoom.id : null,
    rows,
    bestId: best ? best.id : null,
    bestPaybackDays: best ? best.days : null,
    summary,
    advice,
    key: `ipb:${st.day}:${refRoom?.id ?? '-'}:${best?.id ?? '-'}:${best?.days ?? '-'}`,
  };
}
