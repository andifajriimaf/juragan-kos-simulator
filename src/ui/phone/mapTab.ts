import { escapeHtml } from '../html.ts';
import { activePin, pinTarget } from '../../game/core/questAgenda.ts';
// Layar aplikasi Peta Kos di HP Juragan: header hijau "Peta Kos" dengan
// subjudul jumlah kamar terisi/total, denah krem lembut berisi grid kamar
// bernomor berwarna status + penanda posisi pemain, lalu legenda kecil di
// bawah denah. Ketuk kotak kamar untuk membuka Kamar Kos di kamar itu.

import type { GameState } from '../../types.ts';
import { buildFastTravelSpots, buildKosMap, KOS_MAP_STATUS_LABELS, type KosMapPlayerPos } from '../../game/core/kosMap.ts';

export interface MapTabView {
  playerPos?: KosMapPlayerPos | null;
}

function playerPinHtml(xRatio: number): string {
  const pct = Math.round(Math.max(5, Math.min(95, xRatio * 100)));
  return `<span class="map-player-pin" data-map-player style="left:${pct}%" aria-label="Posisi kamu sekarang"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" aria-hidden="true"><path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10Z" fill="#0f766e"/><circle cx="12" cy="11" r="2.1" fill="#ffffff"/></svg><span class="map-player-lbl">Kamu</span></span>`;
}

/** HTML layar Peta Kos di HP Juragan. */
export function renderMapTab(st: GameState, view?: MapTabView): string {
  const pin = activePin(st);
  const target = pin ? pinTarget(st) : null;
  const targetRoom = pin?.room !== undefined ? st.rooms.find(r => r.id === pin.room) : undefined;
  const map = buildKosMap(st, view?.playerPos ?? null);
  const sections = map.floors
    .map((floor) => {
      const hasPlayer =
        map.player.area === 'block' && map.player.block === floor.block && map.player.floor === floor.floor;
      const roomsHtml = floor.rooms
        .map((room) => {
          const label = KOS_MAP_STATUS_LABELS[room.status].toLowerCase();
          return `<button type="button" class="map-room ${room.status}" data-map-room="${room.id}" aria-label="Kamar ${room.id}: ${label}${pin?.room === room.id ? ' · Target aktif' : ''}"><span class="map-room-num">${pin?.room === room.id ? "📌 " : ""}${room.id}</span></button>`;
        })
        .join('');
      return `
        <section class="map-floor${hasPlayer ? ' has-player' : ''}" data-map-floor="${floor.block}-${floor.floor}" aria-label="Blok ${floor.block} lantai ${floor.floor}">
          <div class="map-floor-head">
            <span class="map-floor-title">Blok ${floor.block} · Lantai ${floor.floor}</span>
            <span class="map-floor-meta">${floor.occupiedCount}/${floor.rooms.length} terisi</span>
          </div>
          <div class="map-room-grid">${roomsHtml}</div>
          <div class="map-corridor">${hasPlayer ? playerPinHtml(map.player.xRatio) : ''}</div>
        </section>`;
    })
    .join('');
  const yardHasPlayer = map.player.area === 'yard';
  // Jalur penanda di pita halaman ditempatkan di kanan label supaya tidak menimpa tulisan.
  const yardClamped = Math.max(0, Math.min(1, (map.player.xRatio - 0.22) / 0.72));
  const yardPinRatio = 0.18 + yardClamped * 0.64;
  const fastTravelSpots = buildFastTravelSpots(st);
  const fastTravelHtml = fastTravelSpots
    .map(
      (spot) =>
        `<button type="button" class="map-ft-btn${spot.unlocked ? '' : ' locked'}" data-fast-travel="${spot.id}"${spot.unlocked ? '' : ` disabled title="${spot.lockReason ?? 'Terkunci'}"`} aria-label="Lompat cepat ke ${spot.label}">${spot.id === 'gerbang' && pin?.gate ? '📌 ' : ''}${spot.label}</button>`
    )
    .join('');
  return `
      <div class="phone-app-header map-header">
        <div class="phone-header-copy">
          <div>
            <div class="wa-chat-name">Peta Kos</div>
            <div class="wa-chat-sub">${map.occupiedCount}/${map.totalCount} kamar terisi</div>
          </div>
        </div>
      </div>
      <div class="phone-scroll-body phone-clean-body map-body">
        ${pin ? `<button class="hp-card" data-app="tugas">📌 ${escapeHtml(pin.hint)}${targetRoom ? ` · Lantai ${targetRoom.floor}` : target ? ` · ${escapeHtml(target.label)}` : ''}</button>` : ""}
        <div class="map-canvas" data-map-key="${map.key}">
          <div class="map-floor-list">${sections}</div>
          <div class="map-yard${yardHasPlayer ? ' has-player' : ''}">
            <span class="map-yard-label">${target && !targetRoom && !pin?.gate ? '📌 ' : ''}Halaman &amp; Teras</span>
            ${yardHasPlayer ? `<span class="map-yard-track">${playerPinHtml(yardPinRatio)}</span>` : ''}
          </div>
        </div>
        <div class="map-fast-travel" aria-label="Lompat cepat ke lokasi penting">
          <div class="map-ft-title">Lompat Cepat</div>
          <div class="map-ft-grid">${fastTravelHtml}</div>
        </div>
        <div class="map-legend" aria-label="Legenda status kamar">
          <span class="map-legend-item"><span class="map-legend-dot occupied" aria-hidden="true"></span>Terisi</span>
          <span class="map-legend-item"><span class="map-legend-dot empty" aria-hidden="true"></span>Kosong</span>
          <span class="map-legend-item"><span class="map-legend-dot due" aria-hidden="true"></span>Jatuh Tempo</span>
          <span class="map-legend-item"><span class="map-legend-player" aria-hidden="true"></span>Kamu</span>
        </div>
        <div class="map-hint">Ketuk kamar bernomor untuk buka Kamar Kos</div>
      </div>
    `;
}
