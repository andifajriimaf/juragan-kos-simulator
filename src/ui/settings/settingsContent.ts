import { escapeHtml } from '../html.ts';
import { TEST_CUSTOM_ROOM_CHOICES, TEST_SCENARIOS } from '../../game/testScenarios.ts';
import { TEXT_SPEED_ORDER, TEXT_SPEEDS, type TextSpeedId } from './textSpeed.ts';
import { TEXT_SCALE_ORDER, TEXT_SCALES, type TextScaleId } from './textScale.ts';
import { HUD_MODE_ORDER, HUD_MODES, type HudModeId } from './hudMode.ts';
import { HUD_SIZE_ORDER, HUD_SIZES, type HudSizeId } from './hudSize.ts';
import { CONTROL_BUTTON_SIZE_ORDER, CONTROL_BUTTON_SIZES, type ControlButtonSizeId } from './controlButtonSize.ts';
import { DIFFICULTY_ORDER, DIFFICULTY_PRESETS, type DifficultyId } from '../../game/core/difficulty.ts';
import { GRAPHICS_PRESET_ORDER, GRAPHICS_PRESETS, type GraphicsPresetId } from '../../game/core/graphicsPreset.ts';
import { getSeasonForDay } from '../../game/core/seasons.ts';
import type { MotionPreference } from './motionPref.ts';
import type { ControlHandedness, JoystickMode, JoystickSizePreset } from './touchControlsPref.ts';
import { NOTIFICATION_CATEGORIES, type NotificationCategory } from './notificationPrefs.ts';

export type SettingsTab = 'audio' | 'kos' | 'save' | 'tes';

/** Grup lipat (accordion) di tab Kos & Kamera agar tidak perlu banyak gulir. */
export const SETTINGS_GROUP_IDS = ['tampilan', 'kontrol', 'aksesibilitas', 'notifikasi'] as const;
export type SettingsGroupId = (typeof SETTINGS_GROUP_IDS)[number];
export type SettingsGroupOpenState = Partial<Record<SettingsGroupId, boolean>>;

export function isSettingsGroupId(value: string | undefined): value is SettingsGroupId {
  return SETTINGS_GROUP_IDS.some((id) => id === value);
}

const DEFAULT_OPEN_GROUPS: Record<SettingsGroupId, boolean> = {
  tampilan: true,
  kontrol: false,
  aksesibilitas: false,
  notifikasi: false,
};

export interface SettingsSaveSlotInfo {
  index: number;
  kosName: string;
  day: number;
  rating: number;
  savedAt: number;
  note?: string;
}

