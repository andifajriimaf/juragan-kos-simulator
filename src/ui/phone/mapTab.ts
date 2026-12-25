import { escapeHtml } from '../html.ts';
import { activePin, pinTarget } from '../../game/core/questAgenda.ts';
// Layar aplikasi Peta Kos di HP Juragan: satu pemandangan kampung utuh bergaya
// Harvest Moon (halaman kos menyatu dengan bangunan, jalan, pasar, kebun, dan
// danau) dengan jendela kamar menempel di fasad blok, pin lokasi interaktif,
// penanda "Kamu" yang mengikuti zona/kamar aktif, kartu aksi ringkas, dan
// legenda status kamar di bagian bawah.

import type { GameState } from '../../types.ts';
import {
  buildFastTravelSpots,
  buildKosMap,
  KOS_MAP_STATUS_LABELS,
  type FastTravelSpot,
  type FastTravelTargetId,
  type KosMapFloor,
  type KosMapPlayerPos,
} from '../../game/core/kosMap.ts';
import { renderMapIllustration } from './mapIllustration.ts';
import {
  isMapPinId,
  MAP_FLOOR_RECTS,
  MAP_PIN_POINTS,
  MAP_YARD_RECT,
  type MapFloorKey,
  type MapFloorRect,
  type MapPinId,
  type MapPoint,
  type MapZoneId,
} from './mapLayout.ts';

export interface MapTabView {
  playerPos?: KosMapPlayerPos | null;
  /** Zona dunia yang sedang aktif; dipakai agar penanda "Kamu" tepat di zonanya. */
  zone?: MapZoneId;
  /** True saat pemain berada di dalam Rumah Juragan (rumah seberang, samping Warung Bu Dewi). */
  ownerRoom?: boolean;
  /** Pin yang sedang dipilih untuk menampilkan kartu aksi ringkas. */
  selectedPin?: MapPinId | null;
}

const SPOT_ICONS: Readonly<Record<FastTravelTargetId, string>> = {
  gerbang: '🚪',
  lahan_kiri: '🌳',
  pasar: '🏪',
  laundry: '🧺',
  warung_pecel: '🍜',
};

const SPOT_DESCRIPTIONS: Readonly<Record<FastTravelTargetId, string>> = {
  gerbang: 'Pintu depan kos & titik ambil paket',
  lahan_kiri: 'Kebun, kolam pancing, & panen',
  pasar: 'Belanja kebutuhan tanpa ongkir',
  laundry: 'Usaha laundry kiloan Blok B',
  warung_pecel: 'Warung pecel Bu Dewi',
};

function playerPinHtml(xRatio: number): string {
  const pct = Math.round(Math.max(5, Math.min(95, xRatio * 100)));
  return `<span class="map-player-pin" data-map-player style="left:${pct}%" aria-label="Posisi kamu sekarang"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" aria-hidden="true"><path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10Z" fill="#0f766e"/><circle cx="12" cy="11" r="2.1" fill="#ffffff"/></svg><span class="map-player-lbl">Kamu</span></span>`;
}

function zonePlayerPinHtml(point: MapPoint): string {
  return `<span class="map-player-pin map-player-pin--zone" data-map-player style="left:${point.left}%;top:${point.top}%" aria-label="Posisi kamu sekarang"><svg viewBox="0 0 24 24" width="11" height="11" fill="none" aria-hidden="true"><path d="M12 21s6-5.1 6-10a6 6 0 1 0-12 0c0 4.9 6 10 6 10Z" fill="#0f766e"/><circle cx="12" cy="11" r="2.1" fill="#ffffff"/></svg><span class="map-player-lbl">Kamu</span></span>`;
}

function floorRect(block: KosMapFloor['block'], floor: KosMapFloor['floor']): MapFloorRect {
  const key: MapFloorKey = `${block}-${floor}`;
  return MAP_FLOOR_RECTS[key];
}

/** Baris jendela kamar yang menempel di fasad Blok A/B. */
function renderFloorHtml(
  floor: KosMapFloor,
  hasPlayer: boolean,
  playerRatio: number,
  pinnedRoomId: number | undefined
): string {
  const rect = floorRect(floor.block, floor.floor);
  const roomsHtml = floor.rooms
    .map((room) => {
      const label = KOS_MAP_STATUS_LABELS[room.status].toLowerCase();
      return `<button type="button" class="map-room ${room.status}" data-map-room="${room.id}" aria-label="Kamar ${room.id}: ${label}${pinnedRoomId === room.id ? ' · Target aktif' : ''}"><span class="map-room-num">${pinnedRoomId === room.id ? '📌 ' : ''}${room.id}</span></button>`;
    })
    .join('');
  return `
        <section class="map-floor${hasPlayer ? ' has-player' : ''}" data-map-floor="${floor.block}-${floor.floor}" style="left:${rect.left}%;top:${rect.top}%;width:${rect.width}%" aria-label="Blok ${floor.block} lantai ${floor.floor}">
          <div class="map-floor-head">
            <span class="map-floor-title">Blok ${floor.block} · Lt.${floor.floor}</span>
            <span class="map-floor-meta">${floor.occupiedCount}/${floor.rooms.length}</span>
          </div>
          <div class="map-room-grid">${roomsHtml}</div>
          <div class="map-corridor">${hasPlayer ? playerPinHtml(playerRatio) : ''}</div>
        </section>`;
}

