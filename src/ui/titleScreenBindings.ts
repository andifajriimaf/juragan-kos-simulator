// Binding tombol layar judul: mulai/nyambung, pilih kesulitan, Mode Tes, pengaturan,
// muat slot, & mulai baru. Dipindah dari `main.ts`; teks, urutan cek, & guard tidak diubah.

import type { GameState, PlayerAppearance } from '../types.ts';
import { sfx } from '../audio/index.ts';
import { createScenarioState } from '../game/core/newRunScenario.ts';
import { renderStartScenarioFields, readStartScenarioFields } from './startScenarioSelect.ts';
import { createInitialState } from '../game/save/saveState.ts';
import {
  DIFFICULTY_PRESETS,
  getDifficulty,
  loadDifficultyPreference,
  saveDifficultyPreference,
  setDifficulty,
  type DifficultyId,
} from '../game/core/difficulty.ts';
import { openNewGameDifficultyModal, openTitleSlotPickerModal, type TitleScreenHost } from './titleScreen.ts';

export interface TitleScreenBindingsHost {
  readonly state: GameState;
  setState(next: GameState): void;
  /** Tulis nama pemain & nama kos ke state yang sama (mutasi, seperti perilaku lama). */
  setPlayerAndKosName(appearance: PlayerAppearance, kosName: string): void;
  readonly hasExistingSave: boolean;
  setHasExistingSave(value: boolean): void;
  readonly elStartOverlay: HTMLElement;

  lockLandscapeNow(): void;
  enterGame(): void;
  save(): void;
  syncAndSave(): void;
  toast(msg: string, tone?: 'ok' | 'warn' | 'danger'): void;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  openSettingsModal(): void;
  updateHUD(): void;
  ensureRoomsAligned(): void;
  unlockAllForTesting(): void;

  worldSetKosName(kosName: string): void;
  worldSetPlayerAppearance(appearance: PlayerAppearance): Promise<void>;
  worldResetTransientActors(): void;
  worldSyncState(state: GameState): void;
  setSleepingWalk(value: boolean): void;
  setPakRtIntroLocked(value: boolean): void;
  /** Kosongkan riwayat notifikasi HUD saat mulai run baru atau memuat slot. */
  resetNotifications(): void;

  openCharacterCreator(
    appearance: PlayerAppearance,
    isEdit: boolean,
    onConfirm: (appearance: PlayerAppearance, kosName: string) => Promise<void>,
    kosName: string,
    onCancel: () => void
  ): void;
}

export function bindTitleScreenButtons(host: TitleScreenBindingsHost): void {
  const scenarioBox = document.getElementById('title-start-scenario');
  const scenarioFields = document.getElementById('title-start-scenario-fields');
  if (scenarioBox) scenarioBox.classList.toggle('hidden', host.hasExistingSave);
  if (scenarioFields && !host.hasExistingSave) scenarioFields.innerHTML = renderStartScenarioFields();
  document.getElementById('btn-play')!.addEventListener('click', () => {
    sfx.playClick();
    if (host.hasExistingSave) {
      host.enterGame();
    } else {
      const scenario = readStartScenarioFields();
      host.setState(createScenarioState(getDifficulty(host.state).id, scenario.choice, scenario.seed));
      host.worldSyncState(host.state);
      host.lockLandscapeNow();
      host.elStartOverlay.classList.add('hidden');
      host.openCharacterCreator(
        host.state.player,
        false,
        async (appearance, kosName) => {
          host.setPlayerAndKosName(appearance, kosName);
          host.worldSetKosName(kosName);
          host.setHasExistingSave(true);
          host.save();
          await host.worldSetPlayerAppearance(appearance);
          host.enterGame();
        },
        host.state.kosName,
        () => {
          host.elStartOverlay.classList.remove('hidden');
        }
      );
    }
  });

  // Pilih kesulitan di layar judul: hanya berlaku untuk game baru (belum ada save).
  const syncDifficultyChips = () => {
    const current = host.hasExistingSave
      ? getDifficulty(host.state).id
      : loadDifficultyPreference(localStorage);
    document.getElementById('title-difficulty')?.classList.toggle('hidden', host.hasExistingSave);
    document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((chip) => {
      chip.classList.toggle('active', chip.dataset.difficulty === current);
    });
  };
  document.querySelectorAll<HTMLButtonElement>('[data-difficulty]').forEach((chip) => {
    chip.addEventListener('click', () => {
      const id = chip.dataset.difficulty as DifficultyId;
      sfx.playClick();
      saveDifficultyPreference(id, localStorage);
      if (!host.hasExistingSave) {
        host.setState(createInitialState(id));
      } else {
        setDifficulty(host.state, id);
        host.save();
      }
      syncDifficultyChips();
      host.toast(
        `Kesulitan ${DIFFICULTY_PRESETS[id].label}: ${DIFFICULTY_PRESETS[id].desc}`,
        'ok'
      );
    });
  });
  syncDifficultyChips();

  document.getElementById('btn-sandbox-start')?.addEventListener('click', () => {
    host.lockLandscapeNow();
    sfx.playCash();
    if (!host.hasExistingSave) {
      host.worldSetPlayerAppearance(host.state.player);
    }
    host.unlockAllForTesting();
    host.setHasExistingSave(true);
    host.enterGame();
  });
  // Tombol Mode Tes hanya untuk build dev — di test/main disembunyikan.
  if (__GIT_BRANCH__ !== 'dev') {
    document.getElementById('btn-sandbox-start')?.classList.add('hidden');
  }

  document.getElementById('btn-title-settings')?.addEventListener('click', () => {
    sfx.playClick();
    host.openSettingsModal();
  });

  const titleHost: TitleScreenHost = {
    getState: () => host.state,
    setState: (next) => {
      host.setState(next);
    },
    hasExistingSave: () => host.hasExistingSave,
    setHasExistingSave: (value) => {
      host.setHasExistingSave(value);
    },
    getStartOverlay: () => host.elStartOverlay,
    openModal: (title, bodyHtml) => host.openModal(title, bodyHtml),
    closeModal: () => host.closeModal(),
    toast: (msg, tone) => host.toast(msg, tone),
    lockLandscapeNow: () => host.lockLandscapeNow(),
    enterGame: () => host.enterGame(),
    save: () => host.save(),
    syncAndSave: () => host.syncAndSave(),
    ensureRoomsAligned: () => host.ensureRoomsAligned(),
    resetTransientWorldForNewGame: (kosName, freshState) => {
      host.setPakRtIntroLocked(false);
      host.setSleepingWalk(false);
      document.body.classList.remove('cutscene-locked');
      host.resetNotifications();
      host.worldResetTransientActors();
      host.worldSetKosName(kosName);
      host.worldSyncState(freshState);
    },
    resetNotifications: () => host.resetNotifications(),
    setKosName: (kosName) => host.worldSetKosName(kosName),
    setPlayerAppearance: (appearance) => host.worldSetPlayerAppearance(appearance),
    updateHUD: () => host.updateHUD(),
    openCharacterCreator: (appearance, isEdit, onConfirm, kosName, onCancel) =>
      host.openCharacterCreator(appearance, isEdit, onConfirm, kosName, onCancel),
  };

  document.getElementById('btn-load-slot-title')?.addEventListener('click', () => {
    sfx.playClick();
    openTitleSlotPickerModal(titleHost);
  });

  document.getElementById('btn-reset-save')!.addEventListener('click', () => {
    sfx.playClick();
    openNewGameDifficultyModal(titleHost);
  });
}

