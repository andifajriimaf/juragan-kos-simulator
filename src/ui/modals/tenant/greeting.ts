import type { GameState, RoomState } from '../../../types.ts';
import { formatRp as formatRupiah } from '../../../data/data.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodText,
} from '../../../game/economy/rentContracts.ts';
import { TRAIT_LABELS } from '../../../story/traits.ts';
import { describeTenantLoyaltyLine } from '../../../game/tenant/tenantLoyalty.ts';
import { describeTenantRoutine } from '../../../game/tenant/tenantPersonality.ts';
import {
  getTenantDecisionMemory,
  evaluateTenantStayReasons,
} from '../../../game/tenant/tenantMemory.ts';
import { getTenantNegotiationInsight } from '../../../game/tenant/tenantSocialAudit.ts';
import type { Tenant } from './context.ts';

const DECISION_REPLIES: Partial<Record<import('../../../game/tenant/tenantLoyalty.ts').TenantDecisionKind, string>> = {
  kasih_tempo: 'Makasih sudah kasih waktu tambahan, Juragan. Saya jadi bisa atur uang dulu.',
  tagih_penuh: 'Kemarin harus bayar penuh, jadi saya mesti lebih hemat minggu ini.',
  turunkan_tarif: 'Sejak sewanya turun, saya bisa sisihkan uang buat kebutuhan lain.',
  naikkan_tarif: 'Saya masih hitung anggaran buat tarif baru, Juragan.',
  selesaikan_keluhan: 'Makasih sudah menangani keluhan saya. Kamar ini jadi lebih nyaman.',
  abaikan_keluhan: 'Kalau ada masalah lagi, semoga kali ini bisa langsung ditangani ya.',
};

/** Kalimat pembuka penghuni dan baris info kamar (sewa, sifat, kepuasan, aktivitas). */
export function tenantGreeting(st: GameState, room: RoomState, t: Tenant, rent: number): { text: string; metaHtml: string } {
  const activityLabels: Record<string, string> = {
    in_room: 'Sedang di kamar',
    sleeping: 'Sedang tertidur pulas (Zzz)',
    out: 'Sedang keluar kos (Kuliah / Kerja)',
    garden_bench: 'Sedang duduk santai di kursi taman kolam mini',
    waiting_ojol: 'Menunggu pesanan Ojol di gerbang depan',
    shopping_kios: 'Sedang belanja / jajan di kios usaha sebelah',
    chatting_yard: 'Sedang ngobrol santai bareng anak kos di halaman',
    strolling_yard: 'Sedang jalan-jalan santai di halaman kos',
  };
  const actText = activityLabels[t.activity || 'in_room'] || 'Sedang di kamar';

  const periodText = getContractPeriodText(t.contractType);
  const partialPaid = Math.max(0, t.partialRentPaid ?? 0);
  const remainingDue = computeRemainingCycleDue(rent, partialPaid);
  const partialNote = partialPaid > 0 ? ` (sisa ${formatRupiah(remainingDue)})` : '';
  const memory = getTenantDecisionMemory(st, room.id, t.name);
  const recent = memory.lastDay !== null && st.day >= memory.lastDay && st.day - memory.lastDay < 3;
  const reply = recent && memory.lastKind ? DECISION_REPLIES[memory.lastKind] : undefined;
  let text = '';
  if (t.rentStatus === 'due') {
    text = `"Halo Juragan! Ini ${partialPaid > 0 ? 'sisa ' : ''}sewa untuk ${periodText}, ${formatRupiah(remainingDue)}."`;
  } else if (t.rentStatus === 'late') {
    text = `"Aduh maaf banget Juragan (nunggak ${Math.max(1, t.missedPayments)} hari)... ${t.excuse}"`;
  } else if (t.complaint && !t.complaint.resolved) {
    text = `"${t.complaint.message}"`;
  } else if (st.wifiBroken && t.wifiSensitive) {
    text = '"Juragan, WiFi-nya merah nih! Tolong di-restart dong di teras!"';
  } else if (room.lampBroken) {
    text = '"Lampu kamar saya putus nih Juragan, gelap banget."';
  } else if (reply) {
    text = '“' + reply + '”';
  } else if (t.matchScore > 0) {
    text = '"Suka banget sama kamar & dekorasinya Juragan, betah deh!"';
  } else {
    text = '"Kamarnya nyaman kok Juragan, makasih ya!"';
  }

  const traitInfo = TRAIT_LABELS[t.trait ?? 'ramah'];
  const sat = t.satisfaction ?? 74;
  let metaHtml = `<b>Kamar ${room.id}</b> &bull; Sewa <b>${formatRupiah(rent)}/${periodText}</b>${partialNote} &bull; Sifat: <b style="color:${traitInfo.color};">${traitInfo.label}</b> &bull; Kepuasan: <b>${sat}%</b> &bull; ${actText}`;
  // P4-29: loyalitas penghuni (dari kepuasan, lama tinggal, hubungan & keputusan Juragan).
  metaHtml += `<br/><b style="color:#0f766e;">${describeTenantLoyaltyLine(st, room.id, t)}</b>`;
  // C-22: rutinitas harian mengikuti profesi & sifat penghuni.
  metaHtml += `<br/><span style="font-size:10px;color:#475569;">${describeTenantRoutine(t)}</span>`;
  // C-25: ingatan penghuni terhadap keputusan Juragan (bila pernah ada).
  const memoryLine = memory.line;
  if (memoryLine) {
    metaHtml += `<br/><span style="font-size:10px;color:#7c3aed;">${memoryLine}</span>`;
  }
  // C-26: alasan penghuni bertahan/ragu/ingin pindah.
  const stayRow = evaluateTenantStayReasons(st, room.id).rows[0];
  if (stayRow) {
    metaHtml += `<br/><span style="font-size:10px;color:${stayRow.verdict === 'betah' ? '#15803d' : stayRow.verdict === 'ragu' ? '#b45309' : '#b91c1c'};">🏠 ${stayRow.summary} ${stayRow.factors.slice(0, 2).join(' · ')}</span>`;
  }
  // C-27: wawasan negosiasi & perpanjangan kontrak (tampil saat negosiasi / menunggak).
  if (t.rentNegotiation || t.rentStatus === 'late') {
    const nego = getTenantNegotiationInsight(st, room.id);
    if (nego) {
      metaHtml += `<br/><span style="font-size:10px;color:#0f766e;">${nego.line}</span>`;
    }
  }
  return { text, metaHtml };
}
