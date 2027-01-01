import { computeBuDewiDeliveryPayout } from '../../game/economy/buDewiErrand.ts';
import { canAnswerLaundryWa } from '../../game/economy/laundryWa.ts';
import { phoneIcon, slimMenu, slimSearch } from './slimControls.ts';
// Layar WhatsApp di HP Juragan (tab "wa"): 1 ruang chat per penghuni, tindakan
// keluhan/tagihan, info paket COD di depan pintu, dan panduan WA.
// Dipindah dari `JuraganPhoneUI.renderWhatsApp` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState, WhatsAppMessage } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { renderUiState } from '../uiStates.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { computeMiddleCounterRent } from '../../game/economy/rentUpgrade.ts';
import {
  computeRemainingCycleDue,
  getContractPeriodLabel,
  getContractPeriodText,
} from '../../game/economy/rentContracts.ts';
import { escapeHtml } from '../html.ts';
import { makeUniqueNpcAvatar } from '../dialogue/npcAvatar.ts';

export type WaFilterMode = 'all' | 'unread' | 'urgent';

export interface WhatsAppTabView {
  /** Key ruang chat yang sedang dibuka (null = daftar ruang chat). */
  activeWaMsgId: string | null;
  showWaGuide: boolean;
  waFilter?: WaFilterMode;
}

export interface WhatsAppTabResult {
  html: string;
  /** Ruang chat dibuka: layar perlu di-scroll ke pesan terbaru setelah HTML dipasang. */
  scrollThreadToBottom: boolean;
}

/** Filter daftar ruang chat WA berdasarkan chip Semua / Belum Dibaca / Keluhan & Tagihan. */
export function filterWhatsAppThreads(
  st: GameState,
  threads: readonly WaThread[],
  filter: WaFilterMode = 'all'
): WaThread[] {
  if (filter === 'all') return [...threads];
  if (filter === 'unread') {
    return threads.filter((th) => th.items.some((m) => !m.read));
  }
  return threads.filter((th) => {
    if (threadNeedsAction(st, th) > 0) return true;
    return th.items.some(
      (m) =>
        Boolean(m.complaintId) ||
        m.waContext === 'rent_nego_followup' ||
        m.waContext === 'rent_upgrade' ||
        /sewa|tagihan|bayar|tunggak|keluhan|rusak|bocor|lampu|kamar/i.test(m.text || '')
    );
  });
}

/** HTML layar WhatsApp: daftar ruang chat, atau isi ruang chat yang sedang dibuka. */
export function renderWhatsAppTab(st: GameState, view: WhatsAppTabView): WhatsAppTabResult {
  const allMsgs = collectWhatsAppMessages(st);
  const threads = groupWhatsAppThreads(st, allMsgs);
  const threadView = renderWhatsAppThreadView(st, threads, view);
  if (threadView) return threadView;
  const activeFilter: WaFilterMode = view.waFilter ?? 'all';
  const filteredThreads = filterWhatsAppThreads(st, threads, activeFilter);
  const listHtml =
    filteredThreads.length > 0
      ? renderWhatsAppThreadList(st, filteredThreads)
      : renderUiState(
          'empty',
          activeFilter === 'unread'
            ? 'Semua pesan sudah dibaca!'
            : activeFilter === 'urgent'
              ? 'Tidak ada chat keluhan atau tagihan saat ini.'
              : 'Belum ada pesan WhatsApp.',
          {
            hint:
              activeFilter === 'unread' || activeFilter === 'urgent'
                ? 'Ganti filter untuk melihat obrolan lain.'
                : 'Penghuni akan mengirim chat saat ada keluhan atau tagihan.',
            extraClass: 'phone-empty',
          }
        );
  const pkgBannerHtml = renderWhatsAppPackageBanner(st);
  const unreadCount = allMsgs.filter((m) => !m.read).length;
  const unreadThreadCount = threads.filter((th) => th.items.some((m) => !m.read)).length;
  const urgentThreadCount = filterWhatsAppThreads(st, threads, 'urgent').length;
  const filterChipsHtml = `
      <div class="wa-filter-chips" role="tablist" aria-label="Filter Chat WhatsApp">
        <button type="button" class="wa-filter-chip ${activeFilter === 'all' ? 'active' : ''}" data-wa-filter="all">Semua (${threads.length})</button>
        <button type="button" class="wa-filter-chip ${activeFilter === 'unread' ? 'active' : ''}" data-wa-filter="unread">Belum Dibaca${unreadThreadCount > 0 ? ` (${unreadThreadCount})` : ''}</button>
        <button type="button" class="wa-filter-chip ${activeFilter === 'urgent' ? 'active' : ''}" data-wa-filter="urgent">Keluhan/Tagihan${urgentThreadCount > 0 ? ` (${urgentThreadCount})` : ''}</button>
      </div>
    `;
  const waGuideHtml = view.showWaGuide
    ? `
        <div class="phone-guide-card">
          <h4>Panduan WhatsApp Juragan</h4>
          <ul class="phone-guide-list">
            <li><b>1 Ruang per Penghuni:</b> Semua chat dari anak kos yang sama otomatis tergabung rapi.</li>
            <li><b>Keluhan &amp; Tagihan:</b> Ketuk chat bertanda <b>!</b> lalu tekan tombol tindakan di bawah ruang chat.</li>
            <li><b>Info Paket COD:</b> Saat kamu taruh paket di depan pintu kamar terkunci, tombol <b>Kabari via WA (+Tip)</b> muncul di sini.</li>
          </ul>
          <button type="button" class="phone-btn-primary" id="btn-dismiss-wa-guide" style="margin-top:6px;">Tutup ✓</button>
        </div>
      `
    : '';

  return {
    scrollThreadToBottom: false,
    html: `
      <div class="phone-app-header wa-header">
        ${phoneIcon('wa')}
        <div class="phone-header-copy">
          <div class="wa-chat-name" aria-label="WhatsApp Juragan · ${unreadCount} pesan belum dibaca">WhatsApp</div>
          ${activeFilter === 'all' ? '' : `<div class="wa-chat-sub">${activeFilter === 'unread' ? 'Belum dibaca' : 'Keluhan/Tagihan'}</div>`}
        </div>
        <button id="btn-toggle-wa-guide" type="button" aria-label="Panduan WhatsApp">${phoneIcon('info')}</button>
      </div>
      ${slimSearch('waquery', filterChipsHtml, activeFilter !== 'all')}
      <div class="wa-list">
        <small data-hp-empty hidden>Tidak ada obrolan yang cocok.</small>
        ${waGuideHtml}
        ${pkgBannerHtml}
        ${listHtml}
      </div>
    `,
  };
}