export interface SettingsContentInput {
  activeTab: SettingsTab;
  audio: { master: number; sfx: number; bgm: number; muted: boolean; ambience?: number };
  kosName: string;
  cameraMode: string;
  graphicsLite: boolean;
  /** Preset grafis 3 tingkat (hemat / standar / tinggi); fallback ke graphicsLite bila tidak diisi. */
  graphicsPreset?: GraphicsPresetId;
  weather?: string;
  branchCount: number;
  prestigeReady?: boolean;
  prestigeNote?: string;
  rating: number;
  hasLandUpgrade: boolean;
  /** Isi 3 slot save (null = kosong). Opsional agar kompatibel dengan pemanggil lama. */
  saveSlots?: (SettingsSaveSlotInfo | null)[];
  /** Kecepatan efek ketik dialog. Opsional agar kompatibel dengan pemanggil lama. */
  textSpeed?: TextSpeedId;
  /** Otomatis lewati dialog narasi yang sudah pernah dibaca (UX-105). */
  autoSkipReadDialogs?: boolean;
  /** Skala ukuran teks UI (Kecil / Normal / Besar). */
  textScale?: TextScaleId;
  /** Tampilan HUD: Lengkap / Ringkas / Sembunyi. */
  hudMode?: HudModeId;
  /** Skala ukuran HUD: Kecil / Normal / Besar (terpisah dari ukuran teks). */
  hudSize?: HudSizeId;
  /** Preset kesulitan aktif (berlaku untuk game baru / reset). */
  difficulty?: DifficultyId;
  /** Preferensi animasi UI: ikut setelan HP atau dikurangi. */
  motion?: MotionPreference;
  highContrast?: boolean;
  steadyCamera?: boolean;
  /** Getar haptik halus untuk interaksi sentuh HP. */
  hapticsEnabled?: boolean;
  /** Kategori notifikasi yang dimatikan pemain (UX-95). */
  notifDisabled?: NotificationCategory[];
  /** Tata letak kontrol tangan kanan (default) atau tangan kiri. */
  handedness?: ControlHandedness;
  /** Sensitivitas orbit kamera (0.6–1.6). */
  cameraSensitivity?: number;
  /** Balik arah vertikal kamera (Invert Y). */
  cameraInvertY?: boolean;
  /** Mode joystick: Dinamis atau Tetap. */
  joystickMode?: JoystickMode;
  /** Ukuran tombol kontrol sentuh (Kecil / Normal / Besar). */
  controlButtonSize?: ControlButtonSizeId;
  /** Ukuran joystick virtual (Kompak / Normal / Besar). */
  joystickSize?: JoystickSizePreset;
  /** Jumlah catatan error runtime yang tersimpan lokal. */
  errorLogCount?: number;
  /** Tombol Log Error hanya tampil di build dev (untuk laporan bug pengembang). */
  showErrorLog?: boolean;
  /** Hari permainan saat ini (untuk badge musim di tombol dev). */
  day?: number;
  /** Tombol ganti Cuaca & Musim manual hanya tampil di build dev (nonaktif di test/main). */
  showDevWeatherControls?: boolean;
  /** Jam permainan sekarang malam? Menentukan label tombol uji jam (dev). */
  isNightTime?: boolean;
  /** Semua lampu kamar sedang dipaksa nyala? (alat uji stress, dev). */
  allRoomLampsOn?: boolean;
  /** Label batas FPS aktif (OPT-61). */
  fpsCapLabel?: string;
  /** Mode hemat baterai aktif? (OPT-62) */
  batterySaver?: boolean;
  /** Efek cuaca visual aktif? (OPT-40) */
  weatherFxEnabled?: boolean;
  /** Tab Mode Tes hanya tampil di build dev. */
  showTestMode?: boolean;
  /** Bagian/grup lipat yang sedang terbuka (dipertahankan saat modal digambar ulang). */
  openGroups?: SettingsGroupOpenState;
}

/** Tabs and body of the settings modal. Pure: every value comes from the input. */
export function renderSettingsModalHtml(input: SettingsContentInput): string {
  const { activeTab, audio: s } = input;

  const tabsHtml = `
      <div class="settings-tabs">
        <button class="settings-tab ${activeTab === 'audio' ? 'active' : ''}" data-set-tab="audio" aria-pressed="${activeTab === 'audio'}">Audio</button>
        <button class="settings-tab ${activeTab === 'kos' ? 'active' : ''}" data-set-tab="kos" aria-pressed="${activeTab === 'kos'}">Kos &amp; Kamera</button>
        <button class="settings-tab ${activeTab === 'save' ? 'active' : ''}" data-set-tab="save" aria-pressed="${activeTab === 'save'}">Simpan &amp; Panduan</button>
        ${input.showTestMode ? `<button class="settings-tab ${activeTab === 'tes' ? 'active' : ''}" data-set-tab="tes" aria-pressed="${activeTab === 'tes'}">Mode Tes</button>` : ''}
      </div>
    `;

  let bodyHtml = '';
  if (activeTab === 'audio') {
    bodyHtml = renderSettingsAudioTab(input);
  } else if (activeTab === 'kos') {
    bodyHtml = renderSettingsKosTab(input);
  } else if (activeTab === 'tes' && input.showTestMode) {
    bodyHtml = renderSettingsTesTab();
  } else {
    bodyHtml = renderSettingsSaveTab(input);
  }

  return `
    <div class="settings-shell">
      ${tabsHtml}
      <div class="settings-stage">${bodyHtml}</div>
      <div class="settings-footer">
        <button type="button" id="btn-settings-done" class="settings-done-btn">Simpan &amp; kembali</button>
      </div>
    </div>
  `;
}

