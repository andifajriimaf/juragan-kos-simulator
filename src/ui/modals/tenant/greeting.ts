import type { GameState, RoomState } from '../../../types.ts';
import { formatRp as formatRupiah } from '../../../data/data.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodText,
} from '../../../game/economy/rentContracts.ts';
import { TRAIT_LABELS } from '../../../story/traits.ts';
import { describeTenantLoyaltyLine } from '../../../game/tenant/tenantLoyalty.ts';
import type { Tenant } from './context.ts';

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
  return { text, metaHtml };
}