function collectWhatsAppMessages(st: GameState) {
  const allMsgs = [...(st.whatsappMessages || [])];
  // Guarantee EVERY room with an active unresolved complaint always appears in WhatsApp
  // (even if an older chat was trimmed or a complaint was created without a WA entry).
  st.rooms.forEach((room, roomIndex) => {
    const cmp = room.tenant?.complaint;
    if (!cmp || cmp.resolved || !room.tenant) return;
    const hasMsg = allMsgs.some((m) => m.roomIndex === roomIndex && m.complaintId === cmp.id);
    if (!hasMsg) {
      allMsgs.push({
        id: `wa_sync_${cmp.id}_${roomIndex}`,
        roomIndex,
        roomId: room.id,
        senderName: room.tenant.name,
        senderRole: room.tenant.archetypeLabel,
        avatarUrl: '',
        day: st.day,
        timeLabel: 'Baru',
        text: cmp.message,
        read: false,
        complaintId: cmp.id,
      });
    }
  });
  return allMsgs;
}

/** Kunci ruang chat WhatsApp (1 ruang per nama pengirim + nomor kamar). */
export function getWhatsAppThreadKey(m: Pick<WhatsAppMessage, 'senderName' | 'roomId'>): string {
  return `${m.senderName}::${m.roomId}`;
}

/** Tandai hanya chat yang dibuka, termasuk keluhan yang dipulihkan dari data kamar. */
export function markWhatsAppThreadRead(st: GameState, threadKey: string) {
  const messages = collectWhatsAppMessages(st);
  const savedCount = st.whatsappMessages?.length ?? 0;
  let roomId: number | undefined;
  let hasUnreadWa = false;
  for (let i = 0; i < messages.length; i++) {
    const msg = messages[i];
    if (getWhatsAppThreadKey(msg) !== threadKey) {
      if (!msg.read) hasUnreadWa = true;
      continue;
    }
    roomId = msg.roomId;
    msg.read = true;
    // Simpan juga pesan pemulihan agar tidak muncul lagi sebagai belum dibaca.
    if (i >= savedCount) (st.whatsappMessages ??= []).push(msg);
  }
  // Pengumuman staf dan pesan penghuni bisa berbagi nomor kamar yang sama.
  if (roomId === undefined || messages.some(m => !m.read && m.roomId === roomId)) return null;
  return { roomId, hasUnreadWa };
}

export interface WaThread {
  key: string;
  items: NonNullable<GameState['whatsappMessages']>;
  latest: NonNullable<GameState['whatsappMessages']>[number];
}

