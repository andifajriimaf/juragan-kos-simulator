// Modal "Pengaturan": tab Suara, Kos & Kamera, Save & Panduan (slot save,
// ekspor/impor .json, edit karakter, cabang baru, reset), plus kecepatan &
// skala teks, animasi UI, dan laporan log error. Dipindah dari `main.ts` supaya
// modal punya modul sendiri; teks & perilaku tiap tombolnya tidak diubah.

import type { GameState } from '../../types.ts';
import { renderSettingsModalHtml, type SettingsTab } from '../settings/settingsContent.ts';
import { applyTextScaleToBody, getTextScaleId, setTextScale, TEXT_SCALE_ORDER, TEXT_SCALES } from '../settings/textScale.ts';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  resolveReducedMotion,
  setMotionPreference,
  type MotionPreference,
} from '../settings/motionPref.ts';
import { getTextSpeedId, setTextSpeed, TEXT_SPEED_ORDER, TEXT_SPEEDS } from '../settings/textSpeed.ts';
import { getDifficulty } from '../../game/core/difficulty.ts';
import { createInitialState, loadState, SAVE_KEY } from '../../game/save/saveState.ts';
import { isValidSaveState } from '../../game/save/saveCode.ts';
import { rotateBackup } from '../../game/save/saveBackup.ts';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from '../../game/save/saveSlots.ts';
import { formatErrorReport, loadErrorLog } from '../../game/core/errorLog.ts';
import { clearAllSaveProgress } from '../../game/save/saveState.ts';
import type { CameraMode } from '../../controls/PlayerControls.ts';
import { sfx } from '../../audio/index.ts';

/** Bagian `JuraganKosGame` yang dipakai modal pengaturan. */
export interface SettingsModalHost {
  currentState(): GameState;
  elModalBody: HTMLElement;
  openModal(title: string, html: string): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  /** Buka ulang modal pengaturan, mis. setelah ganti tab atau ganti satu setelan. */
  openSettingsModal(tab?: SettingsTab): void;
  getSettingsTab(): SettingsTab;
  setSettingsTab(tab: SettingsTab): void;
  /** Simpan cepat (debounce) ke autosave. */
  save(): void;
  syncAndSave(): void;
  cameraMode(): CameraMode;
  toggleCameraMode(): void;
  graphicsLite(): boolean;
  applyGraphicsPreset(lite: boolean, showToast?: boolean): void;
  /** Pasang save yang sudah dimuat / diimpor sebagai state aktif. */
  replaceState(next: GameState): void;
  /** Sinkronkan nama kos & tampilan pemain dari state ke dunia 3D. */
  applyPlayerAndKosNameToWorld(): void;
  ensureRoomsAligned(): void;
  /** Simpan nama kos baru: state, papan nama 3D, & judul di layar utama. */
  renameKos(name: string): void;
  /** Buka pembuat karakter untuk mengedit pemain (modal sudah ditutup). */
  editPlayerCharacter(): void;
  enterPhotoMode(): void;
  startHudOnboardingTour(force?: boolean): void;
  unlockAllForTesting(variant?: 'money-only' | 'unlock-all'): void;
  /** Tutup menu pause yang berada di belakang modal ini (dipakai setelah Mode Tes diterapkan). */
  closePauseMenu(): void;
  openHelpModal(): void;
  openExportSaveModal(): void;
  openImportSaveModal(): void;
  appVersion(): string;
}

