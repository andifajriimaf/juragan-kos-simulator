import type { GameState, PlayerAppearance } from '../types';
import { formatRp as formatRupiah } from '../data/data';
import { getCurrentPlayerLevel } from '../story/story';
import {
  clearAllSaveProgress,
  createInitialState,
  loadState,
  SAVE_KEY,
} from '../game/save/saveState';
import { isValidSaveState } from '../game/save/saveCode';
import { deleteSlot, listSaveSlots, readSlot } from '../game/save/saveSlots';
import { getDefaultSaveStorage } from '../game/save/saveStorage';
import { archiveBeforeNewGame, firstFreeSlot } from '../game/save/newGameArchive.ts';
import { rotateBackup } from '../game/save/saveBackup';
import {
  DIFFICULTY_ORDER,
  DIFFICULTY_PRESETS,
  loadDifficultyPreference,
  saveDifficultyPreference,
  type DifficultyId,
} from '../game/core/difficulty';
import { escapeHtml } from './html';
import { sfx } from '../audio';

export interface TitleScreenHost {
  getState(): GameState;
  setState(next: GameState): void;
  hasExistingSave(): boolean;
  setHasExistingSave(value: boolean): void;
  getStartOverlay(): HTMLElement;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  lockLandscapeNow(): void;
  prepareWorld(): Promise<boolean>;
  enterGame(): void;
  save(): void;
  syncAndSave(): void;
  ensureRoomsAligned(): void;
  resetTransientWorldForNewGame(kosName: string, state: GameState): void;
  /** Kosongkan riwayat notifikasi HUD saat mulai run baru atau memuat slot. */
  resetNotifications(): void;
  setKosName(kosName: string): void;
  setPlayerAppearance(appearance: PlayerAppearance): Promise<void>;
  updateHUD(): void;
  openCharacterCreator(
    initialAppearance: PlayerAppearance,
    isEdit: boolean,
    onConfirm: (appearance: PlayerAppearance, kosName: string) => Promise<void>,
    initialKosName: string,
    onCancel: () => void
  ): void;
}