function threadNeedsAction(st: GameState, thread: WaThread): number {
  if (canAnswerLaundryWa(st, thread.latest)) return 1;
  for (const m of thread.items) {
    const room = m.roomIndex >= 0 ? st.rooms[m.roomIndex] : undefined;
    const t = room?.tenant;
    if (!t) continue;
    if (t.complaint && !t.complaint.resolved && m.complaintId === t.complaint.id) return 1;
    if (t.rentNegotiation?.status === 'pending' && t.name === m.senderName) return 1;
  }
  return 0;
}

function groupWhatsAppThreads(st: GameState, allMsgs: NonNullable<GameState['whatsappMessages']>): WaThread[] {
  // Group all messages by NPC (senderName + roomId) into 1 conversation thread per NPC, newest thread first.
  const threadMap = new Map<string, typeof allMsgs>();
  for (const m of allMsgs) {
    const k = getWhatsAppThreadKey(m);
    const arr = threadMap.get(k);
    if (arr) {
      arr.push(m);
      threadMap.delete(k);
      threadMap.set(k, arr);
    } else {
      threadMap.set(k, [m]);
    }
  }
  const threads: WaThread[] = [...threadMap.entries()]
    .map(([key, items]) => ({
      key,
      items, // chronological (oldest -> newest)
      latest: items[items.length - 1],
    }))
    .reverse();
  threads.sort((a, b) => {
    const unreadA = a.items.some((m) => !m.read) ? 1 : 0;
    const unreadB = b.items.some((m) => !m.read) ? 1 : 0;
    return threadNeedsAction(st, b) - threadNeedsAction(st, a) || unreadB - unreadA;
  });
  return threads;
}