/** Modal pengaturan: suara, kos & kamera, save & panduan. */
export function openSettingsModal(host: SettingsModalHost, tab?: SettingsTab): void {
  if (tab) host.setSettingsTab(tab);
  const activeTab = host.getSettingsTab();
  const st = host.currentState();
  const s = sfx.settings;

  host.openModal(
    'Pengaturan',
    renderSettingsModalHtml({
      activeTab,
      audio: { master: s.master, sfx: s.sfx, bgm: s.bgm, muted: s.muted },
      kosName: st.kosName || 'Kos Berkah',
      cameraMode: host.cameraMode(),
      graphicsLite: host.graphicsLite(),
      weather: st.weather,
      branchCount: st.branchCount ?? 1,
      rating: st.rating,
      hasLandUpgrade: Boolean(st.upgrades.lahan_baru),
      saveSlots: listSaveSlots(localStorage),
      textSpeed: getTextSpeedId(localStorage),
      textScale: getTextScaleId(localStorage),
      motion: getMotionPreference(localStorage),
      difficulty: getDifficulty(st).id,
      errorLogCount: loadErrorLog(localStorage).length,
    })
  );

  bindSettingsTextPrefs(host);
  bindSettingsSaveSlots(host);
  bindSettingsTabButtons(host);
  bindSettingsAudio(host);
  bindSettingsKos(host);
  bindSettingsSaveTransfer(host);
  bindSettingsMiscActions(host);
}

function bindSettingsTextPrefs(host: SettingsModalHost): void {
  for (const id of TEXT_SPEED_ORDER) {
    document.getElementById(`btn-text-speed-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setTextSpeed(id, localStorage);
      host.toast(`Kecepatan teks dialog: ${TEXT_SPEEDS[id].label}.`);
      host.openSettingsModal('kos');
    });
  }

  for (const id of TEXT_SCALE_ORDER) {
    document.getElementById(`btn-text-scale-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setTextScale(id, localStorage);
      applyTextScaleToBody(id, document.body.classList);
      host.toast(`Ukuran teks UI: ${TEXT_SCALES[id].label}.`);
      host.openSettingsModal('kos');
    });
  }

  for (const pref of ['auto', 'reduce'] as MotionPreference[]) {
    document.getElementById(`btn-motion-${pref}`)?.addEventListener('click', () => {
      sfx.playClick();
      setMotionPreference(pref, localStorage);
      const reduced = resolveReducedMotion(
        pref,
        window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false
      );
      applyReducedMotionToBody(reduced, document.body.classList);
      host.toast(
        pref === 'reduce'
          ? 'Animasi UI dikurangi (transisi & animasi menu dimatikan).'
          : reduced
            ? 'Animasi UI ikut setelan HP — HP kamu meminta animasi dikurangi.'
            : 'Animasi UI kembali normal.'
      );
      host.openSettingsModal('kos');
    });
  }
}

