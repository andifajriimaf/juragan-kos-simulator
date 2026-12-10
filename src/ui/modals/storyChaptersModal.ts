// Modal "Level & Misi Kos": daftar 100 level cerita, sub-misi tiap level, tab
// Aktif/Selesai/Semua, dan klaim bonus level. Dipindah dari `main.ts` supaya modal
// punya modul sendiri; alur klaim & hadiahnya tidak diubah.

import type { GameState } from '../../types.ts';
import { formatRp as formatRupiah } from '../../data/data.ts';
import { ensureStoryProgress, getActiveChapter, MAX_STORY_LEVEL, STORY_CHAPTERS } from '../../story/story.ts';
import { sfx } from '../../audio/index.ts';

export type StoryFilterTab = 'active' | 'done' | 'all';

/** Bagian `JuraganKosGame` yang dipakai modal level & misi. */
export interface StoryChaptersModalHost {
  currentState(): GameState;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  clampRating(delta: number): void;
  logBankTx(title: string, amount: number, category: 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya'): void;
  syncAndSave(): void;
  getStoryFilterTab(): StoryFilterTab;
  setStoryFilterTab(tab: StoryFilterTab): void;
  isStoryLevelExpanded(id: number): boolean;
  toggleStoryLevelExpanded(id: number): void;
  /** Animasi selebrasi + efek uang di atas kepala pemain saat bonus level diklaim. */
  celebrateChapterReward(): void;
  /** Lanjut setelah klaim: ending epilog, dialog selebrasi bab, atau buka ulang modal. */
  afterChapterClaim(chapterId: number): void;
}

/** Buka modal level & misi, atau ganti tab kalau `filter` diisi. */
export function openStoryChaptersModal(host: StoryChaptersModalHost, filter?: StoryFilterTab): void {
  if (filter) host.setStoryFilterTab(filter);
  const tab = host.getStoryFilterTab();
  const st = host.currentState();
  const sp = ensureStoryProgress(st);
  const active = getActiveChapter(st);
  const activeId = active?.id ?? MAX_STORY_LEVEL;
  if (!host.isStoryLevelExpanded(activeId)) host.toggleStoryLevelExpanded(activeId);

  const doneCountTotal = sp.claimedChapters.length;
  const maxVisibleId = Math.min(MAX_STORY_LEVEL, Math.max(8, activeId + 6));
  const visibleChapters =
    tab === 'active'
      ? STORY_CHAPTERS.filter((ch) => ch.id >= activeId && ch.id <= maxVisibleId)
      : tab === 'done'
      ? STORY_CHAPTERS.filter((ch) => sp.claimedChapters.includes(ch.id)).reverse()
      : STORY_CHAPTERS.filter((ch) => ch.id <= maxVisibleId);

  const rows =
    visibleChapters.length === 0
      ? `<div class="dialog-bubble" style="text-align:center; color:#78716c;">Belum ada level yang selesai diklaim. Selesaikan Level ${activeId} dulu yuk!</div>`
      : visibleChapters
          .map((ch) => {
            const claimed = sp.claimedChapters.includes(ch.id);
            const done = !claimed && ch.isComplete(st);
            const isCurrent = active?.id === ch.id;
            const doneCount = claimed ? ch.missions.length : ch.missions.filter((m) => m.isDone(st)).length;
            const isOpen = host.isStoryLevelExpanded(ch.id) || done;

            let actionHtml = '';
            if (claimed) {
              actionHtml = `<button class="btn-secondary" disabled>Tuntas</button>`;
            } else if (done) {
              actionHtml = `<button class="btn-success" data-claim-chapter="${ch.id}">Klaim +${formatRupiah(ch.rewardMoney)}</button>`;
            } else {
              actionHtml = `<span class="pill-tag" style="${isCurrent ? 'background:#dbeafe;color:#1d4ed8;' : ''}">${doneCount}/${ch.missions.length} Misi</span>`;
            }

            const missionsHtml = ch.missions
              .map((m) => {
                const mDone = claimed || m.isDone(st);
                const prog = claimed ? 'Selesai' : m.progressText(st);
                return `
                    <div class="level-mission-item ${mDone ? 'done' : ''}">
                      <span class="mission-check">${mDone ? '✓' : '○'}</span>
                      <span class="mission-label">${m.label}</span>
                      <span class="mission-prog">${mDone ? '✓ ' + prog : prog}</span>
                    </div>
                  `;
              })
              .join('');

            const stateClass = done ? 'ready' : claimed ? 'claimed' : isCurrent ? 'active' : '';
            return `
                <div class="level-card ${stateClass} ${isOpen ? 'open' : ''}" data-level-card="${ch.id}">
                  <div class="level-head" data-toggle-level="${ch.id}">
                    <div class="level-head-left">
                      <div class="level-title-row">
                        <span>${ch.title}</span>
                        ${claimed ? '<span class="pill-tag ok">Selesai</span>' : done ? '<span class="pill-tag ok">Siap Klaim!</span>' : isCurrent ? '<span class="pill-tag" style="background:#dbeafe;color:#1d4ed8;">Aktif</span>' : '<span class="pill-tag">Terkunci</span>'}
                      </div>
                      <div class="level-desc">${ch.narrative}</div>
                      <div class="level-reward-line">Hadiah: +${formatRupiah(ch.rewardMoney)} &amp; +${ch.rewardRating.toFixed(2)} Rating</div>
                    </div>
                    <div class="level-head-right">
                      ${actionHtml}
                      <span class="level-chevron">▼</span>
                    </div>
                  </div>
                  <div class="level-missions">${missionsHtml}</div>
                </div>
              `;
          })
          .join('');

  host.openModal(
    `Level & Misi Kos (Lv.${activeId} / ${MAX_STORY_LEVEL})`,
    `
        <div class="dialog-bubble" style="background:linear-gradient(135deg,#fffbeb,#fef3c7); border-color:#f59e0b; margin-bottom:10px;">
          <strong>Progres ${st.kosName || 'Kos Berkah'} &mdash; Level ${activeId} / ${MAX_STORY_LEVEL}</strong>
          <div style="font-size:12px; color:#78350f; margin-top:3px;">
            Ketuk tiap level untuk buka/tutup daftar sub-misinya. Selesaikan semua centang (✓) untuk naik level &amp; klaim bonus!
          </div>
        </div>
        <div class="shop-tabs" style="margin-bottom:10px;">
          <button class="shop-tab ${tab === 'active' ? 'active' : ''}" data-story-tab="active">Aktif (Lv.${activeId}+)</button>
          <button class="shop-tab ${tab === 'done' ? 'active' : ''}" data-story-tab="done">Selesai (${doneCountTotal})</button>
          <button class="shop-tab ${tab === 'all' ? 'active' : ''}" data-story-tab="all">Semua</button>
        </div>
        ${rows}
        ${tab !== 'done' && maxVisibleId < MAX_STORY_LEVEL ? `<div style="text-align:center; font-size:12px; color:#78716c; padding:6px 0 2px;">Lanjut terus hingga <b>Level ${MAX_STORY_LEVEL}</b> — level berikutnya otomatis terbuka saat naik level!</div>` : ''}
      `
  );

  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-story-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      openStoryChaptersModal(host, btn.dataset.storyTab as StoryFilterTab);
    });
  });

  if (tab === 'all') {
    requestAnimationFrame(() => {
      const activeCard = host.elModalBody.querySelector<HTMLElement>(`[data-level-card="${activeId}"]`);
      activeCard?.scrollIntoView({ block: 'start', behavior: 'smooth' });
    });
  }

  host.elModalBody.querySelectorAll<HTMLElement>('[data-toggle-level]').forEach((head) => {
    head.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-claim-chapter]')) return;
      const id = Number(head.dataset.toggleLevel);
      const card = host.elModalBody.querySelector<HTMLElement>(`[data-level-card="${id}"]`);
      if (!card) return;
      sfx.playClick();
      if (card.classList.contains('open')) {
        card.classList.remove('open');
        host.toggleStoryLevelExpanded(id);
      } else {
        card.classList.add('open');
        host.toggleStoryLevelExpanded(id);
      }
    });
  });

  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-claim-chapter]').forEach((btn) => {
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      const id = Number(btn.dataset.claimChapter);
      const ch = STORY_CHAPTERS.find((c) => c.id === id);
      const live = host.currentState();
      const liveSp = ensureStoryProgress(live);
      if (!ch || liveSp.claimedChapters.includes(id) || !ch.isComplete(live)) return;
      liveSp.claimedChapters.push(id);
      live.money += ch.rewardMoney;
      live.totalEarned += ch.rewardMoney;
      host.clampRating(ch.rewardRating);
      host.logBankTx(`Hadiah ${ch.title}`, ch.rewardMoney, 'sewa');
      sfx.playCash();
      host.celebrateChapterReward();
      host.toast(
        `Naik ke Level ${Math.min(MAX_STORY_LEVEL, id + 1)}! Bonus +${formatRupiah(ch.rewardMoney)} & +${ch.rewardRating.toFixed(2)} Rating!`
      );
      host.syncAndSave();
      host.afterChapterClaim(id);
    });
  });
}
