import { escapeHtml } from '../html.ts';
import { TEST_SCENARIOS } from '../../game/testScenarios.ts';
import { TEXT_SPEED_ORDER, TEXT_SPEEDS, type TextSpeedId } from './textSpeed.ts';
import { TEXT_SCALE_ORDER, TEXT_SCALES, type TextScaleId } from './textScale.ts';
import { DIFFICULTY_ORDER, DIFFICULTY_PRESETS, type DifficultyId } from '../../game/core/difficulty.ts';
import type { MotionPreference } from './motionPref.ts';

export type SettingsTab = 'audio' | 'kos' | 'save' | 'tes';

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
  audio: { master: number; sfx: number; bgm: number; muted: boolean };
  kosName: string;
  cameraMode: string;
  graphicsLite: boolean;
  weather?: string;
  branchCount: number;
  rating: number;
  hasLandUpgrade: boolean;
  /** Isi 3 slot save (null = kosong). Opsional agar kompatibel dengan pemanggil lama. */
  saveSlots?: (SettingsSaveSlotInfo | null)[];
  /** Kecepatan efek ketik dialog. Opsional agar kompatibel dengan pemanggil lama. */
  textSpeed?: TextSpeedId;
  /** Skala ukuran teks UI (Kecil / Normal / Besar). */
  textScale?: TextScaleId;
  /** Preset kesulitan aktif (berlaku untuk game baru / reset). */
  difficulty?: DifficultyId;
  /** Preferensi animasi UI: ikut setelan HP atau dikurangi. */
  motion?: MotionPreference;
  /** Jumlah catatan error runtime yang tersimpan lokal. */
  errorLogCount?: number;
  /** Tombol Log Error hanya tampil di build dev (untuk laporan bug pengembang). */
  showErrorLog?: boolean;
}

/** Tabs and body of the settings modal. Pure: every value comes from the input. */
export function renderSettingsModalHtml(input: SettingsContentInput): string {
  const { activeTab, audio: s } = input;

  const tabsHtml = `
      <div class="settings-tabs">
        <button class="settings-tab ${activeTab === 'audio' ? 'active' : ''}" data-set-tab="audio">Audio</button>
        <button class="settings-tab ${activeTab === 'kos' ? 'active' : ''}" data-set-tab="kos">Kos &amp; Kamera</button>
        <button class="settings-tab ${activeTab === 'save' ? 'active' : ''}" data-set-tab="save">Save &amp; Panduan</button>
        <button class="settings-tab ${activeTab === 'tes' ? 'active' : ''}" data-set-tab="tes">Mode Tes</button>
      </div>
    `;

  let bodyHtml = '';
  if (activeTab === 'audio') {
    bodyHtml = renderSettingsAudioTab(input);
  } else if (activeTab === 'kos') {
    bodyHtml = renderSettingsKosTab(input);
  } else if (activeTab === 'save') {
    bodyHtml = renderSettingsSaveTab(input);
  } else {
    bodyHtml = renderSettingsTesTab(input);

  }

  return `
    <div class="settings-shell">
      ${tabsHtml}
      <div class="settings-stage">${bodyHtml}</div>
      <div class="settings-footer">
        <button type="button" id="btn-settings-done" class="settings-done-btn">Simpan dan Kembali</button>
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
            <div class="setting-top">
              <span>Volume Utama (Master)</span>
              <span id="lbl-vol-master">${Math.round(s.master * 100)}%</span>
            </div>
            <input id="rng-master" type="range" min="0" max="100" value="${Math.round(s.master * 100)}" />
          </div>
          <div class="setting-row">
            <div class="setting-top">
              <span>Efek Suara (SFX)</span>
              <span id="lbl-vol-sfx">${Math.round(s.sfx * 100)}%</span>
            </div>
            <input id="rng-sfx" type="range" min="0" max="100" value="${Math.round(s.sfx * 100)}" />
          </div>
          <div class="setting-row">
            <div class="setting-top">
              <span>Musik Latar Santai (BGM)</span>
              <span id="lbl-vol-bgm">${Math.round(s.bgm * 100)}%</span>
            </div>
            <input id="rng-bgm" type="range" min="0" max="100" value="${Math.round(s.bgm * 100)}" />
          </div>
        </div>
        <div class="setting-card">
          <div class="setting-card-head">Kontrol Cepat Audio</div>
          <div class="setting-desc" style="margin-bottom:10px;">Atur bisu atau uji bunyi efek suara kos secara langsung tanpa menutup menu.</div>
          <div class="btn-row settings-audio-actions">
            <button id="btn-toggle-mute" class="${s.muted ? 'btn-danger' : 'btn-secondary'}">
              ${s.muted ? 'Suara: MATI (Klik Nyalakan)' : 'Suara: NYALA (Klik Bisu)'}
            </button>
            <button id="btn-test-sfx" class="btn-success">Tes Suara</button>
          </div>
        </div>
      </div>
      `;
}