function bindSettingsSaveSlots(host: SettingsModalHost): void {
  for (const i of [1, 2, 3]) {
    document.getElementById(`btn-slot-save-${i}`)?.addEventListener('click', () => {
      sfx.playClick();
      const existing = listSaveSlots(localStorage)[i - 1];
      // Slot yang sudah ada namanya: simpan ulang tidak perlu ditanya lagi, nama lama dipakai terus.
      // Prompt hanya muncul untuk slot baru / yang belum punya catatan.
      let noteInput: string | null = existing?.note ?? '';
      if (!existing?.note) {
        // Sebagian webview memblokir window.prompt: jangan sampai tombol Simpan jadi diam saja.
        try {
          noteInput =
            typeof window.prompt === 'function'
              ? window.prompt(
                  `Beri nama / catatan untuk Slot ${i} (opsional, mis. "Sebelum beli Blok B"):`,
                  ''
                )
              : '';
        } catch {
          noteInput = '';
        }
        if (noteInput === null) return;
      }
      const cleanNote = noteInput.trim().slice(0, 40);
      sfx.playCash();
      host.save();
      if (saveToSlot(localStorage, i, Date.now(), cleanNote)) {
        host.toast(
          cleanNote
            ? `Progres disimpan ke Slot ${i} ("${cleanNote}", Hari ${host.currentState().day}).`
            : `Progres disimpan ke Slot ${i} (Hari ${host.currentState().day}).`
        );
      } else {
        sfx.playAlert();
        host.toast('Belum ada save aktif untuk disalin ke slot.', 'warn');
      }
      host.openSettingsModal('save');
    });
    document.getElementById(`btn-slot-load-${i}`)?.addEventListener('click', () => {
      const raw = readSlot(localStorage, i);
      if (!raw) {
        sfx.playAlert();
        host.toast(`Slot ${i} kosong.`, 'warn');
        return;
      }
      try {
        const parsed = JSON.parse(raw) as GameState;
        if (!isValidSaveState(parsed)) throw new Error('invalid');
        // Simpan progres sekarang ke ring backup dulu supaya salah muat masih bisa dipulihkan.
        host.save();
        rotateBackup(localStorage);
        localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
        const loaded = loadState();
        if (!loaded) throw new Error('invalid');
        host.replaceState(loaded);
        host.applyPlayerAndKosNameToWorld();
        host.syncAndSave();
        sfx.playCash();
        host.closeModal();
        const live = host.currentState();
        host.toast(`Slot ${i} dimuat: "${live.kosName}" (Hari ${live.day}).`);
      } catch {
        sfx.playAlert();
        host.toast(`Slot ${i} rusak atau tidak valid.`, 'danger');
      }
    });
    document.getElementById(`btn-slot-delete-${i}`)?.addEventListener('click', () => {
      sfx.playClick();
      const meta = listSaveSlots(localStorage)[i - 1];
      const desc = meta ? `"${meta.kosName}" (Hari ${meta.day})` : `Slot ${i}`;
      if (!window.confirm(`Yakin hapus permanen Slot ${i}: ${desc}?`)) return;
      deleteSlot(localStorage, i);
      host.toast(`Slot ${i} berhasil dikosongkan.`);
      host.openSettingsModal('save');
    });
  }
}

function bindSettingsTabButtons(host: SettingsModalHost): void {
  host.elModalBody.querySelectorAll<HTMLButtonElement>('[data-set-tab]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      host.openSettingsModal(btn.dataset.setTab as SettingsTab);
    });
  });
}

function bindSettingsAudio(host: SettingsModalHost): void {
  const rngMaster = document.getElementById('rng-master') as HTMLInputElement | null;
  const rngSfx = document.getElementById('rng-sfx') as HTMLInputElement | null;
  const rngBgm = document.getElementById('rng-bgm') as HTMLInputElement | null;

  rngMaster?.addEventListener('input', () => {
    const v = Number(rngMaster.value) / 100;
    document.getElementById('lbl-vol-master')!.textContent = `${rngMaster.value}%`;
    sfx.updateSettings({ master: v });
  });
  rngSfx?.addEventListener('input', () => {
    const v = Number(rngSfx.value) / 100;
    document.getElementById('lbl-vol-sfx')!.textContent = `${rngSfx.value}%`;
    sfx.updateSettings({ sfx: v });
  });
  rngBgm?.addEventListener('input', () => {
    const v = Number(rngBgm.value) / 100;
    document.getElementById('lbl-vol-bgm')!.textContent = `${rngBgm.value}%`;
    sfx.updateSettings({ bgm: v });
  });

  document.getElementById('btn-toggle-mute')?.addEventListener('click', () => {
    sfx.updateSettings({ muted: !sfx.settings.muted });
    if (!sfx.settings.muted) sfx.playClick();
    host.openSettingsModal('audio');
  });
  document.getElementById('btn-test-sfx')?.addEventListener('click', () => {
    sfx.playCash();
  });
}

