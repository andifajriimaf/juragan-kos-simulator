// Layar Rival & Prestasi di HP Juragan (tab "rival"): perbandingan dengan Kos
// Melati, tier reputasi, gosip kampung, review CariKos, cerita pribadi, koleksi
// ending, alumni, event musiman, target mingguan, dan prestasi.
// Dipindah dari `JuraganPhoneUI.renderRivalAndAchievements` supaya tiap aplikasi HP
// punya modul sendiri (SRP). Isi & perilakunya tidak diubah, hanya pindah file.

import type { GameState } from '../../types.ts';
import { formatRp } from '../../data/data.ts';
import { ECONOMY_CONFIG, getRatingTierInfo } from '../../data/economyConfig.ts';
import { ACHIEVEMENTS } from '../../story/achievements.ts';
import { CHARACTER_ARCS } from '../../story/arcs.ts';
import { ENDING_CATALOG } from '../../story/endings.ts';
import { getDailyVillageGossip } from '../../story/gossip.ts';
import { ensureStoryProgress, getCurrentPlayerLevel, getRivalStats } from '../../story/story.ts';
import { evaluateWeeklyChallengeLateGame, formatWeeklyChallengeTitle, getCurrentWeeklyChallenge } from '../../game/core/weeklyChallengeRules.ts';
import { escapeHtml } from '../html.ts';
import { renderIntroJournal } from './introJournal.ts';

export interface RivalTabView {
  rivalTab: 'rival' | 'cerita' | 'prestasi';
  rivalAchTab: 'active' | 'claimed' | 'all';
}

/** HTML layar Rival & Prestasi sesuai sub-tab aktif. */
export function renderRivalTab(st: GameState, view: RivalTabView): string {
  const rival = getRivalStats(st);
  const sp = ensureStoryProgress(st);
  const claimedSet = new Set(sp.claimedAchievements || []);

  const enriched = ACHIEVEMENTS.map((ach) => ({
    ach,
    claimed: claimedSet.has(ach.id),
    unlocked: ach.isUnlocked(st),
  }));
  // Sort: claimable first -> locked (active) -> claimed last
  const sorted = [...enriched].sort((a, b) => {
    const rank = (x: typeof a) => (x.unlocked && !x.claimed ? 0 : !x.claimed ? 1 : 2);
    return rank(a) - rank(b);
  });
  const activeCount = enriched.filter((x) => !x.claimed).length;
  const claimedCount = enriched.filter((x) => x.claimed).length;
  const filtered = sorted.filter((x) => {
    if (view.rivalAchTab === 'active') return !x.claimed;
    if (view.rivalAchTab === 'claimed') return x.claimed;
    return true;
  });

  const achRows = renderAchRows(filtered, st);
  const tier = getRatingTierInfo(st.rating);
  const arcBadges = renderArcBadges(st, sp);
  const buyMelatiBtn = renderBuyMelatiBtn(st, rival);
  const claimableAchCount = enriched.filter((x) => x.unlocked && !x.claimed).length;

  const ctx: RivalTabContentCtx = { st, view, rival, tier, sp, achRows, arcBadges, buyMelatiBtn, activeCount, claimedCount };
  const rivalTabContent = renderRivalTabContent(ctx);

  return `
      <div class="phone-app-header rival-header">
        <div class="phone-header-copy phone-header-summary">
          <div class="wa-chat-name">Rival &amp; Prestasi</div>
          <div class="shop-bal-pill">★ ${st.rating.toFixed(2)}</div>
        </div>
      </div>
      <div class="phone-sub-tabs rival-tabs">
        <button type="button" class="phone-sub-tab ${view.rivalTab === 'rival' ? 'active' : ''}" data-rival-tab="rival">Rival</button>
        <button type="button" class="phone-sub-tab ${view.rivalTab === 'cerita' ? 'active' : ''}" data-rival-tab="cerita">Cerita</button>
        <button type="button" class="phone-sub-tab ${view.rivalTab === 'prestasi' ? 'active' : ''}" data-rival-tab="prestasi">Prestasi${claimableAchCount > 0 ? ` <span class="sub-tab-dot">${claimableAchCount}</span>` : ''}</button>
      </div>
      <div class="phone-scroll-body phone-clean-body">
        ${rivalTabContent}
      </div>
    `;
}
interface RivalTabContentCtx {
  st: GameState;
  view: RivalTabView;
  rival: ReturnType<typeof getRivalStats>;
  tier: ReturnType<typeof getRatingTierInfo>;
  sp: ReturnType<typeof ensureStoryProgress>;
  achRows: string;
  arcBadges: string;
  buyMelatiBtn: string;
  activeCount: number;
  claimedCount: number;
}

