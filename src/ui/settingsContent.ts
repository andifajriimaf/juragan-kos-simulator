import { escapeHtml } from './html.ts';
import { TEXT_SPEED_ORDER, TEXT_SPEEDS, type TextSpeedId } from './textSpeed.ts';
import { TEXT_SCALE_ORDER, TEXT_SCALES, type TextScaleId } from './textScale.ts';
import { DIFFICULTY_ORDER, DIFFICULTY_PRESETS, type DifficultyId } from '../game/difficulty.ts';

export type SettingsTab = 'audio' | 'kos' | 'save' | 'tes';

export interface SettingsSaveSlotInfo {
  index: number;
  kosName: string;
  day: number;
  rating: number;
  savedAt: number;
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
    bodyHtml = `
        <div class="shop-section-title">Volume &amp; Suara</div>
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
        <div class="btn-row">
          <button id="btn-toggle-mute" class="${s.muted ? 'btn-danger' : 'btn-secondary'}">
            ${s.muted ? 'Suara: MATI (Klik Nyalakan)' : 'Suara: NYALA (Klik Bisu)'}
          </button>
          <button id="btn-test-sfx" class="btn-success">Tes Suara</button>
        </div>
      `;
  } else if (activeTab === 'kos') {
    bodyHtml = `
        <div class="shop-section-title">Identitas Kos &amp; Karakter</div>
        <div class="setting-row" style="margin-bottom:8px;">
          <div class="setting-top"><span>Nama Kos (Papan Depan &amp; Fasad)</span></div>
          <div style="display:flex; gap:8px; margin-top:6px;">
            <input id="inp-kos-name" type="text" maxlength="18" value="${escapeHtml(input.kosName)}" style="flex:1; padding:8px 10px; border-radius:8px; border:1px solid #d6d3d1; font-weight:600;" />
            <button id="btn-save-kos-name" class="btn-primary">Simpan</button>
          </div>
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button id="btn-edit-char" class="btn-primary">Ubah Karakter Juragan</button>
        </div>

        <div class="shop-section-title">Tampilan Kamera, Grafis &amp; Cuaca</div>
        <div class="btn-row">
          <button id="btn-set-cam" class="btn-secondary">
            Kamera: ${input.cameraMode === 'isometric' ? 'Diorama Isometrik' : 'Third-Person Dekat'}
          </button>
          <button id="btn-toggle-gfx" class="${input.graphicsLite ? 'btn-primary' : 'btn-secondary'}">
            Grafis: ${input.graphicsLite ? 'Ringan (Hemat HP/Android)' : 'Standar (Penuh)'}
          </button>
        </div>
        <div class="btn-row" style="margin-top:8px;">
          <button id="btn-toggle-weather" class="${input.weather === 'rain' || input.weather === 'snow' ? 'btn-primary' : 'btn-secondary'}">
            Cuaca: ${input.weather === 'rain' ? 'Hujan Deras (Ganti Salju)' : input.weather === 'snow' ? 'Musim Salju (Ganti Cerah)' : 'Cerah (Tes Hujan/Salju)'}
          </button>
          <button id="btn-photo-mode" class="btn-secondary">Mode Foto Estetik</button>
        </div>

        <div class="shop-section-title">Kecepatan Teks Dialog</div>
        <div class="btn-row" style="margin-bottom:10px;">
          ${TEXT_SPEED_ORDER.map((id) => {
            const active = (input.textSpeed ?? 'cepat') === id;
            return `<button id="btn-text-speed-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${TEXT_SPEEDS[id].label}</button>`;
          }).join('')}
        </div>

        <div class="shop-section-title">Ukuran Teks (Aksesibilitas)</div>
        <div class="btn-row" style="margin-bottom:10px;">
          ${TEXT_SCALE_ORDER.map((id) => {
            const active = (input.textScale ?? 'normal') === id;
            return `<button id="btn-text-scale-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${TEXT_SCALES[id].label}</button>`;
          }).join('')}
        </div>

        <div class="shop-section-title">Kesulitan (untuk Game Baru)</div>
        <div class="btn-row" style="margin-bottom:6px;">
          ${DIFFICULTY_ORDER.map((id) => {
            const active = (input.difficulty ?? 'normal') === id;
            return `<button id="btn-difficulty-${id}" class="${active ? 'btn-primary' : 'btn-secondary'}">${DIFFICULTY_PRESETS[id].label}</button>`;
          }).join('')}
        </div>
        <div class="dialog-bubble" style="margin-bottom:10px;font-size:12px;">
          ${escapeHtml(DIFFICULTY_PRESETS[input.difficulty ?? 'normal'].desc)} Berlaku saat mulai main baru / reset.
        </div>
      `;
  } else if (activeTab === 'save') {
    bodyHtml = `
        <div class="shop-section-title">Panduan Bermain</div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button id="btn-open-help" class="btn-secondary">Panduan Main</button>
          <button id="btn-replay-tour" class="btn-primary">Tur Panduan HUD (4 Langkah)</button>
        </div>

        <div class="shop-section-title">Backup &amp; Data Save</div>
        <div class="btn-row" style="margin-bottom:6px;">
          <button id="btn-download-save-json" class="btn-primary">Unduh File Save (.json)</button>
          <button id="btn-upload-save-json" class="btn-secondary">Muat File (.json)</button>
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button id="btn-export-save" class="btn-secondary">Salin Teks Save</button>
          <button id="btn-import-save" class="btn-secondary">Tempel Teks Save</button>
        </div>

        <div class="shop-section-title">Slot Save Manual (3 Slot)</div>
        <div class="btn-row" style="margin-bottom:10px;">
          ${[1, 2, 3]
            .map((i) => {
              const slot = input.saveSlots?.[i - 1] ?? null;
              const label = slot
                ? `${slot.kosName} · Hari ${slot.day} · ★${slot.rating.toFixed(2)}`
                : 'Kosong';
              return `<button id="btn-slot-load-${i}" class="btn-secondary" style="text-align:left;flex-direction:column;align-items:flex-start;gap:2px;" ${slot ? '' : 'disabled'}>
                <span style="font-weight:800;">Slot ${i}: ${escapeHtml(label)}</span>
                <span style="font-size:10.5px;opacity:0.75;">Ketuk untuk memuat</span>
              </button>`;
            })
            .join('')}
        </div>
        <div class="btn-row" style="margin-bottom:10px;">
          ${[1, 2, 3]
            .map((i) => `<button id="btn-slot-save-${i}" class="btn-primary">Simpan ke Slot ${i}</button>`)
            .join('')}
        </div>

        <div class="shop-section-title">Cabang Baru (Prestige · Cabang #${input.branchCount})</div>
        <div class="btn-row" style="margin-bottom:10px;">
          <button id="btn-prestige-branch" class="${input.hasLandUpgrade && input.rating >= 4.8 ? 'btn-success' : 'btn-secondary'}">
            ${input.hasLandUpgrade && input.rating >= 4.8 ? `Buka Cabang #${input.branchCount + 1} (+25% Sewa Permanen!)` : 'Buka Cabang Baru (Syarat: Blok B & Rating 4.8)'}
          </button>
        </div>

        <div class="shop-section-title">Zona Bahaya</div>
        <div class="btn-row">
          <button id="btn-reset-in-menu" class="btn-danger">Reset Game ke Hari 1</button>
        </div>
      `;
  } else {
    bodyHtml = `
        <div class="shop-section-title">Mode Tes / Sandbox</div>
        <div class="dialog-bubble" style="margin-bottom:10px; font-size:13px;">
          Buka instan semua upgrade (Fasad Mewah, Taman Air Mancur, Lantai 2, Blok B &amp; Lantai 2 Blok B, furnitur lengkap, saldo Rp 50jt, &amp; Rating 5.0) untuk mengetes fitur game dengan cepat.
        </div>
        <div class="btn-row">
          <button id="btn-unlock-all" class="btn-success">Mode Tes: Buka Semua Fitur</button>
        </div>
      `;
  }

  return `${tabsHtml}${bodyHtml}`;
}