/** Menampilkan modal pilihan Autosave & 3 Slot Save Manual dari Layar Judul. */
export function openTitleSlotPickerModal(host: TitleScreenHost): void {
  const state = host.getState();
  const storage = getDefaultSaveStorage();
  const slots = listSaveSlots(storage);
  const autosaveCard = host.hasExistingSave()
    ? `<div class="setting-card">
        <div class="setting-card-head">Autosave Terakhir</div>
        <div class="setting-slot-row">
          <div class="setting-slot-info">
            <span class="setting-slot-title">${escapeHtml(state.kosName || 'Kos Berkah')}</span>
            <span class="setting-slot-meta">Hari ${state.day} · Lv.${getCurrentPlayerLevel(state)} · ★${state.rating.toFixed(1)} · ${formatRupiah(state.money)}</span>
          </div>
          <div class="setting-slot-actions">
            <button id="btn-title-play-autosave" class="btn-primary">Mainkan</button>
          </div>
        </div>
      </div>`
    : '';

  const slotsHtml = [1, 2, 3]
    .map((i) => {
      const slot = slots[i - 1];
      const label = slot ? `${slot.kosName} · Hari ${slot.day} · ★${slot.rating.toFixed(2)}` : 'Kosong';
      const title = slot?.note ? `Slot ${i} — ${slot.note}` : `Slot ${i}`;
      const actionsHtml = slot
        ? `<button id="btn-title-slot-play-${i}" class="btn-primary">Mainkan</button>
          <button id="btn-title-slot-del-${i}" class="btn-danger" aria-label="Hapus Slot ${i}">Hapus</button>`
        : `<span class="setting-slot-meta">Belum ada save</span>`;
      return `<div class="setting-slot-row">
        <div class="setting-slot-info">
          <span class="setting-slot-title">${escapeHtml(title)}</span>
          <span class="setting-slot-meta">${escapeHtml(label)}</span>
        </div>
        <div class="setting-slot-actions">
          ${actionsHtml}
        </div>
      </div>`;
    })
    .join('');

  host.openModal(
    'Muat Game',
    `${autosaveCard}
     <div class="setting-card">
       <div class="setting-card-head">Slot Save Manual (3 Slot)</div>
       <div class="setting-slot-list">${slotsHtml}</div>
     </div>`
  );

  document.getElementById('btn-title-play-autosave')?.addEventListener('click', async () => {
    host.lockLandscapeNow();
    sfx.playClick();
    host.closeModal();
    if (await host.prepareWorld()) host.enterGame();
  });

  for (const i of [1, 2, 3]) {
    document.getElementById(`btn-title-slot-play-${i}`)?.addEventListener('click', async () => {
      const raw = readSlot(storage, i);
      if (!raw) return;
      try {
        const parsed = JSON.parse(raw) as GameState;
        if (!isValidSaveState(parsed)) throw new Error('invalid');
        if (!await host.prepareWorld()) return;
        if (host.hasExistingSave()) {
          host.save();
          rotateBackup(storage);
        }
        storage.setItem(SAVE_KEY, JSON.stringify(parsed));
        const loaded = loadState();
        if (!loaded) throw new Error('invalid');
        host.resetNotifications();
        host.setState(loaded);
        host.setHasExistingSave(true);
        host.ensureRoomsAligned();
        host.setKosName(loaded.kosName || 'Kos Berkah');
        await host.setPlayerAppearance(loaded.player);
        host.syncAndSave();
        host.lockLandscapeNow();
        sfx.playCash();
        host.closeModal();
        host.enterGame();
        host.toast(`Melanjutkan dari Slot ${i}: "${loaded.kosName}" (Hari ${loaded.day}).`);
      } catch {
        sfx.playAlert();
        host.toast(`Slot ${i} rusak atau tidak valid.`, 'danger');
      }
    });

    document.getElementById(`btn-title-slot-del-${i}`)?.addEventListener('click', () => {
      sfx.playClick();
      const meta = slots[i - 1];
      const desc = meta
        ? `"${meta.kosName}" (Hari ${meta.day})${meta.note ? ` — ${meta.note}` : ''}`
        : `Slot ${i}`;
      host.openModal(
        `Hapus Slot ${i}?`,
        `<div class="setting-card">
          <div class="setting-card-head">Konfirmasi Hapus Permanen</div>
          <p class="setting-desc">Yakin ingin mengosongkan <strong>Slot ${i}: ${escapeHtml(desc)}</strong>? Data di slot ini tidak bisa dikembalikan.</p>
          <div class="btn-row" style="margin-top:12px;">
            <button type="button" id="btn-title-del-cancel" class="btn-secondary">Batal</button>
            <button type="button" id="btn-title-del-confirm" class="btn-danger">Hapus Permanen</button>
          </div>
        </div>`
      );
      document.getElementById('btn-title-del-cancel')?.addEventListener('click', () => {
        sfx.playClick();
        openTitleSlotPickerModal(host);
      });
      document.getElementById('btn-title-del-confirm')?.addEventListener('click', () => {
        sfx.playClick();
        deleteSlot(storage, i);
        host.toast(`Slot ${i} dikosongkan.`);
        openTitleSlotPickerModal(host);
      });
    });
  }
}

