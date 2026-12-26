import { TEXT_SPEED_KEY, TEXT_SPEED_ORDER, type TextSpeedId } from '../settings/textSpeed';
import { getAutoSkipReadDialogs, setAutoSkipReadDialogs } from '../dialogue/dialogueExtras';

import { NOTIFICATION_CATEGORIES, getDisabledNotificationCategories, setNotificationEnabled } from '../settings/notificationPrefs';

// Modal "Pengaturan": tab Suara, Kos & Kamera, Save & Panduan (slot save,
// ekspor/impor .json, edit karakter, cabang baru, reset), plus kecepatan &
// skala teks, animasi UI, dan laporan log error. Dipindah dari `main.ts` supaya
// modal punya modul sendiri; teks & perilaku tiap tombolnya tidak diubah.

import type { GameState } from '../../types.ts';
import { buildPrestigeState, getPrestigeEligibility, getPrestigeScenarioLabel } from '../../game/core/prestige.ts';
import { clearCheckpoint } from '../../game/save/checkpoint.ts';
import {
  isSettingsGroupId,
  renderSettingsModalHtml,
  type SettingsGroupOpenState,
  type SettingsTab,
} from '../settings/settingsContent.ts';
import { escapeHtml } from '../html.ts';
import { applyTextScaleToBody, getTextScaleId, setTextScale, TEXT_SCALE_ORDER, TEXT_SCALES } from '../settings/textScale.ts';
import { applyHudModeToBody, getHudModeId, HUD_MODE_ORDER, HUD_MODES, setHudMode } from '../settings/hudMode.ts';
import {
  applyHudSizeToBody,
  getHudSizeId,
  HUD_SIZE_ORDER,
  HUD_SIZES,
  setHudSize,
} from '../settings/hudSize.ts';
import {
  applyControlButtonSizeToBody,
  CONTROL_BUTTON_SIZE_ORDER,
  CONTROL_BUTTON_SIZES,
  getControlButtonSizeId,
  setControlButtonSize,
} from '../settings/controlButtonSize.ts';
import {
  applyReducedMotionToBody,
  getMotionPreference,
  resolveReducedMotion,
  setMotionPreference,
  type MotionPreference,
} from '../settings/motionPref.ts';
import {
  applyControlHandednessToBody,
  applyJoystickSizeToBody,
  getCameraInvertY,
  getCameraSensitivity,
  getControlHandedness,
  getHapticsEnabled,
  getJoystickMode,
  getJoystickSize,
  setCameraInvertY,
  setCameraSensitivity,
  setControlHandedness,
  setHapticsEnabled,
  setJoystickMode,
  setJoystickSize,
  triggerHaptic,
  type ControlHandedness,
  type JoystickMode,
  type JoystickSizePreset,
} from '../settings/touchControlsPref.ts';
import { setAccess } from '../settings/accessibility.ts';
import { getTextSpeedId, setTextSpeed } from '../settings/textSpeed.ts';
import { getDifficulty } from '../../game/core/difficulty.ts';
import { GRAPHICS_PRESET_ORDER, nextGraphicsPreset, type GraphicsPresetId } from '../../game/core/graphicsPreset.ts';
import type { FpsCap } from '../../game/core/perfPrefs.ts';
import { DAYS_PER_SEASON, getSeasonForDay } from '../../game/core/seasons.ts';
import { createInitialState, loadState, SAVE_KEY } from '../../game/save/saveState.ts';
import { isValidSaveState } from '../../game/save/saveCode.ts';
import { rotateBackup, SAVE_SLOT_KEYS } from '../../game/save/saveBackup.ts';
import { deleteSlot, listSaveSlots, readSlot, saveToSlot } from '../../game/save/saveSlots.ts';
import { getDefaultSaveStorage } from '../../game/save/saveStorage.ts';
import { formatErrorReport, loadErrorLog } from '../../game/core/errorLog.ts';
import { clearAllSaveProgress } from '../../game/save/saveState.ts';
import type { CameraMode } from '../../controls/PlayerControls.ts';
import { sfx } from '../../audio/index.ts';
import { TEST_SCENARIOS, type TestModeVariant, type TestScenarioConfig } from '../../game/testScenarios.ts';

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
  /** Slot manual wajib menunggu penulisan autosave terbaru, bukan salinan lama. */
  flushSaveNow(): boolean;
  syncAndSave(): void;
  cameraMode(): CameraMode;
  toggleCameraMode(): void;
  graphicsLite(): boolean;
  graphicsPreset(): GraphicsPresetId;
  /** Batas FPS pilihan pemain (OPT-61). */
  fpsCap(): FpsCap;
  fpsCapLabel(): string;
  cycleFpsCap(): void;
  /** Mode hemat baterai (OPT-62). */
  batterySaver(): boolean;
  toggleBatterySaver(): void;
  /** Efek cuaca visual (OPT-40). */
  weatherFxEnabled(): boolean;
  toggleWeatherFx(): void;
  applyGraphicsPreset(preset: GraphicsPresetId, showToast?: boolean): void;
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
  /** Mode Tes (hanya build dev): buka semua fitur pada skenario tertentu. */
  unlockAllForTesting(variant?: TestModeVariant): void;
  /** Mode Tes (hanya build dev): mulai dengan isi kamar/pilihan yang dicentang pemain. */
  runCustomTestScenario(cfg: TestScenarioConfig): void;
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
  const openGroups = readOpenSettingsGroups();

  host.openModal(
    'Pengaturan',
    renderSettingsModalHtml({
      activeTab,
      openGroups,
      audio: { master: s.master, sfx: s.sfx, bgm: s.bgm, muted: s.muted, ambience: s.ambience },
      kosName: st.kosName || 'Kos Berkah',
      cameraMode: host.cameraMode(),
      graphicsLite: host.graphicsLite(),
      graphicsPreset: host.graphicsPreset(),
      weather: st.weather,
      branchCount: st.branchCount ?? 1,
      prestigeReady: getPrestigeEligibility(st).ok,
      prestigeNote: getPrestigeEligibility(st).ok ? 'Cabang lama akan disimpan ke slot kosong; koleksi prestasi & ending tetap tersimpan.' : getPrestigeEligibility(st).reason,
      rating: st.rating,
      hasLandUpgrade: Boolean(st.upgrades.lahan_baru),
      saveSlots: listSaveSlots(getDefaultSaveStorage()),
      textSpeed: getTextSpeedId(localStorage),
      highContrast: document.body.classList.contains('high-contrast'),
      steadyCamera: document.body.classList.contains('steady-camera'),
      autoSkipReadDialogs: getAutoSkipReadDialogs(localStorage),
      textScale: getTextScaleId(localStorage),
      hudMode: getHudModeId(localStorage),
      hudSize: getHudSizeId(localStorage),
      cameraInvertY: getCameraInvertY(localStorage),
      joystickMode: getJoystickMode(localStorage),
      controlButtonSize: getControlButtonSizeId(localStorage),
      motion: getMotionPreference(localStorage),
      hapticsEnabled: getHapticsEnabled(localStorage),
      notifDisabled: getDisabledNotificationCategories(localStorage),
      handedness: getControlHandedness(localStorage),
      cameraSensitivity: getCameraSensitivity(localStorage),
      joystickSize: getJoystickSize(localStorage),
      difficulty: getDifficulty(st).id,
      errorLogCount: loadErrorLog(localStorage).length,
      // Log Error & ganti Cuaca/Musim manual hanya untuk build dev — di test/main disembunyikan.
      showErrorLog: __GIT_BRANCH__ === 'dev',
      day: st.day,
      showDevWeatherControls: __GIT_BRANCH__ === 'dev',
      isNightTime: st.timeOfDay >= 18 || st.timeOfDay < 5.5,
      allRoomLampsOn: st.rooms.every((r) => Boolean(r.lampOn) && !r.lampBroken),
      fpsCapLabel: host.fpsCapLabel(),
      batterySaver: host.batterySaver(),
      weatherFxEnabled: host.weatherFxEnabled(),
      showTestMode: __GIT_BRANCH__ === 'dev',
    })
  );

  bindSettingsTextPrefs(host);
  bindSettingsSaveSlots(host);
  bindSettingsTabButtons(host);
  bindSettingsAudio(host);
  bindSettingsKos(host);
  bindSettingsMiscActions(host);
  if (host.getSettingsTab() === 'tes') {
    bindSettingsTes(host);
  }
  document.getElementById('btn-settings-done')?.addEventListener('click', () => {
    sfx.playClick();
    host.closeModal();
  });
}

