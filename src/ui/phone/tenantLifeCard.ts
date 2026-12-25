// Kartu "Evaluasi Penghuni & Simulasi Kehidupan" (C-21..C-30) di HP → Kamar Kos.
// Hanya merender HTML dari modul audit murni; tanpa alokasi di render loop dan
// tanpa menyentuh atribut filter/kartu kamar yang dipakai tes lama.

import type { GameState } from '../../types.ts';
import { escapeHtml } from '../html.ts';
import { evaluateTenantPersonality } from '../../game/tenant/tenantPersonality.ts';
import {
  evaluateTenantMemory,
  evaluateTenantStayReasons,
} from '../../game/tenant/tenantMemory.ts';
import {
  evaluateComplaintVariety,
  evaluateContractNegotiations,
  evaluateDramaVariety,
  evaluateTenantInteractions,
} from '../../game/tenant/tenantSocialAudit.ts';
import {
  evaluateAlumniRelations,
  evaluateTenantStories,
} from '../../game/tenant/tenantStoryAudit.ts';

/** C-21..C-30: kartu evaluasi penghuni & simulasi kehidupan (dilipat). */
export function renderTenantLifeCard(st: GameState): string {
  const persona = evaluateTenantPersonality(st);
  const interactions = evaluateTenantInteractions(st);
  const complaints = evaluateComplaintVariety(st);
  const memory = evaluateTenantMemory(st);
  const stay = evaluateTenantStayReasons(st);
  const negotiations = evaluateContractNegotiations(st);
  const drama = evaluateDramaVariety(st);
  const stories = evaluateTenantStories(st);
  const alumni = evaluateAlumniRelations(st);

  const routineRows = persona.rows
    .slice(0, 4)
    .map(
      (r) =>
        `K.${r.roomId} ${escapeHtml(r.tenantName)} (${escapeHtml(r.archetypeLabel)} · ${escapeHtml(r.traitLabel)}): ${escapeHtml(r.routineText)}`
    )
    .join(' · ');

  const interactionRows = interactions.pairs
    .slice(0, 4)
    .map((p) => escapeHtml(p.summary))
    .join(' · ');

  const memoryRows = memory.rows
    .slice(0, 4)
    .map((m) => escapeHtml(m.line))
    .join(' · ');

  const stayRows = stay.rows
    .slice(0, 4)
    .map(
      (r) =>
        `${escapeHtml(r.tenantName)} (K.${r.roomId}): ${escapeHtml(r.verdict)} · ${escapeHtml(r.factors.slice(0, 3).join(' · '))}`
    )
    .join(' · ');

  const storyRows = stories.rows
    .slice(0, 4)
    .map(
      (r) =>
        `${escapeHtml(r.tenantName)} (${r.daysStayed} hr): ${r.completedCount} selesai · ${r.availableCount} tersisa${r.longStayAvailable > 0 ? ` (${r.longStayAvailable} penghuni lama)` : ''}`
    )
    .join(' · ');

  const alumniRows = alumni.rows
    .slice(0, 4)
    .map((r) => escapeHtml(r.note))
    .join(' · ');

  return `<details class="hp-card"><summary>👥 Evaluasi Penghuni &amp; Simulasi Kehidupan</summary>
      <p><b>🧠 Kepribadian &amp; rutinitas profesi:</b><br>${escapeHtml(persona.summary)}${routineRows ? `<br><small>${routineRows}</small>` : ''}<br><small>${escapeHtml(persona.advice)}</small></p>
      <p><b>🤝 Interaksi antarpenghuni:</b><br>${escapeHtml(interactions.summary)}${interactionRows ? `<br><small>${interactionRows}</small>` : ''}<br><small>${escapeHtml(interactions.advice)}</small></p>
      <p><b>💬 Variasi keluhan &amp; cara selesai:</b><br>${escapeHtml(complaints.summary)}<br><small>${escapeHtml(complaints.advice)}</small></p>
      <p><b>📝 Ingatan keputusan Juragan:</b><br>${escapeHtml(memory.summary)}${memoryRows ? `<br><small>${memoryRows}</small>` : ''}<br><small>${escapeHtml(memory.advice)}</small></p>
      <p><b>🏠 Alasan penghuni bertahan/pindah:</b><br>${escapeHtml(stay.summary)}${stayRows ? `<br><small>${stayRows}</small>` : ''}<br><small>${escapeHtml(stay.advice)}</small></p>
      <p><b>💬 Negosiasi harga &amp; perpanjangan kontrak:</b><br>${escapeHtml(negotiations.summary)}<br><small>${escapeHtml(negotiations.advice)}</small></p>
      <p><b>⚖️ Konflik kecil &amp; mediasi:</b> ${escapeHtml(drama.verdict)}<br>${escapeHtml(drama.summary)}<br><small>${escapeHtml(drama.advice)}</small></p>
      <p><b>📖 Cerita personal penghuni lama:</b><br>${escapeHtml(stories.summary)}${storyRows ? `<br><small>${storyRows}</small>` : ''}<br><small>${escapeHtml(stories.advice)}</small></p>
      <p><b>🎓 Hubungan sosial dengan alumni:</b><br>${escapeHtml(alumni.summary)}${alumniRows ? `<br><small>${alumniRows}</small>` : ''}<br><small>${escapeHtml(alumni.advice)}</small></p>
    </details>`;
}
