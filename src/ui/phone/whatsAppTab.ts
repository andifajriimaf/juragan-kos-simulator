// Layar WhatsApp di HP Juragan (tab "wa"): 1 ruang chat per penghuni, tindakan
// keluhan/tagihan, info paket COD di depan pintu, dan panduan WA.
// Dipindah dari `JuraganPhoneUI.renderWhatsApp` supaya tiap aplikasi HP punya modul
// sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG } from '../../data/economyConfig.ts';
import { escapeHtml } from '../html.ts';
import { makeUniqueNpcAvatar } from '../dialogue/npcAvatar.ts';

export interface WhatsAppTabView {
  /** Key ruang chat yang sedang dibuka (null = daftar ruang chat). */
  activeWaMsgId: string | null;
  showWaGuide: boolean;
}

export interface WhatsAppTabResult {
  html: string;
  /** Ruang chat dibuka: layar perlu di-scroll ke pesan terbaru setelah HTML dipasang. */
  scrollThreadToBottom: boolean;
}

/** HTML layar WhatsApp: daftar ruang chat, atau isi ruang chat yang sedang dibuka. */
export function renderWhatsAppTab(st: GameState, view: WhatsAppTabView): WhatsAppTabResult {
  const allMsgs = collectWhatsAppMessages(st);
  // Per-block group chats pinned above the private DM threads: all messages from tenants
  // of that block in one feed. Private threads stay the home of rent/complaint actions.
  const threads = [...buildBlockGroupThreads(st, allMsgs), ...groupWhatsAppThreads(st, allMsgs)];
  const threadView = renderWhatsAppThreadView(st, threads, view);
  if (threadView) return threadView;
  const listHtml = renderWhatsAppThreadList(st, threads);
  const pkgBannerHtml = renderWhatsAppPackageBanner(st);
  const unreadCount = allMsgs.filter((m) => !m.read).length;
  const waGuideHtml = view.showWaGuide
    ? `
        <div class="phone-guide-card" style="margin:8px 10px 4px;">
          <h4>Panduan WhatsApp Juragan</h4>
          <ul class="phone-guide-list">
            <li><b>1 Ruang per Penghuni + Grup Blok:</b> Chat pribadi tetap per anak kos; grup 👥 Blok A/B menampilkan kabar satu blok. Penghuni yang pindah/keluar otomatis tercatat keluar dari grup.</li>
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
        <button id="phone-go-home" class="phone-back-btn">←</button>
        <div style="flex:1;min-width:0;">
          <div class="wa-chat-name">WhatsApp Juragan</div>
          <div class="wa-chat-sub">${unreadCount > 0 ? `${unreadCount} pesan belum dibaca` : `${threads.length} ruang chat aktif`}</div>
        </div>
        <button id="btn-toggle-wa-guide" class="shop-help-btn ${view.showWaGuide ? 'active' : ''}" type="button" title="Panduan WhatsApp">?</button>
      </div>
      ${waGuideHtml}
      ${pkgBannerHtml}
      <div class="wa-list">${listHtml}</div>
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

type BlockLetter = 'A' | 'B';

function blockOfRoomId(roomId: number): BlockLetter {
  return roomId >= 300 ? 'B' : 'A';
}

/**
 * Synthetic per-block group threads (derived view; nothing extra is persisted).
 * A tenant belongs to the group of the block where their room is. When they move out
 * or switch blocks, their old messages stay in the feed and the group view appends a
 * "telah keluar dari grup" system pill — membership is always derived from live rooms.
 */
function buildBlockGroupThreads(st: GameState, allMsgs: NonNullable<GameState['whatsappMessages']>) {
  const groups: ReturnType<typeof groupWhatsAppThreads> = [];
  const blocks: BlockLetter[] = st.upgrades.lahan_baru ? ['A', 'B'] : ['A'];
  for (const block of blocks) {
    const items = allMsgs.filter((m) => m.roomId > 0 && blockOfRoomId(m.roomId) === block);
    if (items.length === 0) continue;
    groups.push({ key: `group:${block}`, items, latest: items[items.length - 1] });
  }
  return groups;
}

function groupWhatsAppThreads(st: GameState, allMsgs: NonNullable<GameState['whatsappMessages']>) {
  const getThreadKey = (m: (typeof allMsgs)[number]) => `${m.senderName}::${m.roomId}`;

  // Group all messages by NPC (senderName + roomId) into 1 conversation thread per NPC, newest thread first
  const threadMap = new Map<string, typeof allMsgs>();
  for (const m of allMsgs) {
    const k = getThreadKey(m);
    const arr = threadMap.get(k);
    if (arr) {
      arr.push(m);
      threadMap.delete(k);
      threadMap.set(k, arr);
    } else {
      threadMap.set(k, [m]);
    }
  }
  const threads = [...threadMap.entries()]
    .map(([key, items]) => ({
      key,
      items, // chronological (oldest -> newest)
      latest: items[items.length - 1],
    }))
    .reverse()
    .sort((a, b) => {
      const roomA = st.rooms[a.latest.roomIndex];
      const roomB = st.rooms[b.latest.roomIndex];
      const openA =
        roomA?.tenant?.complaint &&
        !roomA.tenant.complaint.resolved &&
        a.items.some((m) => m.complaintId === roomA.tenant?.complaint?.id)
          ? 1
          : 0;
      const openB =
        roomB?.tenant?.complaint &&
        !roomB.tenant.complaint.resolved &&
        b.items.some((m) => m.complaintId === roomB.tenant?.complaint?.id)
          ? 1
          : 0;
      return openB - openA;
    });
  return threads;
}

function renderWhatsAppThreadView(st: GameState, threads: ReturnType<typeof groupWhatsAppThreads>, view: WhatsAppTabView): WhatsAppTabResult | null {
  const activeThread = view.activeWaMsgId
    ? threads.find((t) => t.key === view.activeWaMsgId) ?? null
    : null;

  if (activeThread && activeThread.key.startsWith('group:')) {
    return renderBlockGroupThreadView(st, activeThread, view);
  }
  if (activeThread) {
    const latest = activeThread.latest;
    const room = st.rooms[latest.roomIndex];
    const complaint = room?.tenant?.complaint;
    const hasComplaintInThread = activeThread.items.some((m) => Boolean(m.complaintId));
    const isMatchingComplaint = Boolean(
      complaint &&
        !complaint.resolved &&
        activeThread.items.some((m) => m.complaintId === complaint.id)
    );

    let actionHtml = '';
    if (isMatchingComplaint && complaint && room) {
      if (complaint.repairCost && complaint.repairCost > 0) {
        const canAfford = st.money >= complaint.repairCost;
        actionHtml = `
            <div class="wa-action-card">
              <div class="wa-action-title">Tindakan Perbaikan Darurat</div>
              <div class="wa-action-sub">Biaya tukang &amp; suku cadang: <b>−${formatRp(complaint.repairCost)}</b></div>
              <button data-wa-action="repair" data-wa-room="${latest.roomIndex}" class="btn-danger" ${canAfford ? '' : 'disabled'}>
                Panggil Tukang &amp; Perbaiki (−${formatRp(complaint.repairCost)})
              </button>
            </div>
          `;
      } else {
        const fulfilled =
          (complaint.kind === 'ac' && Boolean(room.furniture.ac)) ||
          (complaint.kind === 'paint' && room.wallPaint === complaint.targetPaint) ||
          (complaint.kind === 'wifi_pro' && Boolean(st.upgrades.wifi_pro));
        actionHtml = fulfilled
          ? `
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Sudah Terpenuhi!</div>
                <button data-wa-action="claim" data-wa-room="${latest.roomIndex}" class="btn-success">
                  Konfirmasi Selesai (+0,25★ Rating &amp; Sewa Naik)
                </button>
              </div>
            `
          : `
              <div class="wa-action-card">
                <div class="wa-action-title">Permintaan Upgrade Kamar ${room.id}</div>
                <div class="wa-action-sub">Buka Toko untuk pasang barang/cat yang diminta (+0,25★ Rating &amp; sewa kamar naik)</div>
                <button data-wa-action="shop" data-wa-room="${latest.roomIndex}" data-wa-kind="${complaint.kind}" class="btn-primary">Buka Toko [B]</button>
              </div>
            `;
      }
    } else if (hasComplaintInThread) {
      actionHtml = `<div class="wa-resolved-pill">✓ Keluhan sebelumnya sudah ditangani!</div>`;
    }
    if (room?.tenant && (room.tenant.rentStatus === 'late' || room.tenant.rentStatus === 'due')) {
      const isLate = room.tenant.rentStatus === 'late';
      const lateLimit = ECONOMY_CONFIG.rentAndArrears.fleeAfterLateDays;
      const lateDays = Math.min(Math.max(1, room.tenant.missedPayments ?? 1), lateLimit);
      actionHtml += `
          <div class="wa-action-card">
            <div class="wa-action-title">${
              isLate ? `Sewa Menunggak ${lateDays}/${lateLimit} hari!` : 'Sewa Jatuh Tempo'
            }</div>
            <div class="wa-action-sub">${
              isLate
                ? typeof room.tenant.politePayDay === 'number'
                  ? `Sudah janji bayar Hari ${room.tenant.politePayDay}. Kalau tidak ditepati, ${escapeHtml(room.tenant.name)} langsung dipersilakan keluar (batas nunggak ${lateLimit} hari).`
                  : `Kalau nunggak sampai hari ke-${lateLimit}, ${escapeHtml(room.tenant.name)} dipersilakan keluar — deposit jadi pengaman. Tagih sekarang via WA.`
                : `Kirim penagihan lewat WA agar ${escapeHtml(room.tenant.name)} langsung transfer ke m-Banking.`
            }</div>
            <button data-wa-action="chase-rent" data-wa-room="${latest.roomIndex}" class="btn-wa-chase${
              isLate ? ' btn-wa-chase-late' : ''
            }">${(() => {
              const t = room.tenant!;
              const remaining = Math.max(0, (t.agreedRent ?? 0) - (t.partialRentPaid ?? 0));
              const amt = remaining > 0 ? ` ${formatRp(remaining)}` : '';
              return isLate ? `💬 Tagih Ulang Tunggakan${amt} via WA` : `💬 Tagih Sewa${amt} via WA`;
            })()}</button>
          </div>
        `;
    }

    const bubblesHtml = activeThread.items
      .map((m) =>
        m.isReminder || m.id.startsWith('wa_pkg_')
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

    return {
      scrollThreadToBottom: true,
      html: `
        <div class="phone-app-header wa-header">
          <button id="wa-back" class="phone-back-btn">←</button>
          <img class="wa-avatar-sm" src="${avatarSrc}" alt="${escapeHtml(latest.senderName)}" />
          <div>
            <div class="wa-chat-name">${escapeHtml(latest.senderName)}</div>
            <div class="wa-chat-sub">${latest.roomId > 0 ? `Kamar ${latest.roomId} · ` : ''}${escapeHtml(latest.senderRole)}</div>
          </div>
        </div>
        <div class="wa-thread" id="wa-thread-scroll">
          ${bubblesHtml}
          ${actionHtml}
        </div>
      `,
    };
  }
  return null;
}

function renderBlockGroupThreadView(
  st: GameState,
  thread: ReturnType<typeof groupWhatsAppThreads>[number],
  view: WhatsAppTabView
): WhatsAppTabResult {
  const block = thread.key.slice('group:'.length) as BlockLetter;
  const memberNames = st.rooms
    .filter((r) => (r.block ?? blockOfRoomId(r.id)) === block && r.tenant)
    .map((r) => r.tenant!.name);
  const memberSet = new Set(memberNames);
  // Former members: senders in this feed who no longer live in this block.
  const formerPills: string[] = [];
  const seenSenders = new Set<string>();
  for (const m of thread.items) {
    if (seenSenders.has(m.senderName)) continue;
    seenSenders.add(m.senderName);
    if (memberSet.has(m.senderName)) continue;
    const elsewhere = st.rooms.find((r) => r.tenant?.name === m.senderName);
    formerPills.push(
      elsewhere
        ? `🚪 ${escapeHtml(m.senderName)} telah keluar dari grup ini — pindah ke Blok ${blockOfRoomId(elsewhere.id)}.`
        : `🚪 ${escapeHtml(m.senderName)} telah keluar dari grup ini — sudah tidak ngekos di sini lagi.`
    );
  }
  const bubblesHtml = thread.items
    .map((m) => {
      const incoming = `
            <div style="align-self:flex-start;display:flex;flex-direction:column;gap:2px;max-width:85%;">
              <div style="font-size:10.5px;font-weight:800;color:#0f766e;">${escapeHtml(m.senderName)}${m.roomId > 0 ? ` · Kamar ${m.roomId}` : ''}</div>
              <div class="wa-bubble incoming"><div class="wa-bubble-text">${escapeHtml(m.text)}</div><div class="wa-bubble-time">Hari ${m.day} · ${escapeHtml(m.timeLabel)}</div></div>
            </div>`;
      const outgoing = m.replyText
        ? `
            <div class="wa-bubble outgoing"><div class="wa-bubble-text">${escapeHtml(m.replyText)}</div><div class="wa-bubble-time">Juragan ✓✓</div></div>`
        : '';
      return m.isReminder || m.id.startsWith('wa_pkg_') ? outgoing + incoming : incoming + outgoing;
    })
    .join('');
  const pillsHtml = formerPills.map((p) => `<div class="wa-resolved-pill" style="background:#fee2e2;color:#991b1b;">${p}</div>`).join('');
  void view;
  return {
    scrollThreadToBottom: true,
    html: `
        <div class="phone-app-header wa-header">
          <button id="wa-back" class="phone-back-btn">←</button>
          <div style="flex:1;min-width:0;">
            <div class="wa-chat-name">👥 Grup Blok ${block}</div>
            <div class="wa-chat-sub">${memberNames.length > 0 ? escapeHtml(memberNames.join(' · ')) : 'Belum ada penghuni'}</div>
          </div>
        </div>
        <div class="wa-thread" id="wa-thread-scroll">
          ${bubblesHtml}
          ${pillsHtml}
          <div class="wa-action-card">
            <div class="wa-action-sub">Grup ini menampilkan kabar penghuni <b>Blok ${block}</b>. Tagihan &amp; keluhan pribadi tetap lewat chat pribadi masing-masing — ketuk namanya di daftar chat.</div>
          </div>
        </div>
      `,
  };
}

function renderWhatsAppThreadList(st: GameState, threads: ReturnType<typeof groupWhatsAppThreads>): string {
  return     threads.length === 0
      ? `<div class="phone-empty">Belum ada pesan WhatsApp dari anak kos.</div>`
      : threads
          .map(({ key, items, latest }) => {
            const room = st.rooms[latest.roomIndex];
            const isOpen = Boolean(
              room?.tenant?.complaint &&
                !room.tenant.complaint.resolved &&
                items.some((m) => m.complaintId === room.tenant?.complaint?.id)
            );
            const isGroup = key.startsWith('group:');
            const title = isGroup
              ? `👥 Grup Blok ${key.slice('group:'.length)}`
              : latest.roomId > 0
                ? `${latest.senderName} (Kmr ${latest.roomId})`
                : latest.senderName;
            const avatarSrc = makeUniqueNpcAvatar(
              isGroup ? 'Grup Blok' : latest.senderName,
              latest.senderRole,
              room?.tenant?.shirtColor,
              room?.tenant?.skinColor
            );
            return `
                <button class="wa-list-item" data-mid="${key.replace(/"/g, '&quot;')}">
                  <img class="wa-avatar" src="${avatarSrc}" alt="${latest.senderName}" />
                  <div class="wa-list-body">
                    <div class="wa-list-top">
                      <span class="wa-list-name">${title}</span>
                      <span class="wa-list-time">H-${latest.day}</span>
                    </div>
                    <div class="wa-list-preview">${isGroup ? `${latest.senderName}: ` : ''}${latest.text || latest.replyText || ''}</div>
                  </div>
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
            rewardText: `${formatRp(st.buDewiOrder.cost + st.buDewiOrder.tip)}`,
          }
        : null;
  const pkgRoom = pendingPkg ? st.rooms[pendingPkg.roomIndex] : null;
  const pkgBannerHtml = pendingPkg
    ? `
        <div class="wa-action-card" style="margin:8px 10px 4px;background:#ecfdf5;border:1px solid #86efac;">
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