function renderRivalTabContent(ctx: RivalTabContentCtx): string {
  const { st, view, rival, tier, sp, achRows, arcBadges, buyMelatiBtn, activeCount, claimedCount } = ctx;
  return     view.rivalTab === 'rival'
      ? `
          <div class="bill-card rival-vs-card" style="background:linear-gradient(135deg,#eef2ff,#f5f3ff);border-color:#c4b5fd;">
            <div class="cal-detail-top">
              <strong>${escapeHtml(st.kosName || 'Kos Berkah')} vs ${escapeHtml(rival.rivalKosName)}</strong>
              <span class="cal-pill ${rival.isWinning ? 'event' : 'due'}">${rival.bought ? 'Diakuisisi!' : rival.isWinning ? 'Unggul!' : 'Tertinggal'}</span>
            </div>
            <div class="rival-vs-grid">
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">Kos Kamu</div>
                <div class="rival-vs-val">★ ${st.rating.toFixed(2)}</div>
                <div class="rival-vs-sub">${rival.playerOccupied} penghuni · Skor ${rival.playerScore}</div>
              </div>
              <div class="rival-vs-col">
                <div class="rival-vs-lbl">${escapeHtml(rival.rivalName)}</div>
                <div class="rival-vs-val">★ ${rival.rivalRating.toFixed(2)}</div>
                <div class="rival-vs-sub">${rival.rivalOccupied} penghuni · ${formatRp(rival.rivalRent)}/10 hari</div>
              </div>
            </div>
            ${buyMelatiBtn}
          </div>
          <div class="bill-card" style="border-left:4px solid ${tier.badgeColor};">
            <div class="cal-detail-top">
              <strong style="color:${tier.badgeColor};">${tier.label}</strong>
              <span class="bill-badge" style="background:${tier.badgeColor};color:#fff;">Reputasi ${st.reputation ?? 60}/100</span>
            </div>
            <div class="cal-detail-desc">${tier.effectsSummary}</div>
          </div>
          <div class="bill-card" style="background:#fffbeb;border-color:#fde68a;">
            <div style="font-weight:800;font-size:12px;color:#92400e;margin-bottom:3px;">📰 Gosip Kampung RT 04</div>
            <div class="cal-detail-desc" style="color:#78350f;">${getDailyVillageGossip(st)}</div>
          </div>
          ${(() => {
            const reviews = st.cariKosReviews || [];
            const revRows =
              reviews.length === 0
                ? `<div class="phone-empty" style="padding:10px;">Belum ada ulasan CariKos. Layani penghuni dengan baik agar review bintang 5 bermunculan!</div>`
                : reviews
                    .slice(0, 6)
                    .map(
                      (rv) => `
                    <div class="cal-detail-card" style="background:#ffffff;border-color:#e7e5e4;margin-bottom:6px;padding:9px 11px;">
                      <div class="phone-detail-row" style="font-size:11.5px;font-weight:700;color:#1c1917;">
                        <span>${rv.author} · <span style="color:#0284c7;">${rv.tag}</span></span>
                        <span style="color:#d97706;">${'★'.repeat(rv.stars)}${'☆'.repeat(5 - rv.stars)}</span>
                      </div>
                      <div style="font-size:11.5px;color:#57534e;margin-top:3px;">"${rv.text}"</div>
                    </div>
                  `
                    )
                    .join('');
            return `<div class="phone-sub-heading">Review CariKos (${st.rating.toFixed(2)}★)</div>${revRows}`;
          })()}
        `
      : view.rivalTab === 'cerita'
      ? `
          ${renderIntroJournal(st)}
          <div class="bill-card cerita-card">
            <div class="cerita-card-title">Statistik Cabang</div>
            <div>Hari ${st.day} · ${st.tenantsServed} penghuni dilayani</div>
            <div>Pendapatan ${formatRp(st.totalEarned)} · Pengeluaran ${formatRp(st.totalSpent ?? 0)}</div>
            <div>Sejak hari ${st.runStats?.trackingSinceDay ?? st.day}: ${Math.floor((st.runStats?.activeSeconds ?? 0) / 60)} menit aktif · ${st.runStats?.transactions ?? 0} transaksi · Rating tertinggi ★${(st.runStats?.bestRating ?? st.rating).toFixed(2)}</div>
          </div>
          <div class="bill-card cerita-card">
            <div class="cerita-card-title">📖 Cerita Pribadi Anak Kos (${sp.completedCharacterArcs?.length ?? 0}/${Object.keys(CHARACTER_ARCS).length})</div>
            ${arcBadges}
          </div>
          <div class="bill-card cerita-card">
            <div class="cerita-card-title">🏁 Koleksi Ending (${sp.seenEndings?.length ?? 0}/${ENDING_CATALOG.length})</div>
            ${ENDING_CATALOG.map((e) => {
              const seen = (sp.seenEndings ?? []).includes(e.id);
              return `<div class="cerita-ending-row" style="color:${seen ? '#166534' : '#78716c'};">
                <span>${seen ? '✅' : '🔒'}</span>
                <div><b>${seen ? e.title : 'Ending belum tercapai'}</b><div class="cerita-ending-hint">${seen ? ((sp.endingHistory ?? []).find((h) => h.id === e.id) ? escapeHtml((sp.endingHistory ?? []).filter((h) => h.id === e.id).map((h) => `Hari ${h.day} · Reputasi ${h.reputation} · ${h.arcsDone} arc tuntas`).join(' / ')) : 'Sudah tercapai') : escapeHtml(e.hint)}</div></div>
              </div>`;
            }).join('')}
          </div>
          <div class="bill-card cerita-card">
            <div class="cerita-card-title">🎓 Alumni Kos (${sp.alumni?.length ?? 0})</div>
            ${
              (sp.alumni?.length ?? 0) === 0
                ? `<div class="cerita-alumni-empty">Belum ada alumni. Penghuni yang pindah baik-baik akan tercatat di sini &amp; merekomendasikan kos.</div>`
                : (sp.alumni ?? [])
                    .slice(-6)
                    .reverse()
                    .map(
                      (a) => `<div class="cerita-alumni-row">
                        <b>${escapeHtml(a.name)}</b><span>K.${a.roomId} · Hari ${a.day}${a.reason === 'pindah_baik' ? ' · Pindah baik-baik' : ''}</span>
                      </div>`
                    )
                    .join('')
            }
          </div>
          ${(st.prestigeHistory ?? []).length ? `<div class="bill-card cerita-card"><div class="cerita-card-title">Riwayat Cabang Prestige</div>
            ${(st.prestigeHistory ?? []).slice().reverse().map(h => `<div class="cerita-alumni-row"><b>Cabang #${h.branch}</b><span>Hari ${h.day} · ★${h.rating.toFixed(2)} · ${h.tenants} penghuni · ${formatRp(h.revenue)}</span></div>`).join('')}
          </div>` : ''}
          ${(sp.departures ?? []).length ? `<div class="bill-card cerita-card"><div class="cerita-card-title">Riwayat Perpisahan (${sp.departures?.length})</div>
            ${(sp.departures ?? []).slice(-6).reverse().map(a => `<div class="cerita-alumni-row"><b>${escapeHtml(a.name)}</b><span>Hari ${a.day} · ${escapeHtml(a.reason.replaceAll('_', ' '))}</span></div>`).join('')}
          </div>` : ''}
        `
      : `
          ${(() => {
            const ev = st.activeSeasonEvent;
            const wc = getCurrentWeeklyChallenge(st);
            const evHtml = ev
              ? `<div class="cal-detail-card" style="background:#eff6ff;border-color:#93c5fd;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#1e3a8a;">Event Musiman: ${ev.label}</div>
                  <div class="cal-detail-desc" style="color:#1e40af;">${ev.desc}</div>
                  ${
                    ev.kind === 'lebaran' && !ev.thrPaid
                      ? `<button id="phone-pay-thr" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Bagi THR Lebaran (Rp 150.000 · +0,20★)</button>`
                      : ''
                  }
                </div>`
              : '';
            const wcHtml = wc
              ? `<div class="cal-detail-card" style="background:#f0fdf4;border-color:#86efac;margin-bottom:8px;">
                  <div class="cal-detail-title" style="color:#166534;">Target Mingguan #${wc.week} (${wc.progress}/${wc.target})</div>
                  <div class="cal-detail-desc" style="color:#15803d;">${escapeHtml(formatWeeklyChallengeTitle(wc))} · Hadiah: <b>${escapeHtml(wc.rewardLabel)}</b></div>
                  <div style="font-size:10.5px;color:#166534;margin-top:4px;">${escapeHtml(evaluateWeeklyChallengeLateGame(st, wc).summary)}</div>
                  ${
                    wc.claimed
                      ? `<div style="font-size:11px;font-weight:700;color:#15803d;margin-top:4px;">Sudah diklaim!</div>`
                      : wc.progress >= wc.target
                        ? `<button id="phone-claim-weekly" class="phone-shop-btn buy" style="margin-top:6px;width:100%;">Klaim Hadiah Mingguan</button>`
                        : ''
                  }
                </div>`
              : '';
            return `${evHtml}${wcHtml}`;
          })()}
          <div class="shop-tabs" style="margin:2px 0 8px;">
            <button type="button" class="shop-tab ${view.rivalAchTab === 'active' ? 'active' : ''}" data-ach-tab="active">Aktif (${activeCount})</button>
            <button type="button" class="shop-tab ${view.rivalAchTab === 'claimed' ? 'active' : ''}" data-ach-tab="claimed">Selesai (${claimedCount})</button>
            <button type="button" class="shop-tab ${view.rivalAchTab === 'all' ? 'active' : ''}" data-ach-tab="all">Semua</button>
          </div>
          ${achRows}
        `;;
}