/** Pilihan balasan cepat kontekstual supaya chat WA dari NPC terasa 2 arah (tidak seperti spam). */
export function getWaQuickReplies(msg: WhatsAppMessage): readonly string[] {
  const lower = (msg.text || '').toLowerCase();
  if (msg.waContext === 'rent_nego_followup') {
    if (/pamit|pindah/.test(lower)) {
      return [
        'Siap, terima kasih sudah ngekos di sini ya. Sukses selalu 🙏',
        'Baik, saya pahami. Semoga lancar di tempat baru nanti 😊',
        'Makasih banyak ya, pintu kos selalu terbuka kalau mau balik 👍',
      ];
    }
    return [
      'Siap, makasih ya sudah berusaha 🙏',
      'Oke, semoga rezekinya lancar & betah di sini ya 😊',
      'Bagus, kalau pas transfer kabari ya 👍',
    ];
  }
  if (msg.waContext === 'rent_upgrade') {
    return [
      'Sama-sama! Semoga makin betah ya 😊',
      'Siap, terima kasih sudah mau lanjut ngekos 🙏',
      'Oke, kalau ada kendala kabari aja ya 👍',
    ];
  }
  if (/izin pulang|pulang dulu/.test(lower)) {
    return [
      'Oke Jang, hati-hati di jalan ya 👍',
      'Makasih ya, besok pagi gas lagi 💪',
      'Siap, gerbang biar saya yang cek malam ini 🔐',
    ];
  }
  if (/telat.*bayar|bayar.*telat|kiriman.*telat|minta jeda|minta waktu|minta keringanan|tunda bayar/.test(lower)) {
    return [
      'Oke gapapa, saya kasih jeda 3 hari ya. Fokus dulu aja 👍',
      'Boleh, saya kasih kelonggaran beberapa hari. Kabari kalau sudah masuk 😊',
      'Maaf belum bisa, pembayaran tetap ikut ketentuan awal ya 🙏',
    ];
  }
  if (/masak mie|lagi sibuk|makan malam hehe/.test(lower)) {
    return [
      'Maaf banget ya tadi lagi sibuk, besok saya bantu beliin deh 🙏',
      'Aduh maaf kelewat tadi, selamat makan mie-nya ya 😊',
      'Hehe maaf ya tadi repot banget, lain kali langsung saya antar 👍',
    ];
  }
  if (/ganti rugi|nggak dianter|nggak diambil|hilang|ilang|kecewa|parah|marah|😠|😡/.test(lower)) {
    return [
      'Maaf banget ya, sudah saya ganti rugi 🙏',
      'Aduh kelupaan tadi, maaf banget nggak bakal terulang 😔',
      'Iya maaf salah saya, lain kali langsung saya antar cepat!',
    ];
  }
  if (msg.complaintId || /bocor|rusak|mati|berisik|kotor|panas|bau|perbaik|tolong|keluh|mampet|rembes/.test(lower)) {
    return [
      'Siap, segera saya cek & bereskan ya 👍',
      'Maaf bikin nggak nyaman, langsung saya tangani 🙏',
      'Oke, makasih sudah kasih info!',
    ];
  }
  if (/pamit pindah|pindah kos|keluar kos|berat banget buat kantong/.test(lower)) {
    return [
      'Siap, terima kasih sudah ngekos di sini ya. Sukses selalu 🙏',
      'Baik, saya pahami. Semoga lancar di tempat baru nanti 😊',
      'Makasih banyak ya, pintu kos selalu terbuka kalau mau balik 👍',
    ];
  }
  if (/lulus|cum laude|traktir|cicipin|kue bolu|resep rahasia|akur banget|kabar baik/.test(lower)) {
    return [
      'Alhamdulillah, selamat ya! Ikut senang banget dengarnya 🎉',
      'Wah keren banget! Siap, nanti saya samperin langsung ya 😊',
      'Mantap! Selamat ya, terima kasih sudah berbagi kabar baik 🙏',
    ];
  }
  if (/sidang|skripsi|minta doa|deg-degan|lomba|voting|final/.test(lower)) {
    return [
      'Semangat ya! Saya doakan lancar & sukses 🙏',
      'Bismillah pasti bisa! Fokus & istirahat yang cukup ya 💪',
      'Siap, didoakan lancar semua urusannya! Kabari hasilnya ya 😊',
    ];
  }
  if (/ribut|adu mulut/.test(lower)) {
    return [
      'Siap, saya langsung ke sana buat bantu tenangkan ya!',
      'Oke terima kasih infonya, segera saya cek ke kamar 🙏',
      'Baik, jangan panik ya — saya bantu mediasi sekarang 👍',
    ];
  }
  if (/kerja sama|tawarin|perpanjang kontrak|katering/.test(lower)) {
    return [
      'Menarik banget! Yuk kita obrolin langsung detailnya ya 🤝',
      'Siap, ide bagus tuh! Nanti kita ketemu bahas bareng 😊',
      'Oke, nanti saya cek dulu lalu kita bicarakan langsung ya 👍',
    ];
  }
  if (/paket|kurir|\btip\b/.test(lower) && /makasih|terima kasih|ambil|sampai|antar/.test(lower)) {
    return [
      'Sama-sama! Makasih juga tip-nya ya 😊',
      'Siap, senang bisa bantu! Kabari kalau ada paket lagi 👍',
      'Oke sip, sama-sama ya 🙏',
    ];
  }
  if (/sewa|bayar|lunas|nunggak|tagih|dp|deposit|gaji/.test(lower) || (/transfer/.test(lower) && !/\btip\b/.test(lower))) {
    return [
      'Oke sip, makasih banyak ya 👍',
      'Diterima, makasih sudah tepat waktu 😊',
      'Baik, kabari aja kalau ada kendala ya',
    ];
  }
  if (/boleh |bisa pasang|bisa dibantu|tanya-tanya|tanya kamar|pinjam|kunci gerbang|parkir|konten|masak bareng/.test(lower)) {
    return [
      'Boleh dong! Nanti kita obrolin langsung di teras ya 😊',
      'Siap, nanti saya cek & bantu aturkan ya 👍',
      'Oke, ketemu langsung sebentar yuk biar jelas 🙏',
    ];
  }
  if (/makasih|terima kasih|nyaman|betah|keren|senang|mantap|enak|puas/.test(lower)) {
    return [
      'Sama-sama!',
      'Syukurlah, semoga makin betah di kos 🙏',
      'Siap, sama-sama 👍',
    ];
  }
  return [
    'Makasih infonya!',
    'Oke, sudah saya catat 🙏',
    'Baik, kabari lagi kalau ada apa-apa 😊',
  ];
}