function renderFastPinHtml(
  spot: FastTravelSpot,
  selectedPin: MapPinId | null,
  agendaAtGate: boolean
): string {
  const point = MAP_PIN_POINTS[spot.id];
  const locked = !spot.unlocked;
  const selected = selectedPin === spot.id;
  const icon = SPOT_ICONS[spot.id];
  const agendaMark = spot.id === 'gerbang' && agendaAtGate ? '<span class="map-pin-agenda" aria-hidden="true">📌</span>' : '';
  const lockMark = locked ? '<span class="map-pin-lock" aria-hidden="true">🔒</span>' : '';
  const lockReason = spot.lockReason ?? 'Terkunci';
  const ariaLabel = locked
    ? `Lompat cepat ke ${spot.label} (terkunci: ${lockReason})`
    : `Lompat cepat ke ${spot.label}`;
  const disabledAttr = locked ? ` disabled aria-disabled="true" title="${escapeHtml(lockReason)}"` : '';
  return `<button type="button" class="map-pin map-pin--${spot.id}${selected ? ' selected' : ''}${locked ? ' locked' : ''}" data-map-pin="${spot.id}" data-fast-travel="${spot.id}" style="left:${point.left}%;top:${point.top}%" aria-pressed="${selected}" aria-label="${escapeHtml(ariaLabel)}"${disabledAttr}><span class="map-pin-badge" aria-hidden="true">${icon}${lockMark}${agendaMark}</span><span class="map-pin-name">${escapeHtml(spot.label)}</span></button>`;
}

function renderOwnerPinHtml(selectedPin: MapPinId | null, ownerRoom: boolean): string {
  const point = MAP_PIN_POINTS.rumah_juragan;
  const selected = selectedPin === 'rumah_juragan';
  const hereNote = ownerRoom ? ', kamu di sini' : '';
  return `<button type="button" class="map-pin map-pin--rumah_juragan${selected ? ' selected' : ''}" data-map-pin="rumah_juragan" style="left:${point.left}%;top:${point.top}%" aria-pressed="${selected}" aria-label="Rumah Juragan, rumah seberang samping Warung Bu Dewi${hereNote}"><span class="map-pin-badge" aria-hidden="true">🏡</span><span class="map-pin-name">Rumah Juragan</span></button>`;
}

/** Papan nama kompleks kos di atas pemandangan (membuka daftar Kamar Kos). */
function renderComplexSignHtml(selected: boolean, occupied: number, total: number): string {
  const point = MAP_PIN_POINTS.kompleks;
  return `<button type="button" class="map-sign${selected ? ' selected' : ''}" data-map-pin="kompleks" style="left:${point.left}%;top:${point.top}%" aria-pressed="${selected}" aria-label="Kompleks Kos: ${occupied} dari ${total} kamar terisi"><span aria-hidden="true">🏘️</span> Kompleks Kos</button>`;
}

function renderTooltipCard(title: string, subtitle: string, actionHtml: string): string {
  return `<div class="map-tooltip" role="status">
    <div class="map-tooltip-copy">
      <strong class="map-tooltip-title">${escapeHtml(title)}</strong>
      <span class="map-tooltip-sub">${escapeHtml(subtitle)}</span>
    </div>
    <div class="map-tooltip-actions">
      ${actionHtml}
      <button type="button" class="map-tooltip-close" data-map-pin-close aria-label="Tutup info lokasi">×</button>
    </div>
  </div>`;
}

function renderTooltipHtml(
  selectedPin: MapPinId | null,
  selectedSpot: FastTravelSpot | undefined,
  map: ReturnType<typeof buildKosMap>,
  ownerRoom: boolean
): string {
  if (!selectedPin) {
    return '<div class="map-hint">Ketuk pin lokasi untuk lompat cepat · nomor kamar untuk detail</div>';
  }
  if (selectedSpot) {
    const unlocked = selectedSpot.unlocked;
    const subtitle = unlocked ? SPOT_DESCRIPTIONS[selectedSpot.id] : (selectedSpot.lockReason ?? 'Terkunci');
    const action = `<button type="button" class="map-tooltip-go" data-fast-travel="${selectedSpot.id}"${unlocked ? '' : ' disabled'}>Lompat ke Sini</button>`;
    return renderTooltipCard(selectedSpot.label, subtitle, action);
  }
  if (selectedPin === 'rumah_juragan') {
    const subtitle = ownerRoom ? 'Kamu sedang di sini' : 'Rumah seberang · samping Warung Bu Dewi';
    const action = '<button type="button" class="map-tooltip-go" data-map-owner-room>Lompat ke Sini</button>';
    return renderTooltipCard('Rumah Juragan', subtitle, action);
  }
  if (selectedPin === 'kompleks') {
    const subtitle = `${map.occupiedCount}/${map.totalCount} kamar terisi · ${map.dueCount} jatuh tempo`;
    const action = '<button type="button" class="map-tooltip-go" data-map-open-rooms>Buka Kamar Kos</button>';
    return renderTooltipCard('Kompleks Kos', subtitle, action);
  }
  return '<div class="map-hint">Ketuk pin lokasi untuk lompat cepat · nomor kamar untuk detail</div>';
}