function renderSettingsAudioTab(input: SettingsContentInput): string {
  const s = input.audio;
    return `
      <div class="settings-cols-2">
        <div class="setting-card">
          <div class="setting-card-head">Volume &amp; Suara</div>
          <div class="setting-row">
            <div class="setting-top" id="vol-master">
              <span>Volume Utama (Master)</span>
              <span id="lbl-vol-master">${Math.round(s.master * 100)}%</span>
            </div>
            <input id="rng-master" aria-labelledby="vol-master" type="range" min="0" max="100" value="${Math.round(s.master * 100)}" />
          </div>
          <div class="setting-row">
            <div class="setting-top" id="vol-sfx">
              <span>Efek suara</span>
              <span id="lbl-vol-sfx">${Math.round(s.sfx * 100)}%</span>
            </div>
            <input id="rng-sfx" aria-labelledby="vol-sfx" type="range" min="0" max="100" value="${Math.round(s.sfx * 100)}" />
          </div>
          <div class="setting-row">
            <div class="setting-top" id="vol-bgm">
              <span>Musik latar</span>
              <span id="lbl-vol-bgm">${Math.round(s.bgm * 100)}%</span>
            </div>
            <input id="rng-bgm" aria-labelledby="vol-bgm" type="range" min="0" max="100" value="${Math.round(s.bgm * 100)}" />
          </div>
          <div class="setting-row">
            <div class="setting-top" id="vol-ambience">
              <span>Suara sekitar</span>
              <span id="lbl-vol-ambience">${Math.round((s.ambience ?? Math.min(s.bgm * 0.9, s.sfx * 0.65)) * 100)}%</span>
            </div>
            <input id="rng-ambience" aria-labelledby="vol-ambience" type="range" min="0" max="100" value="${Math.round((s.ambience ?? Math.min(s.bgm * 0.9, s.sfx * 0.65)) * 100)}" />
          </div>
        </div>
        <div class="setting-card">
          <div class="setting-card-head">Coba suara</div>
          <div class="setting-desc" style="margin-bottom:10px;">Coba bunyinya sambil mengatur volume.</div>
          <div class="btn-row settings-audio-actions">
            <button id="btn-toggle-mute" class="${s.muted ? 'btn-danger' : 'btn-secondary'}">
              ${s.muted ? 'Suara: MATI · Nyalakan' : 'Suara: NYALA · Bisukan'}
            </button>
            <button id="btn-test-sfx" class="btn-success">Tes Suara</button>
          </div>
        </div>
      </div>
      `;
}

function renderSettingGroup(
  input: SettingsContentInput,
  id: SettingsGroupId,
  title: string,
  bodyHtml: string,
  note = ''
): string {
  const open = input.openGroups?.[id] ?? DEFAULT_OPEN_GROUPS[id];
  return `<details class="setting-group" data-set-group="${id}"${open ? ' open' : ''}>
    <summary class="setting-group-head">
      <span class="setting-group-title">${title}</span>
      ${note ? `<span class="setting-group-note">${escapeHtml(note)}</span>` : ''}
    </summary>
    <div class="setting-group-body">${bodyHtml}</div>
  </details>`;
}