/** Kartu tindakan untuk satu kamar (keluhan, nego sewa, tagihan, titipan Bu Dewi). */
function buildWaThreadActionCards(
  st: GameState,
  roomIndex: number,
  senderName: string,
  threadItems: readonly WhatsAppMessage[],
  showResolvedPill: boolean
): string {
  const room = st.rooms[roomIndex];
  const complaint = room?.tenant?.complaint;
  const hasComplaintInThread = threadItems.some((m) => Boolean(m.complaintId));
  const isMatchingComplaint = Boolean(
    complaint && !complaint.resolved && threadItems.some((m) => m.complaintId === complaint.id)
  );

  let actionHtml = '';
  if (isMatchingComplaint && complaint && room) {
    if (complaint.repairCost && complaint.repairCost > 0) {
      const canAfford = st.money >= complaint.repairCost;
      actionHtml = `
          <div class="wa-action-card">
            <div class="wa-action-title">Tindakan Perbaikan Darurat · Kamar ${room.id}</div>
            <div class="wa-action-sub">Biaya tukang &amp; suku cadang: <b>−${formatRp(complaint.repairCost)}</b></div>
            <button data-wa-action="repair" data-wa-room="${roomIndex}" class="btn-danger" ${canAfford ? '' : 'disabled'}>
              Panggil Tukang &amp; Perbaiki (−${formatRp(complaint.repairCost)})
            </button>
          </div>
        `;
    } else {
      const fulfilled =
        (complaint.kind === 'ac' && Boolean(room.furniture.ac)) ||
        (complaint.kind === 'kasur_mewah' && Boolean(room.furniture.kasur_mewah)) ||
        (complaint.kind === 'paint' && room.wallPaint === complaint.targetPaint) ||
        (complaint.kind === 'wifi_pro' && Boolean(st.upgrades.wifi_pro)) ||
        (complaint.kind === 'rak_sepatu' && Boolean(st.upgrades.rak_sepatu));
      const guideText =
        complaint.kind === 'wifi_pro'
          ? 'Panduan: klik <b>Buka Toko</b> di bawah untuk langsung ke <b>Renovasi → Fasilitas → Router WiFi Fiber 100Mbps</b>, lalu kembali ke WA ini untuk konfirmasi.'
          : complaint.kind === 'rak_sepatu'
            ? 'Panduan: klik <b>Buka Toko</b> di bawah untuk langsung ke <b>Renovasi → Fasilitas → Rak Sepatu Bersama</b>, lalu kembali ke WA ini untuk konfirmasi.'
            : complaint.kind === 'ac'
              ? 'Pasang <b>AC Dingin</b> lewat tombol <b>Buka Toko</b> → sewa kamar otomatis naik <b>+Rp 260.000/10 hr</b> & +0,25★ Rating!'
              : complaint.kind === 'kasur_mewah'
                ? 'Pasang <b>Kasur Springbed</b> lewat tombol <b>Buka Toko</b> → sewa kamar otomatis naik <b>+Rp 160.000/10 hr</b> & +0,25★ Rating!'
                : 'Buka Toko untuk pasang barang/cat yang diminta (+0,25★ Rating & sewa kamar naik)';
      actionHtml = fulfilled
        ? `
            <div class="wa-action-card">
              <div class="wa-action-title">Permintaan Kamar ${room.id} Sudah Terpenuhi!</div>
              <button data-wa-action="claim" data-wa-room="${roomIndex}" class="btn-success">
                Konfirmasi Selesai (+0,25★ Rating &amp; Sewa Naik)
              </button>
            </div>
          `
        : `
            <div class="wa-action-card">
              <div class="wa-action-title">Permintaan Upgrade Kamar ${room.id}</div>
              <div class="wa-action-sub">${guideText}</div>
              <button data-wa-action="shop" data-wa-room="${roomIndex}" data-wa-kind="${complaint.kind}" class="btn-primary">Buka Toko [B]</button>
            </div>
          `;
    }
  } else if (showResolvedPill && hasComplaintInThread) {
    actionHtml = `<div class="wa-resolved-pill">✓ Keluhan sebelumnya sudah ditangani!</div>`;
  }
  const rentNego = room?.tenant?.rentNegotiation;
  const hasPendingRentNego = Boolean(
    rentNego && rentNego.status === 'pending' && room?.tenant?.name === senderName
  );
  if (hasPendingRentNego && rentNego && room) {
    const round = rentNego.round ?? 1;
    const middleRent = computeMiddleCounterRent(rentNego.offerRent, rentNego.proposedRent);
    const canCounterMiddle = round < 2 && middleRent > rentNego.offerRent && middleRent < rentNego.proposedRent;
    const roundBadge = round >= 2 ? ' (Ronde 2/2 · Tawaran Terakhir)' : '';
    const periodText = getContractPeriodText(room.tenant?.contractType);
    actionHtml += `
        <div class="wa-action-card">
          <div class="wa-action-title">Nego Kenaikan Sewa Kamar ${room.id}${roundBadge}</div>
          <div class="wa-action-sub">Tarif baru: <b>${formatRp(rentNego.proposedRent)}</b> · Tawaran ${escapeHtml(senderName)}: <b>${formatRp(rentNego.offerRent)}</b>/${periodText} (berlaku tagihan depan · ${getContractPeriodLabel(room.tenant?.contractType)}).</div>
          <div style="display:flex;flex-direction:column;gap:5px;margin-top:6px;">
            <button data-wa-action="rent-nego-accept" data-wa-room="${roomIndex}" class="btn-success">
              Kasih Harga Nego (${formatRp(rentNego.offerRent)}) · +6% Kepuasan
            </button>
            ${
              canCounterMiddle
                ? `<button data-wa-action="rent-nego-counter" data-wa-room="${roomIndex}" class="phone-btn-secondary">
                    Tawar Tengah (${formatRp(middleRent)}) · Nego Lagi
                  </button>`
                : ''
            }
            <button data-wa-action="rent-nego-insist" data-wa-room="${roomIndex}" class="phone-btn-primary">
              Tetap Harga Penuh (${formatRp(rentNego.proposedRent)})
            </button>
          </div>
        </div>
      `;
  }
  if (room?.tenant && (room.tenant.rentStatus === 'late' || room.tenant.rentStatus === 'due')) {
    const isLate = room.tenant.rentStatus === 'late';
    const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
    const lateDays = Math.min(Math.max(1, room.tenant.missedPayments ?? 1), lateLimit);
    const cycleRent = room.tenant.agreedRent ?? 0;
    const partialPaid = Math.max(0, room.tenant.partialRentPaid ?? 0);
    const remainingDue = computeRemainingCycleDue(cycleRent, partialPaid);
    const periodText = getContractPeriodText(room.tenant.contractType);
    const periodLabel = getContractPeriodLabel(room.tenant.contractType);
    const remainingNote =
      partialPaid > 0
        ? `Sisa ${formatRp(remainingDue)} dari ${formatRp(cycleRent)} (cicilan ${formatRp(partialPaid)} sudah masuk) · `
        : `Tagihan ${formatRp(remainingDue)}/${periodText} · `;
    actionHtml += `
        <div class="wa-action-card">
          <div class="wa-action-title">${
            isLate
              ? `Kamar ${room.id} · Sewa Menunggak ${lateDays}/${lateLimit} hari!`
              : `Kamar ${room.id} · Sewa Jatuh Tempo`
          }</div>
          <div class="wa-action-sub">${remainingNote}${periodLabel} · ${
            isLate
              ? typeof room.tenant.politePayDay === 'number'
                ? `Sudah janji bayar Hari ${room.tenant.politePayDay}. Kalau tidak ditepati, ${escapeHtml(room.tenant.name)} langsung dipersilakan keluar (batas nunggak ${lateLimit} hari).`
                : `Kalau nunggak sampai hari ke-${lateLimit}, ${escapeHtml(room.tenant.name)} dipersilakan keluar — deposit jadi pengaman. Tagih sekarang via WA.`
              : `Kirim penagihan lewat WA agar ${escapeHtml(room.tenant.name)} langsung transfer ke m-Banking.`
          }</div>
          <button data-wa-action="chase-rent" data-wa-room="${roomIndex}" class="phone-btn-primary">${
            isLate ? 'Tagih Ulang Tunggakan via WA' : 'Tagih Sewa via WA (Transfer Bank)'
          }</button>
        </div>
      `;
  }

  const bdOrder = st.buDewiOrder;
  if (bdOrder && bdOrder.roomIndex === roomIndex) {
    if (bdOrder.status === 'pending_wa') {
      actionHtml += `
        <div class="wa-action-card" style="background:#fff7ed;border:1px solid #fdba74;">
          <div class="wa-action-title" style="color:#9a3412;">🍢 Titip Warung Bu Dewi (Batas 21:30)</div>
          <div class="wa-action-sub">${escapeHtml(bdOrder.tenantName)} titip <b>${escapeHtml(bdOrder.itemLabel)}</b> · Uang makan <b>${formatRp(bdOrder.cost)}</b> ditransfer saat kamu sanggupi + tip <b>${formatRp(bdOrder.tip)}</b>.</div>
          <div style="display:flex;gap:6px;margin-top:6px;">
            <button data-wa-action="budewi-accept" data-wa-room="${roomIndex}" class="btn-success" style="flex:1;">
              ✅ Sanggup Antar
            </button>
            <button data-wa-action="budewi-decline" data-wa-room="${roomIndex}" class="phone-btn-secondary" style="flex:1;">
              🙏 Lagi Sibuk (Tolak)
            </button>
          </div>
        </div>
      `;
    } else if (bdOrder.viaWa && !bdOrder.pickedUp && !bdOrder.placedAtDoor) {
      actionHtml += `
        <div class="wa-action-card" style="background:#fffbeb;border:1px solid #fcd34d;">
          <div class="wa-action-title" style="color:#92400e;">🍢 Titipan Aktif: ${escapeHtml(bdOrder.itemLabel)}</div>
          <div class="wa-action-sub">Beli di Warung Bu Dewi seberang & antar sebelum <b>21:30</b>. Mendadak sibuk? Bisa batal & kembalikan uang titipan (${formatRp(bdOrder.cost)}).</div>
          <button data-wa-action="budewi-cancel" data-wa-room="${roomIndex}" class="phone-btn-secondary" style="margin-top:6px;width:100%;">
            🙏 Batal & Kembalikan Uang Titipan
          </button>
        </div>
      `;
    }
  }
  return actionHtml;
}