/** HTML layar Peta Kos di HP Juragan. */
export function renderMapTab(st: GameState, view?: MapTabView): string {
  const pin = activePin(st);
  const target = pin ? pinTarget(st) : null;
  const targetRoom = pin?.room !== undefined ? st.rooms.find((r) => r.id === pin.room) : undefined;
  const map = buildKosMap(st, view?.playerPos ?? null);
  const zone: MapZoneId = view?.zone ?? 'kos';
  const ownerRoom = Boolean(view?.ownerRoom);
  const rawSelectedPin = view?.selectedPin ?? null;
  const selectedPin: MapPinId | null = isMapPinId(rawSelectedPin) ? rawSelectedPin : null;
  const fastTravelSpots = buildFastTravelSpots(st);

  const zonePinId: MapPinId | null = ownerRoom
    ? 'rumah_juragan'
    : zone === 'market'
      ? 'pasar'
      : zone === 'left_lot'
        ? 'lahan_kiri'
        : null;
  const useZoneMarker = zonePinId !== null;
  const zoneMarkerHtml = zonePinId ? zonePlayerPinHtml(MAP_PIN_POINTS[zonePinId]) : '';

  const blockHasPlayer = !useZoneMarker && map.player.area === 'block';
  const yardHasPlayer = !useZoneMarker && map.player.area === 'yard';
  // Jalur penanda di pita halaman ditempatkan di kanan label supaya tidak menimpa tulisan.
  const yardClamped = Math.max(0, Math.min(1, (map.player.xRatio - 0.22) / 0.72));
  const yardPinRatio = 0.18 + yardClamped * 0.64;

  const floorsHtml = map.floors
    .map((floor) => {
      const hasPlayer = blockHasPlayer && map.player.block === floor.block && map.player.floor === floor.floor;
      return renderFloorHtml(floor, hasPlayer, map.player.xRatio, pin?.room);
    })
    .join('');
  const illustrationHtml = renderMapIllustration({
    floor2A: map.floors.some((f) => f.block === 'A' && f.floor === 2),
    blockB: map.floors.some((f) => f.block === 'B'),
    floor2B: map.floors.some((f) => f.block === 'B' && f.floor === 2),
  });
  const kompleksSelected = selectedPin === 'kompleks';
  const fastPinsHtml = fastTravelSpots
    .map((spot) => renderFastPinHtml(spot, selectedPin, Boolean(pin?.gate)))
    .join('');
  const selectedSpot = selectedPin ? fastTravelSpots.find((spot) => spot.id === selectedPin) : undefined;
  const tooltipHtml = renderTooltipHtml(selectedPin, selectedSpot, map, ownerRoom);
  const yardMarkerHtml = yardHasPlayer ? playerPinHtml(yardPinRatio) : '';
  const yardStyle = `left:${MAP_YARD_RECT.left}%;top:${MAP_YARD_RECT.top}%;width:${MAP_YARD_RECT.width}%;height:${MAP_YARD_RECT.height}%`;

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
        ${pin ? `<button class="hp-card" data-app="tugas">📌 ${escapeHtml(pin.hint)}${targetRoom ? ` · Lantai ${targetRoom.floor}` : target ? ` · ${escapeHtml(target.label)}` : ''}</button>` : ''}
        <div class="map-canvas" data-map-key="${map.key}">
          <div class="map-board" role="group" aria-label="Peta ilustrasi KosKita">
            ${illustrationHtml}
            <div class="map-floor-list">${floorsHtml}</div>
            ${fastPinsHtml}
            ${renderOwnerPinHtml(selectedPin, ownerRoom)}
            ${renderComplexSignHtml(kompleksSelected, map.occupiedCount, map.totalCount)}
            <div class="map-yard${yardHasPlayer ? ' has-player' : ''}" style="${yardStyle}">
              <span class="map-yard-label">${target && !targetRoom && !pin?.gate ? '📌 ' : ''}Halaman &amp; Teras</span>
              ${yardMarkerHtml ? `<span class="map-yard-track">${yardMarkerHtml}</span>` : ''}
            </div>
            ${zoneMarkerHtml}
          </div>
          ${tooltipHtml}
        </div>
        <div class="map-legend" aria-label="Legenda status kamar">
          <span class="map-legend-item"><span class="map-legend-dot occupied" aria-hidden="true"></span>Terisi</span>
          <span class="map-legend-item"><span class="map-legend-dot empty" aria-hidden="true"></span>Kosong</span>
          <span class="map-legend-item"><span class="map-legend-dot due" aria-hidden="true"></span>Jatuh Tempo</span>
          <span class="map-legend-item"><span class="map-legend-player" aria-hidden="true"></span>Kamu</span>
        </div>
      </div>
    `;
}