function renderAchRows(filtered: { ach: (typeof ACHIEVEMENTS)[number]; claimed: boolean; unlocked: boolean }[], st: GameState): string {
  return     filtered.length > 0
      ? filtered
          .map(({ ach, claimed, unlocked }) => {
            const hidden = ach.secret && !claimed && !unlocked;
            const progress = !hidden ? ach.progress?.(st) : undefined;
            const reward = ach.trophy ? `🏆 ${escapeHtml(ach.trophy)}` : `+${formatRp(ach.rewardMoney)} &amp; +${ach.rewardRating.toFixed(2)}★`;
            const actionHtml = claimed
              ? `<span class="bill-badge ok">Diklaim</span>`
              : unlocked
                ? `<button type="button" class="cal-remind-btn" style="background:#f59e0b;" data-claim-ach="${ach.id}">Klaim ${ach.trophy ? '🏆' : '+' + formatRp(ach.rewardMoney)}</button>`
                : `<span class="bill-badge" style="background:#e2e8f0;color:#475569;">Terkunci</span>`;
            return `
        <div class="bill-card" style="${unlocked && !claimed ? 'border-color:#f59e0b;background:#fffbeb;' : ''}">
          <div class="cal-detail-top">
            <strong>${hidden ? 'Prestasi Rahasia' : escapeHtml(ach.title)}</strong>
            ${actionHtml}
          </div>
          <div class="cal-detail-desc">${hidden ? 'Terungkap saat syarat tercapai.' : escapeHtml(ach.desc) + ' · Hadiah ' + reward}${progress ? ` · ${Math.min(progress.current, progress.target)}/${progress.target}` : ''}</div>
        </div>
      `;
          })
          .join('')
      : `<div class="bill-card" style="text-align:center;color:#64748b;">Semua pencapaian di kategori ini sudah tuntas!</div>`;;
}