function renderWhatsAppThreadView(st: GameState, threads: WaThread[], view: WhatsAppTabView): WhatsAppTabResult | null {
  const activeThread = view.activeWaMsgId
    ? threads.find((t) => t.key === view.activeWaMsgId) ?? null
    : null;

  if (activeThread) {
    const latest = activeThread.latest;
    const room = st.rooms[latest.roomIndex];
    const latestActionHtml = latest.laundryPermission ? '' : buildWaThreadActionCards(
      st,
      latest.roomIndex,
      latest.senderName,
      activeThread.items,
      true
    );
    const actionHtml = latestActionHtml;
    const rentNego = room?.tenant?.rentNegotiation;
    const hasPendingRentNego = Boolean(
      rentNego && rentNego.status === 'pending' && room?.tenant?.name === latest.senderName
    );
    const bubblesHtml = activeThread.items
      .map((m) =>
        m.isReminder
          ? `
              ${
                m.replyText
                  ? `<div class="wa-bubble outgoing"><div class="wa-bubble-text">${escapeHtml(m.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`
                  : ''
              }
              ${
                m.text
                  ? `<div class="wa-bubble incoming"><div class="wa-bubble-text">${escapeHtml(m.text)}</div><div class="wa-bubble-time">Hari ${m.day} · ${escapeHtml(m.timeLabel)}</div></div>`
                  : ''
              }
            `
          : `
              <div class="wa-bubble incoming">
                <div class="wa-bubble-text">${escapeHtml(m.text)}</div>
                <div class="wa-bubble-time">Hari ${m.day} · ${escapeHtml(m.timeLabel)}</div>
              </div>
              ${
                m.replyText
                  ? `<div class="wa-bubble outgoing"><div class="wa-bubble-text">${escapeHtml(m.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`
                  : ''
              }
            `
      )
      .join('');

    const avatarSrc = makeUniqueNpcAvatar(
      latest.senderName,
      latest.senderRole,
      room?.tenant?.shirtColor,
      room?.tenant?.skinColor
    );
    const headerName = latest.senderName;
    const headerSub = `${latest.roomId > 0 ? `Kamar ${latest.roomId} · ` : ''}${escapeHtml(latest.senderRole)}`;

    const hasInlineAction = latestActionHtml.trim().length > 0;
    let quickReplyHtml = '';
    if (canAnswerLaundryWa(st, latest)) {
      const id = escapeHtml(latest.id);
      const label = latest.laundryPermission === 'open' ? 'Boleh buka' : 'Boleh tutup';
      quickReplyHtml = `<div class="slim-replies rini-permission">
        <button type="button" data-wa-action="laundry-allow" data-wa-msg-id="${id}">${label}</button>
        ${latest.laundryDeferred ? '' : `<button type="button" data-wa-action="laundry-later" data-wa-msg-id="${id}">Nanti</button>`}
      </div>`;
    } else if (!latest.laundryPermission && latest.text && !latest.replyText && !hasPendingRentNego && !hasInlineAction) {
      const replies = getWaQuickReplies(latest);
      const replyButton = (text: string) =>
        `<button type="button" class="wa-quick-reply-chip" data-wa-action="quick-reply" data-wa-room="${latest.roomIndex}" data-wa-msg-id="${escapeHtml(latest.id)}" data-wa-reply="${escapeHtml(text)}">${escapeHtml(text)}</button>`;
      // Kalimat panjang tetap terbaca penuh sebelum dikirim.
      const short = replies.find(text => text.length <= 17);
      const options = replies.filter(text => text !== short).map(replyButton).join('');
      quickReplyHtml = `<div class="slim-replies">
        ${short ? replyButton(short) : ''}
        ${slimMenu('Balas ' + latest.senderName, (short ? 'Balas lain' : 'Balas cepat') + phoneIcon('down'), options)}
      </div>`;
    }

    return {
      scrollThreadToBottom: true,
      html: `
        <div class="phone-app-header wa-header">
          <button type="button" id="wa-back" aria-label="Kembali ke daftar chat">${phoneIcon('back')}</button>
          <img class="wa-avatar-sm" src="${avatarSrc}" alt="${escapeHtml(headerName)}" />
          <div class="phone-header-copy">
            <div class="wa-chat-name">${escapeHtml(headerName)}</div>
            <div class="wa-chat-sub">${headerSub}</div>
          </div>
        </div>
        <div class="wa-thread" id="wa-thread-scroll">
          ${bubblesHtml}
          ${latest.laundryDeferred && canAnswerLaundryWa(st, latest) ? '<div class="wa-bubble outgoing"><div class="wa-bubble-text">Nanti dulu, ya.</div></div>' : ''}
          ${actionHtml}
        </div>
        ${quickReplyHtml}
      `,
    };
  }
  return null;
}

function renderWhatsAppThreadList(st: GameState, threads: WaThread[]): string {
  return     threads.length === 0
      ? renderUiState('empty', 'Belum ada pesan WhatsApp dari anak kos.', {
          hint: 'Chat masuk akan muncul di sini saat penghuni menghubungi Juragan.',
          extraClass: 'phone-empty',
        })
      : threads
          .map(({ key, items, latest }) => {
            const room = st.rooms[latest.roomIndex];
            const isOpen = threadNeedsAction(st, { key, items, latest }) > 0;
            const unreadInThread = items.filter((m) => !m.read).length;
            const title = latest.roomId > 0 ? `${latest.senderName} (Kmr ${latest.roomId})` : latest.senderName;
            const avatarSrc = makeUniqueNpcAvatar(
              latest.senderName,
              latest.senderRole,
              room?.tenant?.shirtColor,
              room?.tenant?.skinColor
            );
            return `
                <button class="wa-list-item${unreadInThread > 0 ? ' wa-list-item--unread' : ''}" data-wa-search="${escapeHtml(title + ' ' + (latest.text || latest.replyText || ''))}" data-mid="${key.replace(/"/g, '&quot;')}">
                  <img class="wa-avatar" src="${avatarSrc}" alt="${escapeHtml(title)}" />
                  <div class="wa-list-body">
                    <div class="wa-list-top">
                      <span class="wa-list-name">${escapeHtml(latest.senderName)}</span>
                      <span class="wa-list-time">${latest.day === st.day ? escapeHtml(latest.timeLabel) : 'H-' + latest.day}</span>
                    </div>
                    <div class="wa-list-preview">${escapeHtml(latest.replyText && !latest.isReminder ? 'Kamu · ' + latest.replyText : latest.text || latest.replyText || '')}</div>
                  </div>
                  ${unreadInThread > 0 ? `<span class="wa-unread-badge" title="${unreadInThread} pesan belum dibaca">${unreadInThread > 9 ? '9+' : unreadInThread}</span>` : ''}
                  ${isOpen ? `<span class="wa-open-dot" title="Perlu ditangani">!</span>` : ''}
                </button>
              `;
          })
          .join('');;
}

function renderWhatsAppPackageBanner(st: GameState): string {
  const pendingPkg =
    st.ojolOrder?.active && st.ojolOrder.placedAtDoor && !st.ojolOrder.notifiedViaWa
      ? { kind: 'ojol' as const, roomIndex: st.ojolOrder.roomIndex, tenantName: st.ojolOrder.tenantName, itemLabel: st.ojolOrder.itemLabel, rewardText: 'Tip' }
      : st.buDewiOrder && st.buDewiOrder.pickedUp && st.buDewiOrder.placedAtDoor && !st.buDewiOrder.notifiedViaWa
        ? {
            kind: 'kresek' as const,
            roomIndex: st.buDewiOrder.roomIndex,
            tenantName: st.buDewiOrder.tenantName,
            itemLabel: st.buDewiOrder.itemLabel,
            rewardText: `${formatRp(computeBuDewiDeliveryPayout(st.buDewiOrder, st.timeOfDay).totalBack)}`,
          }
        : null;
  const pkgRoom = pendingPkg ? st.rooms[pendingPkg.roomIndex] : null;
  const pkgBannerHtml = pendingPkg
    ? `
        <div class="wa-action-card" style="background:#ecfdf5;border:1px solid #86efac;">
          <div class="wa-action-title" style="color:#166534;">${pendingPkg.kind === 'kresek' ? '🛍️ Kresek Makanan' : '📦 Paket'} di Depan Pintu Kamar ${pkgRoom?.id ?? ''}</div>
          <div class="wa-action-sub" style="color:#15803d;"><b>${pendingPkg.itemLabel}</b> untuk <b>${pendingPkg.tenantName}</b> sudah kamu taruh di depan pintu.</div>
          <button id="wa-btn-notify-pkg" class="btn-success" style="margin-top:6px;">
            📱 Kabari ${pendingPkg.tenantName} via WA (${pendingPkg.kind === 'kresek' ? `Ganti + Tip ${pendingPkg.rewardText}` : 'Dapat Tip'})
          </button>
        </div>
      `
    : '';
  return pkgBannerHtml;
}