/** Menampilkan modal pilihan kesulitan & memulai run baru (dengan creator karakter). */
export function openNewGameDifficultyModal(host: TitleScreenHost): void {
  const storage = getDefaultSaveStorage();
  const hasSave = host.hasExistingSave();
  const slot = firstFreeSlot(storage);
  if (hasSave && slot <= 0) {
    host.toast(slot === 0 ? 'Semua slot penuh. Kosongkan satu slot dulu untuk menyimpan progres lama.' : 'Slot belum bisa dibaca. Coba lagi.', 'warn');
    if (slot === 0) openTitleSlotPickerModal(host);
    return;
  }
  let chosenDiff: DifficultyId = loadDifficultyPreference(localStorage);
  const cardsHtml = DIFFICULTY_ORDER.map((id) => {
    const p = DIFFICULTY_PRESETS[id];
    return `<button type="button" data-newgame-diff="${id}" aria-pressed="${id === chosenDiff}" class="btn-secondary newgame-diff-btn${id === chosenDiff ? ' active' : ''}">
      <span class="newgame-diff-title">${p.label}</span>
      <span class="newgame-diff-stats">Modal ${formatRupiah(p.startingMoney)} · ★ ${p.startingRating.toFixed(1)}</span>
      <span class="newgame-diff-desc">${p.desc}</span>
    </button>`;
  }).join('');

  host.openModal(
    'Pilih Tingkat Kesulitan',
    `<div class="newgame-picker">
      <div id="newgame-diff-list" class="newgame-diff-list">${cardsHtml}</div>
      <p class="setting-hint">${hasSave ? `Setelah karakter dikonfirmasi, progres lama disalin ke Slot ${slot}. Permainan baru punya autosave sendiri.` : 'Progres pertamamu akan disimpan otomatis.'}</p>
      <div class="newgame-diff-actions">
        <button id="btn-newgame-cancel" class="btn-secondary" type="button">Batal</button>
        <button id="btn-newgame-confirm" class="btn-primary" type="button">Pilih Karakter →</button>
      </div>
    </div>`
  );

  const diffBtns = Array.from(document.querySelectorAll<HTMLButtonElement>('[data-newgame-diff]'));
  for (const btn of diffBtns) {
    btn.addEventListener('click', () => {
      const picked = btn.dataset.newgameDiff as DifficultyId;
      if (!DIFFICULTY_PRESETS[picked]) return;
      sfx.playClick();
      chosenDiff = picked;
      for (const b of diffBtns) {
        const active = b.dataset.newgameDiff === chosenDiff;
        b.classList.toggle('active', active);
        b.setAttribute('aria-pressed', String(active));
      }
    });
  }

  document.getElementById('btn-newgame-cancel')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });

  document.getElementById('btn-newgame-confirm')?.addEventListener('click', () => {
    host.lockLandscapeNow();
    sfx.playClick();
    saveDifficultyPreference(chosenDiff, localStorage);
    host.closeModal();
    const freshState = createInitialState(chosenDiff);
    host.getStartOverlay().classList.add('hidden');
    host.openCharacterCreator(
      freshState.player,
      false,
      async (appearance, kosName) => {
        if (!await host.prepareWorld()) return;
        const archived = await archiveBeforeNewGame(storage, hasSave, slot);
        if (!archived) {
          host.getStartOverlay().classList.remove('hidden');
          host.toast('Progres lama belum bisa dicadangkan. Periksa slot dan ruang penyimpanan dulu.', 'warn');
          return;
        }
        clearAllSaveProgress(storage);
        freshState.player = appearance;
        freshState.kosName = kosName;
        host.setState(freshState);
        host.resetTransientWorldForNewGame(kosName, freshState);
        host.updateHUD();
        host.setHasExistingSave(true);
        host.save();
        await host.setPlayerAppearance(appearance);
        host.enterGame();
      },
      freshState.kosName,
      () => {
        host.getStartOverlay().classList.remove('hidden');
      }
    );
  });
}

/** Menyegarkan tampilan tombol & pill info save di Layar Judul saat kembali ke Menu Utama. */
export function syncReturnToTitleDom(state: GameState, startOverlay: HTMLElement): void {
  document.body.classList.add('on-title-screen');
  document.getElementById('title-difficulty')?.classList.add('hidden');
  document.getElementById('btn-reset-save')?.classList.remove('hidden');
  document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
  const playBtn = document.getElementById('btn-play');
  if (playBtn) {
    playBtn.classList.add('is-continue');
    const lbl = document.getElementById('title-play-lbl');
    if (lbl) lbl.textContent = '▶ Lanjutkan Main';
    const sub = document.getElementById('title-play-sub');
    if (sub) {
      sub.textContent = `${state.kosName || 'Kos Berkah'} · Hari ${state.day} · Lv.${getCurrentPlayerLevel(state)} · ${formatRupiah(state.money)}`;
    }
  }
  startOverlay.classList.remove('hidden');
}