/** Bagian lipat yang sedang terbuka dipertahankan saat modal digambar ulang. */
function readOpenSettingsGroups(): SettingsGroupOpenState {
  const openGroups: SettingsGroupOpenState = {};
  document.querySelectorAll<HTMLDetailsElement>('.settings-shell details[data-set-group]').forEach((el) => {
    const id = el.dataset.setGroup;
    if (isSettingsGroupId(id)) openGroups[id] = el.open;
  });
  return openGroups;
}

function bindSettingsTextPrefs(host: SettingsModalHost): void {
  const redraw = () => {
    const id = document.activeElement?.id;
    const body = document.getElementById('modal-body');
    const offset = body?.scrollTop ?? 0;
    host.openSettingsModal('kos');
    if (body) body.scrollTop = offset;
    const next = document.getElementById(id === 'btn-access-reset' ? 'btn-text-speed-cepat' : id ?? '');
    next?.focus({ preventScroll: true });
    next?.scrollIntoView({block:'nearest', inline:'nearest'});
  };
  for (const key of ['contrast','steady'] as const) {
    const button = document.getElementById('btn-access-' + key);
    button?.addEventListener('click', () => {
      setAccess(key, button.getAttribute('aria-pressed') !== 'true', localStorage);
      redraw();
    });
  }
  document.getElementById('btn-access-reset')?.addEventListener('click', () => {
    const classes = document.body.classList;
    setAccess('contrast', false, localStorage);
    setAccess('steady', false, localStorage);
    setTextSpeed('cepat', localStorage);
    setTextScale('normal', localStorage);
    applyTextScaleToBody('normal', classes);
    setHudMode('lengkap', localStorage);
    applyHudModeToBody('lengkap', classes);
    setHudSize('normal', localStorage);
    applyHudSizeToBody('normal', classes);
    setControlButtonSize('normal', localStorage);
    applyControlButtonSizeToBody('normal', classes);
    setMotionPreference('auto', localStorage);
    applyReducedMotionToBody(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false, classes);
    setHapticsEnabled(true, localStorage);
    redraw();
    host.toast('Setelan aksesibilitas dikembalikan.');
  });

  for (const id of TEXT_SCALE_ORDER) {
    document.getElementById(`btn-text-scale-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setTextScale(id, localStorage);
      applyTextScaleToBody(id, document.body.classList);
      host.toast(`Ukuran teks UI: ${TEXT_SCALES[id].label}.`);
      redraw();
    });
  }

  for (const id of HUD_MODE_ORDER) {
    document.getElementById(`btn-hud-mode-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setHudMode(id, localStorage);
      applyHudModeToBody(id, document.body.classList);
      host.toast(`Tampilan HUD: ${HUD_MODES[id].label}.`);
      redraw();
    });
  }

  for (const id of HUD_SIZE_ORDER) {
    document.getElementById(`btn-hud-size-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setHudSize(id, localStorage);
      applyHudSizeToBody(id, document.body.classList);
      host.toast(`Ukuran HUD: ${HUD_SIZES[id].label}.`);
      redraw();
    });
  }

  for (const id of CONTROL_BUTTON_SIZE_ORDER) {
    document.getElementById(`btn-ctrl-size-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      setControlButtonSize(id, localStorage);
      applyControlButtonSizeToBody(id, document.body.classList);
      host.toast(`Ukuran tombol kontrol: ${CONTROL_BUTTON_SIZES[id].label}.`);
      redraw();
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
      redraw();
    });
  }

  for (const enabled of [true, false]) {
    document.getElementById(enabled ? 'btn-haptics-on' : 'btn-haptics-off')?.addEventListener('click', () => {
      sfx.playClick();
      setHapticsEnabled(enabled, localStorage);
      if (enabled) triggerHaptic('light', localStorage);
      host.toast(enabled ? 'Getar haptik HP diaktifkan.' : 'Getar haptik dimatikan.');
      redraw();
    });
  }

  for (const cat of NOTIFICATION_CATEGORIES) {
    for (const enabled of [true, false]) {
      document.getElementById(`btn-notif-${cat.id}-${enabled ? 'on' : 'off'}`)?.addEventListener('click', () => {
        sfx.playClick();
        setNotificationEnabled(cat.id, enabled, localStorage);
        host.toast(enabled ? `Notifikasi ${cat.label} diaktifkan.` : `Notifikasi ${cat.label} dimatikan.`);
        redraw();
      });
    }
  }

  for (const id of TEXT_SPEED_ORDER) {
    document.getElementById(`btn-text-speed-${id}`)?.addEventListener('click', () => {
      sfx.playClick();
      try {
        localStorage.setItem(TEXT_SPEED_KEY, id as TextSpeedId);
      } catch {
        // ignore storage errors
      }
      redraw();
    });
  }

  for (const enabled of [true, false]) {
    document
      .getElementById(enabled ? 'btn-autoskip-dialog-on' : 'btn-autoskip-dialog-off')
      ?.addEventListener('click', () => {
        sfx.playClick();
        setAutoSkipReadDialogs(enabled, localStorage);
        host.toast(
          enabled
            ? 'Dialog yang sudah pernah dibaca akan dilewati otomatis.'
            : 'Dialog yang sudah pernah dibaca tetap tampil dengan tombol Lewati.'
        );
        redraw();
      });
  }

  for (const mode of ['right', 'left'] as ControlHandedness[]) {
    document.getElementById(`btn-hand-${mode}`)?.addEventListener('click', () => {
      sfx.playClick();
      setControlHandedness(mode, localStorage);
      applyControlHandednessToBody(mode, document.body.classList);
      triggerHaptic('tap', localStorage);
      host.toast(
        mode === 'left'
          ? 'Tata letak Tangan Kiri aktif (Joystick & Lari pindah ke kanan, HP di kiri).'
          : 'Tata letak Tangan Kanan (standar) aktif.'
      );
      redraw();
    });
  }

  const rngCamSens = document.getElementById('rng-cam-sens') as HTMLInputElement | null;
  rngCamSens?.addEventListener('input', () => {
    const val = setCameraSensitivity(Number(rngCamSens.value) / 10, localStorage);
    const lbl = document.getElementById('lbl-cam-sens');
    if (lbl) lbl.textContent = `${val.toFixed(1)}×`;
  });
  document.getElementById('btn-reset-cam-sens')?.addEventListener('click', () => {
    sfx.playClick();
    const val = setCameraSensitivity(1, localStorage);
    if (rngCamSens) rngCamSens.value = String(Math.round(val * 10));
    const lbl = document.getElementById('lbl-cam-sens');
    if (lbl) lbl.textContent = `${val.toFixed(1)}×`;
    triggerHaptic('tap', localStorage);
    host.toast('Sensitivitas kamera direset ke 1.0×.');
  });
  document.getElementById('btn-camera-invert')?.addEventListener('click', () => {
    sfx.playClick();
    const next = !getCameraInvertY(localStorage);
    setCameraInvertY(next, localStorage);
    triggerHaptic('tap', localStorage);
    host.toast(next ? 'Balik arah kamera (Invert Y) aktif.' : 'Balik arah kamera (Invert Y) nonaktif.');
    redraw();
  });
  for (const mode of ['dynamic', 'fixed'] as JoystickMode[]) {
    document.getElementById(`btn-joymode-${mode}`)?.addEventListener('click', () => {
      sfx.playClick();
      setJoystickMode(mode, localStorage);
      triggerHaptic('tap', localStorage);
      host.toast(
        mode === 'fixed'
          ? 'Mode joystick: Tetap (terkunci di pojok bawah).'
          : 'Mode joystick: Dinamis (muncul di tempat disentuh).'
      );
      redraw();
    });
  }

  for (const size of ['compact', 'normal', 'large'] as JoystickSizePreset[]) {
    document.getElementById(`btn-joy-${size}`)?.addEventListener('click', () => {
      sfx.playClick();
      setJoystickSize(size, localStorage);
      applyJoystickSizeToBody(size, document.body.classList);
      triggerHaptic('tap', localStorage);
      host.toast(
        size === 'compact'
          ? 'Ukuran Joystick: Kompak.'
          : size === 'large'
            ? 'Ukuran Joystick: Besar (nyaman untuk jempol besar).'
            : 'Ukuran Joystick: Normal.'
      );
      redraw();
    });
  }
}