function renderSettingsKosTab(input: SettingsContentInput): string {
    return `
      <div class="settings-cols-2">
        <div class="settings-col-stack">
          <div class="setting-card">
            <div class="setting-card-head">Identitas Kos &amp; Juragan</div>
            <div class="setting-name-row">
              <input id="inp-kos-name" type="text" maxlength="18" value="${escapeHtml(input.kosName)}" placeholder="Nama kos..." readonly />
              <button id="btn-edit-char" class="btn-secondary">Ubah Karakter</button>
            </div>
            <div class="setting-desc">Nama kos ditetapkan sekali di awal permainan dan tidak bisa diubah lagi di sini.</div>
          </div>

          <div class="setting-card">
            <div class="setting-card-head">Kamera, Grafis &amp; Cuaca</div>
            <div class="setting-grid-2">
              <button id="btn-set-cam" class="btn-secondary">
                Kamera: ${input.cameraMode === 'isometric' ? 'Diorama Isometrik' : 'Third-Person Dekat'}
              </button>
              <button id="btn-toggle-gfx" class="${input.graphicsLite ? 'btn-primary' : 'btn-secondary'}">
                Grafis: ${input.graphicsLite ? 'Ringan (Hemat HP)' : 'Standar (Penuh)'}
              </button>
              <button id="btn-toggle-weather" class="${input.weather === 'rain' || input.weather === 'snow' ? 'btn-primary' : 'btn-secondary'}">
                Cuaca: ${input.weather === 'rain' ? 'Hujan Deras' : input.weather === 'snow' ? 'Musim Salju' : 'Cerah'}
              </button>
              <button id="btn-photo-mode" class="btn-secondary">Mode Foto Estetik</button>
            </div>
          </div>
        </div>

        <div class="setting-card">
          <div class="setting-card-head">Teks &amp; Kesulitan</div>

          <div class="setting-inline-row">
            <span class="setting-inline-lbl">Kecepatan Teks</span>
            <div class="setting-seg">
              ${TEXT_SPEED_ORDER.map((id) => {
                const active = (input.textSpeed ?? 'cepat') === id;
                return `<button id="btn-text-speed-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${TEXT_SPEEDS[id].label}</button>`;
              }).join('')}
            </div>
          </div>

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
            <span class="setting-inline-lbl">Animasi UI</span>
            <div class="setting-seg">
              <button id="btn-motion-auto" class="${(input.motion ?? 'auto') === 'auto' ? 'btn-primary' : 'btn-secondary'}">Ikut HP</button>
              <button id="btn-motion-reduce" class="${(input.motion ?? 'auto') === 'reduce' ? 'btn-primary' : 'btn-secondary'}">Kurangi</button>
            </div>
          </div>
          <div class="setting-hint">"Kurangi" mematikan transisi &amp; animasi menu/HUD tanpa mengubah setelan HP. Gerak 3D karakter tetap wajar.</div>

          <div class="setting-inline-row">
            <span class="setting-inline-lbl">Kesulitan <span class="setting-lock-tag">Terkunci</span></span>
            <div class="setting-seg setting-seg-locked">
              ${DIFFICULTY_ORDER.map((id) => {
                const active = (input.difficulty ?? 'normal') === id;
                return `<button id="btn-difficulty-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}" disabled aria-disabled="true">${DIFFICULTY_PRESETS[id].label}</button>`;
              }).join('')}
            </div>
          </div>
          <div class="setting-hint">${escapeHtml(DIFFICULTY_PRESETS[input.difficulty ?? 'normal'].desc)} Hanya bisa dipilih saat awal main baru.</div>
        </div>
      </div>
      `;
}

function renderSettingsSaveTab(input: SettingsContentInput): string {
    return `
      <div class="settings-cols-2">
        <div class="setting-card">
          <div class="setting-card-head">Slot Save Manual (3 Slot)</div>
          <div class="setting-slot-list">
            ${[1, 2, 3]
              .map((i) => {
                const slot = input.saveSlots?.[i - 1] ?? null;
                const title = slot?.note ? slot.note : `Slot ${i}`;
                const savedLabel = slot && slot.savedAt > 0
                  ? new Date(slot.savedAt).toLocaleString('id-ID', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
                  : '';
                const metaHtml = slot
                  ? `<span class="setting-slot-chip">🏠 ${escapeHtml(slot.kosName)}</span>` +
                    `<span class="setting-slot-chip">📅 Hari ${slot.day}</span>` +
                    `<span class="setting-slot-chip">★ ${slot.rating.toFixed(2)}</span>` +
                    (savedLabel ? `<span class="setting-slot-chip">🕐 ${escapeHtml(savedLabel)}</span>` : '')
                  : '<span class="setting-slot-chip setting-slot-chip-empty">Belum ada save</span>';
                return `<div class="setting-slot-row ${slot ? 'setting-slot-filled' : 'setting-slot-empty'}">
                  <div class="setting-slot-badge" aria-hidden="true">${i}</div>
                  <div class="setting-slot-info">
                    <span class="setting-slot-title">${escapeHtml(title)}</span>
                    <span class="setting-slot-meta">${metaHtml}</span>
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
            <div class="setting-card-head">Panduan &amp; Laporan Bug</div>
            <div class="setting-grid-3">
              <button id="btn-open-help" class="btn-secondary">Panduan Main</button>
              <button id="btn-replay-tour" class="btn-primary">Tur HUD</button>
              ${input.showErrorLog ? `<button id="btn-copy-error-log" class="btn-secondary">Log Error (${input.errorLogCount ?? 0})</button>` : ''}
            </div>
          </div>

          <div class="setting-card">
            <div class="setting-card-head">Cabang Baru (Cabang #${input.branchCount}) &amp; Reset</div>
            <div class="setting-grid-2">
              <button id="btn-prestige-branch" class="${input.hasLandUpgrade && input.rating >= 4.8 ? 'btn-success' : 'btn-secondary'}">
                ${input.hasLandUpgrade && input.rating >= 4.8 ? `Buka Cabang #${input.branchCount + 1} (+25% Sewa!)` : 'Cabang Baru (Blok B & ★4.8)'}
              </button>
              <button id="btn-reset-in-menu" class="btn-danger">Reset Game ke Hari 1</button>
            </div>
          </div>
        </div>
      </div>
      `;
}

function renderSettingsTesTab(_input: SettingsContentInput): string {
    const scenarioBtns = TEST_SCENARIOS.map(
      (s) => `
          <button type="button" class="btn-primary test-scenario-btn" data-test-scenario="${s.id}" style="text-align:left;">
            ${escapeHtml(s.label)}
            <span style="display:block;font-size:11px;font-weight:600;opacity:0.85;">${escapeHtml(s.desc)}</span>
          </button>`,
    ).join('');
    return `
        <div class="shop-section-title">Mode Tes / Sandbox</div>
        <div class="dialog-bubble" style="margin-bottom:10px; font-size:13px;">
          Pilih titik mulai pengujian — semua skenario mulai dari <b>Hari 1</b> (pindah skenario selalu mereset).
          Uang selalu Rp50jt di Mode Tes.
        </div>
        <div class="btn-row" style="display:flex;flex-direction:column;gap:8px;">
          ${scenarioBtns}
        </div>
      `;
}

