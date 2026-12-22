// Kartu "Evaluasi Random Event & Dunia" di HP Juragan → Usaha Saya (P4-39..P4-45):
// peluang WiFi/lampu rusak, batas event negatif harian, keseimbangan event
// positif vs negatif, pengali kesulitan, masa jeda perbaikan, & variasi
// aktivitas/event musiman. Hanya merender HTML dari angka modul murni
// `randomEventRules.ts`; tanpa alokasi di render loop.

import type { GameState } from '../../types.ts';
import { ensureStoryProgress } from '../../story/story.ts';
import { escapeHtml } from '../html.ts';
import { getDifficulty } from '../../game/core/difficulty.ts';
import {
  BALANCE_WINDOW_DAYS,
  LAMP_BREAK_BASE_CHANCE,
  LAMP_REPAIR_COOLDOWN_DAYS,
  MAX_NEGATIVE_EVENTS_PER_DAY,
  WIFI_BREAK_BASE_CHANCE,
  WIFI_BREAK_PRO_CHANCE,
  WIFI_REPAIR_COOLDOWN_DAYS,
  evaluateNegativeEventBudget,
  evaluateRandomEventVariety,
  getBreakRepairCooldownDaysLeft,
  getDifficultyEventScales,
  getLampBreakChance,
  getWifiBreakChance,
} from '../../game/core/randomEventRules.ts';

/** Kartu ringkas evaluasi random event & dunia sesuai tingkat kesulitan. */
export function renderRandomEventEvalCard(st: GameState): string {
  const sp = ensureStoryProgress(st);
  const preset = getDifficulty(st);
  const scales = getDifficultyEventScales(st);
  const wifiChance = getWifiBreakChance(st, sp);
  const lampChance = getLampBreakChance(st, sp);
  const wifiCooldown = getBreakRepairCooldownDaysLeft(sp, st.day, 'wifi');
  const lampCooldown = getBreakRepairCooldownDaysLeft(sp, st.day, 'lamp');
  const budget = evaluateNegativeEventBudget(sp, st.day);
  const variety = evaluateRandomEventVariety(st, sp);
  const pct = (v: number) => `${Math.round(v * 100)}%`;
  const fmt = (v: number) => String(v).replace('.', ',');
  const activities = variety.activities.map((a) => escapeHtml(a)).join(', ') || 'belum ada';
  const nextFestival =
    variety.nextFestivalInDays === 0
      ? `🎉 Hari ini: ${escapeHtml(variety.nextFestivalTitle ?? 'Festival musiman')}`
      : variety.nextFestivalInDays != null
        ? `⏳ ${variety.nextFestivalInDays} hari lagi: ${escapeHtml(variety.nextFestivalTitle ?? 'Festival musiman')}`
        : 'Belum ada jadwal festival.';

  return `<details class="hp-card"><summary>🎲 Evaluasi Random Event & Dunia</summary>
      <p><b>📶 Peluang WiFi rusak:</b> dasar ${pct(WIFI_BREAK_BASE_CHANCE)} (WiFi Pro ${pct(WIFI_BREAK_PRO_CHANCE)}) · efektif hari ini <b>${pct(wifiChance)}</b><br><small>${
        wifiCooldown > 0
          ? `Masa jeda perbaikan: ${wifiCooldown}/${WIFI_REPAIR_COOLDOWN_DAYS} hari lagi`
          : `Jeda perbaikan: ${WIFI_REPAIR_COOLDOWN_DAYS} hari setelah diperbaiki`
      }</small></p>
      <p><b>💡 Peluang lampu kamar rusak:</b> dasar ${pct(LAMP_BREAK_BASE_CHANCE)} · efektif hari ini <b>${pct(lampChance)}</b><br><small>${
        lampCooldown > 0
          ? `Masa jeda perbaikan: ${lampCooldown}/${LAMP_REPAIR_COOLDOWN_DAYS} hari lagi`
          : `Jeda perbaikan: ${LAMP_REPAIR_COOLDOWN_DAYS} hari setelah diperbaiki`
      }</small></p>
      <p><b>🚧 Batas event negatif harian:</b> ${budget.usedToday}/${MAX_NEGATIVE_EVENTS_PER_DAY} terpakai · ${budget.allowed ? 'masih boleh' : 'ditahan'}${budget.blockedBy === 'keseimbangan' ? ' (keseimbangan)' : ''}<br>${escapeHtml(budget.advice)}</p>
      <p><b>⚖️ Keseimbangan ${BALANCE_WINDOW_DAYS} hari terakhir:</b> positif ${budget.balance.positive} vs negatif ${budget.balance.negative}<br>${escapeHtml(budget.balance.summary)}</p>
      <p><b>🎚️ Kesulitan ${escapeHtml(preset.label)}:</b> peluang negatif ×${fmt(scales.chance)} · biaya negatif ×${fmt(scales.impact)} · hadiah positif ×${fmt(scales.reward)}</p>
      <p><b>🗺️ Variasi aktivitas & event musiman:</b> ${variety.verdict}<br>${escapeHtml(variety.summary)}<br>Aktivitas: ${activities}<br>${nextFestival}<br><small>${escapeHtml(variety.advice)}</small></p>
    </details>`;
}