function renderArcBadges(st: GameState, sp: ReturnType<typeof ensureStoryProgress>): string {
  const arcIds = Object.values(CHARACTER_ARCS).map((def) => def.id);
  return arcIds
    .map((id) => {
      const def = CHARACTER_ARCS[id];
      const done = sp.completedCharacterArcs?.includes(id);
      const failed = sp.failedCharacterArcs?.includes(id);
      const activeRoom = st.rooms.find((r) => r.tenant?.storyArcId === id);
      const step = activeRoom?.tenant?.storyArcStep ?? 0;
      const status = done
        ? 'Selesai ✓'
        : failed
        ? 'Gagal ✕'
        : activeRoom
        ? `Kamar ${activeRoom.id} · ${step}/3`
        : 'Belum datang';
      return `<div class="cerita-arc-row"><span class="cerita-arc-name"><b>${def.name}</b> <small>(${def.roleLabel})</small></span><span class="cerita-arc-status" style="color:${done ? '#15803d' : failed ? '#dc2626' : '#475569'};">${status}</span></div>`;
    })
    .join('');;
}

function renderBuyMelatiBtn(st: GameState, rival: ReturnType<typeof getRivalStats>): string {
  if (rival.bought) {
    return `<div style="margin-top:6px;font-size:11.5px;font-weight:700;color:#15803d;">✓ Lahan Kos Melati resmi milikmu!</div>`;
  }
  if (!rival.kosMelatiActive || getCurrentPlayerLevel(st) < 7) {
    return '';
  }
  const price = st.testMode ? 0 : ECONOMY_CONFIG.kosMelati.buyoutPrice;
  const canAfford = st.money >= price;
  const label = st.testMode
    ? 'Beli Lahan Kos Melati (GRATIS · Mode Tes)'
    : canAfford
    ? `Beli Lahan Kos Melati (${formatRp(price)})`
    : `Beli Lahan Kos Melati (${formatRp(price)} · Saldo kurang)`;
  return `<button type="button" id="phone-buy-melati" class="phone-shop-btn ${canAfford ? 'buy' : 'locked'}"${canAfford ? '' : ' disabled'} style="margin-top:8px;width:100%;">${label}</button>`;
}