function bindSettingsKos(host: SettingsModalHost): void {
  document.getElementById('btn-save-kos-name')?.addEventListener('click', () => {
    const inp = document.getElementById('inp-kos-name') as HTMLInputElement;
    const val = (inp.value || '').trim().slice(0, 18) || 'Kos Berkah';
    host.renameKos(val);
    sfx.playCash();
    host.toast(`Nama kos diubah menjadi "${val}"! Cek papan nama di gerbang & fasad!`);
  });
  document.getElementById('btn-edit-char')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.editPlayerCharacter();
  });
  document.getElementById('btn-set-cam')?.addEventListener('click', () => {
    sfx.playClick();
    host.toggleCameraMode();
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-toggle-weather')?.addEventListener('click', () => {
    sfx.playClick();
    const live = host.currentState();
    live.weather = live.weather === 'rain' ? 'snow' : live.weather === 'snow' ? 'sunny' : 'rain';
    host.syncAndSave();
    host.toast(
      live.weather === 'rain'
        ? 'Cuaca berubah jadi Hujan Deras! Warga & penghuni langsung buka payung!'
        : live.weather === 'snow'
        ? 'Musim Salju tiba! Salju turun menyelimuti halaman & pohon pinus bersalju muncul!'
        : 'Cuaca kembali Cerah!'
    );
    host.openSettingsModal('kos');
  });
}