function commitSaveToSlot(host: SettingsModalHost, slotIndex: number, note: string): void {
  const cleanNote = note.trim().slice(0, 40);
  sfx.playCash();
  if (host.flushSaveNow() && saveToSlot(getDefaultSaveStorage(), slotIndex, Date.now(), cleanNote)) {
    host.toast(
      cleanNote
        ? `Progres disimpan ke Slot ${slotIndex} ("${cleanNote}", Hari ${host.currentState().day}).`
        : `Progres disimpan ke Slot ${slotIndex} (Hari ${host.currentState().day}).`
    );
  } else {
    sfx.playAlert();
    host.toast('Gagal menyimpan progres terbaru ke slot. Cek penyimpanan atau ekspor save JSON.', 'warn');
  }
  host.openSettingsModal('save');
}

function openSlotNoteModal(host: SettingsModalHost, slotIndex: number): void {
  host.openModal(
    `Simpan ke Slot ${slotIndex}`,
    `<div class="setting-card">
      <div class="setting-card-head">Beri Catatan Slot (Opsional)</div>
      <p class="setting-hint">Tambahkan nama singkat supaya mudah diingat (maks. 40 karakter).</p>
      <input id="inp-slot-note" type="text" maxlength="40" placeholder="Mis. Sebelum beli Blok B" style="width:100%;margin:8px 0 12px;" />
      <div class="btn-row">
        <button type="button" id="btn-slot-note-cancel" class="btn-secondary">Batal</button>
        <button type="button" id="btn-slot-note-confirm" class="btn-primary">Simpan ke Slot ${slotIndex}</button>
      </div>
    </div>`
  );
  const inp = document.getElementById('inp-slot-note') as HTMLInputElement | null;
  const doConfirm = () => commitSaveToSlot(host, slotIndex, inp?.value ?? '');
  document.getElementById('btn-slot-note-cancel')?.addEventListener('click', () => {
    sfx.playClick();
    host.openSettingsModal('save');
  });
  document.getElementById('btn-slot-note-confirm')?.addEventListener('click', doConfirm);
  inp?.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') {
      e.preventDefault();
      doConfirm();
    }
  });
  inp?.focus();
}