function renderSettingsKosTab(input: SettingsContentInput): string {
    const diffPreset = DIFFICULTY_PRESETS[input.difficulty ?? 'normal'];
    const activeGfxPreset: GraphicsPresetId = input.graphicsPreset ?? (input.graphicsLite ? 'hemat' : 'standar');
    const activeGfxInfo = GRAPHICS_PRESETS[activeGfxPreset];
    const notifDisabled = input.notifDisabled ?? [];
    const notifActive = NOTIFICATION_CATEGORIES.length - notifDisabled.length;
    const joystickMode = input.joystickMode ?? 'dynamic';
    const handedness = input.handedness ?? 'right';
    const a11yActive = Number(Boolean(input.highContrast)) + Number(Boolean(input.steadyCamera));

    const tampilanBody = `
      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Ukuran Teks</span>
        <div class="setting-seg">
          ${TEXT_SCALE_ORDER.map((id) => {
            const active = (input.textScale ?? 'normal') === id;
            return `<button id="btn-text-scale-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${TEXT_SCALES[id].label}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Tampilan HUD</span>
        <div class="setting-seg">
          ${HUD_MODE_ORDER.map((id) => {
            const active = (input.hudMode ?? 'lengkap') === id;
            return `<button id="btn-hud-mode-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}" title="${escapeHtml(HUD_MODES[id].desc)}">${HUD_MODES[id].label}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Ukuran HUD</span>
        <div class="setting-seg">
          ${HUD_SIZE_ORDER.map((id) => {
            const active = (input.hudSize ?? 'normal') === id;
            return `<button id="btn-hud-size-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${HUD_SIZES[id].label}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Kecepatan Teks Dialog</span>
        <div class="setting-seg" role="group" aria-label="Kecepatan teks dialog">
          ${TEXT_SPEED_ORDER.map(
            (id) =>
              `<button id="btn-text-speed-${id}" class="${(input.textSpeed ?? 'cepat') === id ? 'btn-primary' : 'btn-secondary'}" aria-pressed="${(input.textSpeed ?? 'cepat') === id}">${TEXT_SPEEDS[id].label}</button>`
          ).join('')}
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Lewati Dialog Terbaca</span>
        <div class="setting-seg">
          <button id="btn-autoskip-dialog-on" class="${input.autoSkipReadDialogs ? 'btn-primary' : 'btn-secondary'}">Otomatis</button>
          <button id="btn-autoskip-dialog-off" class="${!input.autoSkipReadDialogs ? 'btn-primary' : 'btn-secondary'}">Manual</button>
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Animasi UI</span>
        <div class="setting-seg">
          <button id="btn-motion-auto" class="${(input.motion ?? 'auto') === 'auto' ? 'btn-primary' : 'btn-secondary'}">Ikut HP</button>
          <button id="btn-motion-reduce" class="${(input.motion ?? 'auto') === 'reduce' ? 'btn-primary' : 'btn-secondary'}">Kurangi</button>
        </div>
      </div>`;

    const kontrolBody = `
      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Sensitivitas Kamera (<strong id="lbl-cam-sens">${(input.cameraSensitivity ?? 1.0).toFixed(1)}×</strong>)</span>
        <input id="rng-cam-sens" type="range" min="6" max="16" step="1" value="${Math.round((input.cameraSensitivity ?? 1.0) * 10)}" style="max-width:130px;accent-color:#f97316;" />
        <button id="btn-reset-cam-sens" class="btn-secondary" type="button" title="Reset sensitivitas kamera ke 1.0×">↺ 1.0×</button>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Balik Arah Kamera</span>
        <button id="btn-camera-invert" class="${input.cameraInvertY ? 'btn-primary' : 'btn-secondary'}" type="button">
          Invert Y: ${input.cameraInvertY ? 'Aktif' : 'Mati'}
        </button>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Mode Joystick</span>
        <div class="setting-seg">
          <button id="btn-joymode-dynamic" class="${joystickMode === 'dynamic' ? 'btn-primary' : 'btn-secondary'}">Dinamis</button>
          <button id="btn-joymode-fixed" class="${joystickMode === 'fixed' ? 'btn-primary' : 'btn-secondary'}">Tetap</button>
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Ukuran Joystick</span>
        <div class="setting-seg">
          <button id="btn-joy-compact" class="${(input.joystickSize ?? 'normal') === 'compact' ? 'btn-primary' : 'btn-secondary'}">Kompak</button>
          <button id="btn-joy-normal" class="${(input.joystickSize ?? 'normal') === 'normal' ? 'btn-primary' : 'btn-secondary'}">Normal</button>
          <button id="btn-joy-large" class="${(input.joystickSize ?? 'normal') === 'large' ? 'btn-primary' : 'btn-secondary'}">Besar</button>
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Ukuran Tombol</span>
        <div class="setting-seg">
          ${CONTROL_BUTTON_SIZE_ORDER.map((id) => {
            const active = (input.controlButtonSize ?? 'normal') === id;
            return `<button id="btn-ctrl-size-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${CONTROL_BUTTON_SIZES[id].label}</button>`;
          }).join('')}
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Tata Letak Kontrol</span>
        <div class="setting-seg">
          <button id="btn-hand-right" class="${handedness === 'right' ? 'btn-primary' : 'btn-secondary'}">Tangan Kanan</button>
          <button id="btn-hand-left" class="${handedness === 'left' ? 'btn-primary' : 'btn-secondary'}">Tangan Kiri</button>
        </div>
      </div>

      <div class="setting-inline-row">
        <span class="setting-inline-lbl">Getar Haptik</span>
        <div class="setting-seg">
          <button id="btn-haptics-on" class="${(input.hapticsEnabled ?? true) ? 'btn-primary' : 'btn-secondary'}">Aktif</button>
          <button id="btn-haptics-off" class="${!(input.hapticsEnabled ?? true) ? 'btn-primary' : 'btn-secondary'}">Mati</button>
        </div>
      </div>`;

    const aksesBody = `
      ${([['contrast', 'Kontras tinggi', input.highContrast], ['steady', 'Kamera stabil', input.steadyCamera]] as const).map(([key, label, enabled]) =>
        `<div class="setting-inline-row">
          <span class="setting-inline-lbl">${label}</span>
          <button type="button" id="btn-access-${key}" class="${enabled ? 'btn-primary' : 'btn-secondary'}" aria-label="${label}" aria-pressed="${!!enabled}">${enabled ? '✓ Aktif' : 'Mati'}</button>
        </div>`).join('')}
      <p class="setting-hint">Kamera tetap tenang saat membangun dan berlari.</p>
      <details class="access-reset"><summary>Atur ulang aksesibilitas</summary>
        <p>Teks, HUD, ukuran tombol, animasi, getaran, kontras dan kamera stabil kembali ke setelan awal. Progres tetap aman.</p>
        <button id="btn-access-reset" type="button" class="btn-secondary">Kembalikan setelan awal</button>
      </details>`;

    const notifBody = `
      <div class="setting-notif-grid">
        ${NOTIFICATION_CATEGORIES.map((cat) => {
          const on = !notifDisabled.includes(cat.id);
          return `<div class="setting-notif-item" title="${escapeHtml(cat.desc)}">
            <span class="setting-notif-lbl">${escapeHtml(cat.label)}</span>
            <div class="setting-seg">
              <button id="btn-notif-${cat.id}-on" class="${on ? 'btn-primary' : 'btn-secondary'}">Aktif</button>
              <button id="btn-notif-${cat.id}-off" class="${on ? 'btn-secondary' : 'btn-primary'}">Mati</button>
            </div>
          </div>`;
        }).join('')}
      </div>`;

    return `
      <div class="settings-cols-2">
        <div class="settings-col-stack">
          <div class="setting-card">
            <div class="setting-card-head">Identitas Kos &amp; Juragan</div>
            <div class="setting-name-row">
              <input id="inp-kos-name" type="text" maxlength="18" value="${escapeHtml(input.kosName)}" placeholder="Nama kos..." readonly />
              <span class="setting-lock-tag" title="Tingkat kesulitan">${escapeHtml(diffPreset.label)}</span>
            </div>
            <div class="setting-desc">Nama, karakter, dan kesulitan dipilih saat mulai main.</div>
          </div>

          <div class="setting-card">
            <div class="setting-card-head">${input.showDevWeatherControls ? 'Kamera, Grafis &amp; Cuaca' : 'Kamera &amp; Grafis'}</div>
            <div class="setting-grid-2">
              <button id="btn-set-cam" class="btn-secondary">
                Kamera: ${input.cameraMode === 'isometric' ? 'Isometrik' : 'Dekat (3rd Person)'}
              </button>
              <button id="btn-toggle-gfx" class="${activeGfxPreset === 'hemat' ? 'btn-primary' : 'btn-secondary'}">
                Grafis: ${activeGfxInfo.shortLabel}
              </button>
              ${
                input.showDevWeatherControls
                  ? (() => {
                      const sm = getSeasonForDay(input.day ?? 1);
                      // Tombol jam & lampu hanya alat uji dev: memaksa kondisi malam terang.
                      const isNight = Boolean(input.isNightTime);
                      return `
              <button id="btn-toggle-weather" class="${input.weather === 'rain' || input.weather === 'cloudy' ? 'btn-primary' : 'btn-secondary'}">
                Cuaca: ${input.weather === 'rain' ? 'Hujan' : input.weather === 'cloudy' ? 'Mendung' : 'Cerah'}
              </button>
              <button id="btn-toggle-season" class="btn-secondary">
                Musim: ${sm.icon} ${sm.shortLabel}
              </button>
              <button id="btn-dev-night" class="${isNight ? 'btn-primary' : 'btn-secondary'}">
                Jam: ${isNight ? 'Malam' : 'Siang'}
              </button>
              <button id="btn-dev-all-lamps" class="btn-secondary">
                Semua Lampu: ${input.allRoomLampsOn ? 'Nyala' : 'Mati'}
              </button>`;
                    })()
                  : ''
              }
              <button id="btn-photo-mode" class="btn-secondary">Mode Foto</button>
            </div>
            <div class="setting-inline-row">
              <span class="setting-inline-lbl">Preset Grafis</span>
              <div class="setting-seg">
                ${GRAPHICS_PRESET_ORDER.map((pid) => {
                  const active = activeGfxPreset === pid;
                  return `<button id="btn-gfx-preset-${pid}" class="${active ? 'btn-primary' : 'btn-secondary'}">${GRAPHICS_PRESETS[pid].label}</button>`;
                }).join('')}
              </div>
            </div>
            <div class="setting-inline-row">
              <span class="setting-inline-lbl">Batas FPS</span>
              <button id="btn-fps-cap" class="btn-secondary">${input.fpsCapLabel ?? 'Otomatis'}</button>
              <button id="btn-battery-saver" class="${input.batterySaver ? 'btn-primary' : 'btn-secondary'}">
                Hemat Baterai: ${input.batterySaver ? 'Aktif' : 'Mati'}
              </button>
            </div>
            <div class="setting-inline-row">
              <span class="setting-inline-lbl">Efek Cuaca</span>
              <button id="btn-weather-fx" class="${input.weatherFxEnabled ? 'btn-primary' : 'btn-secondary'}">
                ${input.weatherFxEnabled ? 'Tampil' : 'Disembunyikan'}
              </button>
            </div>
          </div>
        </div>

        <div class="settings-col-stack settings-group-stack">
          ${renderSettingGroup(input, 'tampilan', 'Tampilan &amp; Teks', tampilanBody)}
          ${renderSettingGroup(
            input,
            'kontrol',
            'Kontrol &amp; Kamera',
            kontrolBody,
            `${joystickMode === 'fixed' ? 'Tetap' : 'Dinamis'} · ${handedness === 'left' ? 'Kiri' : 'Kanan'}`
          )}
          ${renderSettingGroup(
            input,
            'aksesibilitas',
            'Aksesibilitas',
            aksesBody,
            a11yActive > 0 ? `${a11yActive} aktif` : 'Standar'
          )}
          ${renderSettingGroup(
            input,
            'notifikasi',
            'Jenis Notifikasi',
            notifBody,
            `${notifActive}/${NOTIFICATION_CATEGORIES.length} aktif`
          )}
        </div>
      </div>
      `;
}

function renderSettingsTesTab(): string {
  return `
      <div class="setting-card">
        <div class="setting-card-head">Pilih skenario tes</div>
        <div class="dialog-bubble" style="margin-bottom:10px; font-size:13px;">
          Coba skenario apa saja. Progres tes <b>tidak menimpa save asli</b>.
        </div>
        <div class="setting-grid-2">
          ${TEST_SCENARIOS.map(
            (sc) => `<button id="btn-test-${sc.id}" class="btn-secondary" title="${escapeHtml(sc.desc)}">${sc.label}</button>`
          ).join('')}
        </div>
        <div class="btn-row" style="margin-top:10px;">
          <button id="btn-test-custom" class="btn-secondary">Mode Tes Custom…</button>
        </div>
      </div>
      <div class="setting-card">
        <div class="setting-card-head">Mode Tes Custom</div>
        <div class="dialog-bubble" style="margin-bottom:10px; font-size:13px;">
          Pilih bekal awalmu untuk hari pertama.
        </div>
        <div class="setting-inline-row" style="flex-wrap:wrap; gap:6px;">
          ${TEST_CUSTOM_ROOM_CHOICES.map(
            (r) => `<button id="btn-test-room-${r.id}" class="btn-secondary btn-test-room" data-room-id="${r.id}">${escapeHtml(r.label)}</button>`
          ).join('')}
        </div>
        <div class="setting-grid-2" style="margin-top:10px;">
          <button id="btn-test-opt-money" class="btn-secondary" data-opt="moneyUnlimited">Uang Unlimited: Mati</button>
          <button id="btn-test-opt-furniture" class="btn-secondary" data-opt="furnitureComplete">Furnitur Lengkap: Mati</button>
          <button id="btn-test-opt-staff" class="btn-secondary" data-opt="staffHired">Rekrut Kang Ujang: Mati</button>
          <button id="btn-test-opt-laundry" class="btn-secondary" data-opt="laundryOpen">Buka Laundry: Mati</button>
        </div>
        <div class="btn-row" style="margin-top:10px;">
          <button id="btn-test-custom-start" class="btn-success">Mulai Mode Tes Custom</button>
        </div>
      </div>
      `;
}

function renderSettingsSaveTab(input: SettingsContentInput): string {
    return `
      <div class="settings-cols-2 settings-save-cols">
        <div class="setting-card">
          <div class="setting-card-head">Simpan manual</div>
          <div class="settings-current">
            <strong>Autosave · ${escapeHtml(input.kosName)}${input.day ? ` · Hari ${input.day}` : ''}</strong>
            <span>Mulai Baru akan menyalin progres lama ke slot kosong pertama.</span>
          </div>
          <div class="setting-slot-list">
            ${[1, 2, 3]
              .map((i) => {
                const slot = input.saveSlots?.[i - 1] ?? null;
                const title = slot?.note ? slot.note : `Slot ${i}`;
                const savedLabel = slot && slot.savedAt > 0
                  ? new Date(slot.savedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                  : '';
                const metaHtml = slot
                  ? `<span class="setting-slot-summary">${escapeHtml(slot.kosName)} · Hari ${slot.day} · ★${slot.rating.toFixed(1)}</span>` +
                    (savedLabel ? `<span class="setting-slot-time">${escapeHtml(savedLabel)}</span>` : '')
                  : '<span class="setting-slot-summary setting-slot-summary-empty">Kosong</span>';
                return `<div class="setting-slot-row ${slot ? 'setting-slot-filled' : 'setting-slot-empty'}">
                  <div class="setting-slot-head">
                    <div class="setting-slot-badge" aria-hidden="true">${i}</div>
                    <div class="setting-slot-info">
                      <span class="setting-slot-title">${escapeHtml(title)}</span>
                      <span class="setting-slot-meta">${metaHtml}</span>
                    </div>
                  </div>
                  <div class="setting-slot-actions">
                    ${slot ? `<button id="btn-slot-load-${i}" class="btn-secondary">Muat</button>` : ''}
                    <button id="btn-slot-save-${i}" class="btn-primary">Simpan</button>
                    ${slot ? `<button id="btn-slot-delete-${i}" class="btn-danger" aria-label="Hapus Slot ${i}">Hapus</button>` : ''}
                  </div>
                </div>`;
              })
              .join('')}
          </div>
        </div>

        <div class="settings-col-stack">
          <div class="setting-card">
            <div class="setting-card-head">Panduan${input.showErrorLog ? ' &amp; laporan bug' : ''}</div>
            <div class="setting-grid-2">
              <button id="btn-open-help" class="btn-secondary">Panduan Main</button>
              <button id="btn-replay-tour" class="btn-primary">Tur HUD</button>
              ${input.showErrorLog ? `<button id="btn-copy-error-log" class="btn-secondary">Log Error (${input.errorLogCount ?? 0})</button>` : ''}
            </div>
          </div>

          <div class="setting-card">
            <div class="setting-card-head">Cabang Baru (#${input.branchCount}) &amp; Reset</div>
            ${input.prestigeNote ? `<p class="setting-hint">${escapeHtml(input.prestigeNote)}</p>` : ''}
            <div class="setting-grid-2">
              <button id="btn-prestige-branch" class="${(input.prestigeReady ?? (input.hasLandUpgrade && input.rating >= 4.8)) ? 'btn-success' : 'btn-secondary'}">
                ${(input.prestigeReady ?? (input.hasLandUpgrade && input.rating >= 4.8)) ? `Buka Cabang #${input.branchCount + 1}` : 'Cabang Baru (Ending, Blok B & ★4.8)'}
              </button>
              <button id="btn-reset-in-menu" class="btn-danger">Reset ke Hari 1</button>
            </div>
          </div>
        </div>
      </div>
      `;
}