function bindSettingsSaveTransfer(host: SettingsModalHost): void {
  document.getElementById('btn-download-save-json')?.addEventListener('click', () => {
    sfx.playClick();
    const live = host.currentState();
    const json = JSON.stringify(live, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `juragan-kos-hari-${live.day}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    host.toast('File backup .json berhasil diunduh!');
  });
  document.getElementById('btn-upload-save-json')?.addEventListener('click', () => {
    sfx.playClick();
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.json,application/json';
    input.onchange = async () => {
      const file = input.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const parsed = JSON.parse(text) as GameState;
        if (
          !parsed ||
          typeof parsed !== 'object' ||
          typeof parsed.money !== 'number' ||
          !Number.isFinite(parsed.money) ||
          !Array.isArray(parsed.rooms) ||
          parsed.rooms.length === 0 ||
          parsed.rooms.length > 24
        ) {
          throw new Error('Format file save tidak valid');
        }
        // Reject duplicate room IDs and sanitize/clamp imported fields against XSS & extreme values
        const seenRoomIds = new Set<number>();
        for (const r of parsed.rooms) {
          if (!r || typeof r.id !== 'number' || !Number.isInteger(r.id) || seenRoomIds.has(r.id)) {
            throw new Error('ID kamar tidak valid atau duplikat');
          }
          seenRoomIds.add(r.id);
        }
        parsed.money = Math.max(-50_000_000, Math.min(999_000_000, Math.round(parsed.money)));
        parsed.day =
          typeof parsed.day === 'number' && Number.isFinite(parsed.day)
            ? Math.max(1, Math.min(9999, Math.floor(parsed.day)))
            : 1;
        parsed.rating =
          typeof parsed.rating === 'number' && Number.isFinite(parsed.rating)
            ? Math.max(1.0, Math.min(5.0, parsed.rating))
            : 2.5;
        parsed.kosName = String(parsed.kosName || 'Kos Berkah')
          .replace(/[<>"'&]/g, '')
          .trim()
          .slice(0, 18) || 'Kos Berkah';
        if (parsed.player && typeof parsed.player.name === 'string') {
          parsed.player.name = parsed.player.name.replace(/[<>"'&]/g, '').trim().slice(0, 20) || 'Juragan';
        }
        parsed.testMode = false;
        // Simpan save yang sekarang ke ring backup dulu, supaya salah impor masih bisa dipulihkan.
        rotateBackup(localStorage);
        localStorage.setItem(SAVE_KEY, JSON.stringify(parsed));
        const loaded = loadState();
        if (!loaded) throw new Error('Gagal memuat data save');
        host.replaceState(loaded);
        host.ensureRoomsAligned();
        host.syncAndSave();
        host.closeModal();
        host.toast(`Backup Hari ${host.currentState().day} berhasil dimuat!`);
      } catch {
        sfx.playAlert();
        host.toast('File save .json tidak valid atau rusak!', 'danger');
      }
    };
    input.click();
  });
}

function bindSettingsMiscActions(host: SettingsModalHost): void {
  document.getElementById('btn-photo-mode')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.enterPhotoMode();
  });
  document.getElementById('btn-toggle-gfx')?.addEventListener('click', () => {
    sfx.playClick();
    host.applyGraphicsPreset(!host.graphicsLite(), true);
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-prestige-branch')?.addEventListener('click', () => {
    const before = host.currentState();
    if (!before.upgrades.lahan_baru || before.rating < 4.8) {
      sfx.playAlert();
      host.toast('Syarat Buka Cabang Baru: punya Blok B & Rating minimal 4.8!', 'warn');
      return;
    }
    sfx.playCash();
    const nextBranch = (before.branchCount ?? 1) + 1;
    const next = createInitialState(getDifficulty(before).id);
    next.player = { ...before.player };
    next.kosName = before.kosName;
    next.branchCount = nextBranch;
    next.money = 1_500_000;
    host.replaceState(next);
    host.syncAndSave();
    host.closeModal();
    host.toast(`Selamat! Cabang #${nextBranch} dibuka dengan bonus sewa permanen +${(nextBranch - 1) * 25}%!`);
  });
  document.getElementById('btn-unlock-all')?.addEventListener('click', () => {
    sfx.playCash();
    try {
      host.unlockAllForTesting('unlock-all');
    } catch {
      sfx.playAlert();
      host.toast('Mode Tes gagal diterapkan — coba lagi atau muat ulang halaman.', 'danger');
      return;
    }
    host.closeModal();
    host.closePauseMenu();
  });
  document.getElementById('btn-test-money')?.addEventListener('click', () => {
    sfx.playCash();
    try {
      host.unlockAllForTesting('money-only');
    } catch {
      sfx.playAlert();
      host.toast('Mode Tes gagal diterapkan — coba lagi atau muat ulang halaman.', 'danger');
      return;
    }
    host.closeModal();
    host.closePauseMenu();
  });
  document.getElementById('btn-open-help')?.addEventListener('click', () => {
    sfx.playClick();
    host.openHelpModal();
  });
  document.getElementById('btn-replay-tour')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
    host.startHudOnboardingTour(true);
  });
  document.getElementById('btn-copy-error-log')?.addEventListener('click', async () => {
    sfx.playClick();
    const live = host.currentState();
    const report = formatErrorReport(loadErrorLog(localStorage), {
      appVersion: host.appVersion(),
      saveVersion: live.saveVersion ?? 2,
      day: live.day,
      userAgent: navigator.userAgent,
    });
    try {
      await navigator.clipboard.writeText(report);
      host.toast('Log error disalin ke clipboard — siap ditempel di laporan bug!');
    } catch {
      host.openModal(
        'Laporan Log Error',
        `<div class="dialog-bubble" style="font-size:12px;margin-bottom:8px;">Salin teks di bawah ini untuk dikirim saat lapor bug:</div>
           <textarea readonly style="width:100%;height:170px;font-family:monospace;font-size:11px;padding:8px;border-radius:8px;border:1px solid #d6d3d1;">${report.replace(/</g, '&lt;')}</textarea>`
      );
    }
  });
  document.getElementById('btn-export-save')?.addEventListener('click', () => {
    sfx.playClick();
    host.openExportSaveModal();
  });
  document.getElementById('btn-import-save')?.addEventListener('click', () => {
    sfx.playClick();
    host.openImportSaveModal();
  });
  document.getElementById('btn-reset-in-menu')?.addEventListener('click', () => {
    sfx.playAlert();
    const difficultyId = getDifficulty(host.currentState()).id;
    clearAllSaveProgress(localStorage);
    host.replaceState(createInitialState(difficultyId));
    host.syncAndSave();
    host.closeModal();
    host.toast('Game dimulai ulang dari Hari 1!', 'warn');
  });
}