function openSlotDeleteConfirmModal(host: SettingsModalHost, slotIndex: number, desc: string): void {
  host.openModal(
    `Hapus Slot ${slotIndex}?`,
    `<div class="setting-card">
      <div class="setting-card-head">Konfirmasi Hapus Permanen</div>
      <p class="setting-desc">Yakin ingin mengosongkan <strong>Slot ${slotIndex}: ${escapeHtml(desc)}</strong>? Data di slot ini tidak bisa dikembalikan.</p>
      <div class="btn-row" style="margin-top:12px;">
        <button type="button" id="btn-slot-del-cancel" class="btn-secondary">Batal</button>
        <button type="button" id="btn-slot-del-confirm" class="btn-danger">Hapus Permanen</button>
      </div>
    </div>`
  );
  document.getElementById('btn-slot-del-cancel')?.addEventListener('click', () => {
    sfx.playClick();
    host.openSettingsModal('save');
  });
  document.getElementById('btn-slot-del-confirm')?.addEventListener('click', () => {
    sfx.playClick();
    deleteSlot(getDefaultSaveStorage(), slotIndex);
    host.toast(`Slot ${slotIndex} berhasil dikosongkan.`);
    host.openSettingsModal('save');
  });
}

function bindSettingsSaveSlots(host: SettingsModalHost): void {
  for (const i of [1, 2, 3]) {
    document.getElementById(`btn-slot-save-${i}`)?.addEventListener('click', () => {
      sfx.playClick();
      const existing = listSaveSlots(getDefaultSaveStorage())[i - 1];
      // Slot yang sudah ada namanya: simpan ulang langsung pakai catatan lama.
      if (existing?.note) {
        commitSaveToSlot(host, i, existing.note);
        return;
      }
      openSlotNoteModal(host, i);
    });
    document.getElementById(`btn-slot-load-${i}`)?.addEventListener('click', () => {
      const storage = getDefaultSaveStorage();
      const raw = readSlot(storage, i);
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
        rotateBackup(storage);
        storage.setItem(SAVE_KEY, JSON.stringify(parsed));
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
      const meta = listSaveSlots(getDefaultSaveStorage())[i - 1];
      const desc = meta ? `"${meta.kosName}" (Hari ${meta.day})` : `Slot ${i}`;
      openSlotDeleteConfirmModal(host, i, desc);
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
  const rngAmbience = document.getElementById('rng-ambience') as HTMLInputElement | null;

  rngMaster?.addEventListener('input', () => {
    const v = Number(rngMaster.value) / 100;
    document.getElementById('lbl-vol-master')!.textContent = `${rngMaster.value}%`;
    sfx.updateSettings({ master: v });
  });
  let lastSfxPreviewAt = 0;
  rngSfx?.addEventListener('input', () => {
    const v = Number(rngSfx.value) / 100;
    document.getElementById('lbl-vol-sfx')!.textContent = `${rngSfx.value}%`;
    sfx.updateSettings({ sfx: v });
    const now = Date.now();
    if (!sfx.settings.muted && v > 0.02 && now - lastSfxPreviewAt >= 180) {
      lastSfxPreviewAt = now;
      sfx.playClick();
    }
  });
  rngBgm?.addEventListener('input', () => {
    const v = Number(rngBgm.value) / 100;
    document.getElementById('lbl-vol-bgm')!.textContent = `${rngBgm.value}%`;
    sfx.updateSettings({ bgm: v });
  });
  rngAmbience?.addEventListener('input', () => {
    const v = Number(rngAmbience.value) / 100;
    document.getElementById('lbl-vol-ambience')!.textContent = `${rngAmbience.value}%`;
    sfx.updateSettings({ ambience: v });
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
  // Nama kos & karakter Juragan dikunci setelah awal permainan.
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
  // Alat uji dev: paksa siang/malam & nyalakan semua lampu kamar (skenario ST-04/ST-05).
  document.getElementById('btn-dev-night')?.addEventListener('click', () => {
    sfx.playClick();
    const live = host.currentState();
    const isNight = live.timeOfDay >= 18 || live.timeOfDay < 5.5;
    live.timeOfDay = isNight ? 10 : 20.5;
    host.syncAndSave();
    host.toast(isNight ? 'Jam dipaksa ke 10.00 (siang).' : 'Jam dipaksa ke 20.30 (malam).');
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-dev-all-lamps')?.addEventListener('click', () => {
    sfx.playClick();
    const live = host.currentState();
    const allOn = live.rooms.every((r) => Boolean(r.lampOn) && !r.lampBroken);
    for (const room of live.rooms) {
      room.lampBroken = false;
      room.lampOn = !allOn;
      room.bathLampOn = !allOn;
    }
    host.syncAndSave();
    host.toast(allOn ? 'Semua lampu kamar dimatikan.' : 'Semua lampu kamar dinyalakan (uji beban lampu).');
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-toggle-season')?.addEventListener('click', () => {
    sfx.playClick();
    const live = host.currentState();
    const curIdx = Math.floor((Math.max(1, live.day) - 1) / DAYS_PER_SEASON) % 4;
    const nextIdx = (curIdx + 1) % 4;
    const cycleBase = Math.floor((Math.max(1, live.day) - 1) / (DAYS_PER_SEASON * 4)) * (DAYS_PER_SEASON * 4);
    live.day = cycleBase + nextIdx * DAYS_PER_SEASON + 1;
    const nextSeason = getSeasonForDay(live.day);
    live.weather = nextSeason.id === 'winter' ? 'snow' : nextSeason.id === 'autumn' ? 'rain' : 'sunny';
    host.syncAndSave();
    host.toast(`${nextSeason.icon} Musim berganti ke ${nextSeason.label} (Hari ${live.day})!`);
    host.openSettingsModal('kos');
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
    host.applyGraphicsPreset(nextGraphicsPreset(host.graphicsPreset()), true);
    host.openSettingsModal('kos');
  });
  for (const pid of GRAPHICS_PRESET_ORDER) {
    document.getElementById(`btn-gfx-preset-${pid}`)?.addEventListener('click', () => {
      sfx.playClick();
      host.applyGraphicsPreset(pid, true);
      host.openSettingsModal('kos');
    });
  }
  document.getElementById('btn-fps-cap')?.addEventListener('click', () => {
    sfx.playClick();
    host.cycleFpsCap();
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-battery-saver')?.addEventListener('click', () => {
    sfx.playClick();
    host.toggleBatterySaver();
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-weather-fx')?.addEventListener('click', () => {
    sfx.playClick();
    host.toggleWeatherFx();
    host.openSettingsModal('kos');
  });
  document.getElementById('btn-prestige-branch')?.addEventListener('click', () => {
    const before = host.currentState();
    const eligibility = getPrestigeEligibility(before);
    if (!eligibility.ok) {
      sfx.playAlert();
      host.toast(eligibility.reason, 'warn');
      return;
    }
    const next = buildPrestigeState(before);
    if (!next) return;
    host.openModal('Buka Cabang Prestige Baru?', `
      <p class="setting-hint">Cabang lama disimpan ke slot kosong. Cabang baru mulai Hari 1 dengan koleksi prestasi dan ending sebelumnya, tanpa membawa uang atau bisnis lama.</p>
      <p><b>Cabang #${next.branchCount} · ${getPrestigeScenarioLabel(next.prestigeScenario)}</b></p>
      <div class="setting-grid-2"><button id="btn-prestige-cancel" class="btn-secondary">Batal</button>
      <button id="btn-prestige-confirm" class="btn-success">Simpan &amp; Buka Cabang</button></div>`);
    document.getElementById('btn-prestige-cancel')?.addEventListener('click', () => host.openSettingsModal('save'));
    document.getElementById('btn-prestige-confirm')?.addEventListener('click', () => {
      if (host.currentState() !== before || !getPrestigeEligibility(before).ok) return;
      const storage = getDefaultSaveStorage();
      const slot = SAVE_SLOT_KEYS.findIndex(key => storage.getItem(key) === null) + 1;
      const confirmed = buildPrestigeState(before);
      if (!confirmed) return;
      if (!slot) { host.toast('Butuh satu slot kosong untuk menyimpan cabang lama.', 'warn'); return; }
      try {
        storage.setItem(SAVE_KEY, JSON.stringify(before));
        if (!saveToSlot(storage, slot, Date.now(), `Cabang ${before.branchCount ?? 1}`) || !readSlot(storage, slot)) throw new Error('backup');
      } catch {
        host.toast('Gagal menyimpan cabang lama. Prestige dibatalkan.', 'danger');
        return;
      }
      clearCheckpoint(storage);
      host.replaceState(confirmed);
      host.applyPlayerAndKosNameToWorld();
      host.syncAndSave();
      host.closeModal();
      sfx.playCash();
      host.toast(`Cabang #${next.branchCount} dibuka! Cabang lama ada di Slot ${slot}.`);
    });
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
  document.getElementById('btn-reset-in-menu')?.addEventListener('click', () => {
    sfx.playAlert();
    const difficultyId = getDifficulty(host.currentState()).id;
    clearAllSaveProgress(getDefaultSaveStorage());
    host.replaceState(createInitialState(difficultyId));
    host.syncAndSave();
    host.closeModal();
    host.toast('Game dimulai ulang dari Hari 1!', 'warn');
  });
}

/** Tab Mode Tes (hanya dirender di build dev): pilih skenario siap pakai atau atur sendiri. */
function bindSettingsTes(host: SettingsModalHost): void {
  const customRooms = new Set<number>();
  const customOpts = {
    moneyUnlimited: false,
    furnitureComplete: false,
    staffHired: false,
    laundryOpen: false,
  };
  const optLabels: Record<keyof typeof customOpts, string> = {
    moneyUnlimited: 'Uang Unlimited',
    furnitureComplete: 'Furnitur Lengkap',
    staffHired: 'Rekrut Kang Ujang',
    laundryOpen: 'Buka Laundry',
  };

  for (const sc of TEST_SCENARIOS) {
    document.getElementById(`btn-test-${sc.id}`)?.addEventListener('click', () => {
      sfx.playCash();
      const difficultyId = getDifficulty(host.currentState()).id;
      host.replaceState(createInitialState(difficultyId));
      host.unlockAllForTesting(sc.id);
      host.applyPlayerAndKosNameToWorld();
      host.syncAndSave();
      host.closeModal();
    });
  }

  document.querySelectorAll<HTMLButtonElement>('.btn-test-room').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      const id = Number(btn.dataset.roomId);
      if (customRooms.has(id)) {
        customRooms.delete(id);
        btn.className = 'btn-secondary btn-test-room';
      } else {
        customRooms.add(id);
        btn.className = 'btn-primary btn-test-room';
      }
    });
  });

  document.querySelectorAll<HTMLButtonElement>('[data-opt]').forEach((btn) => {
    btn.addEventListener('click', () => {
      sfx.playClick();
      const key = btn.dataset.opt as keyof typeof customOpts;
      customOpts[key] = !customOpts[key];
      btn.className = customOpts[key] ? 'btn-primary' : 'btn-secondary';
      btn.textContent = `${optLabels[key]}: ${customOpts[key] ? 'Nyala' : 'Mati'}`;
    });
  });

  document.getElementById('btn-test-custom')?.addEventListener('click', () => {
    sfx.playClick();
    host.openSettingsModal('tes');
  });

  document.getElementById('btn-test-custom-start')?.addEventListener('click', () => {
    sfx.playCash();
    const difficultyId = getDifficulty(host.currentState()).id;
    host.replaceState(createInitialState(difficultyId));
    host.runCustomTestScenario({
      moneyUnlimited: customOpts.moneyUnlimited,
      filledRoomIds: [...customRooms].sort((a, b) => a - b),
      furnitureComplete: customOpts.furnitureComplete,
      staffHired: customOpts.staffHired,
      laundryOpen: customOpts.laundryOpen,
    });
    host.applyPlayerAndKosNameToWorld();
    host.syncAndSave();
    host.closeModal();
  });
}

