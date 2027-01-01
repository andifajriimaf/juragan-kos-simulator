import { villageCard } from './villageProjects.ts';
import { BU_DEWI_HOURS, isBuDewiOpenTime, isBuDewiPreparing } from '../../game/economy/businessHours.ts';
import { agendaIcon } from './agendaUi.ts';
import { escapeHtml } from '../html.ts';
import { activePin, pinTarget } from '../../game/core/questAgenda.ts';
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
  playerMarker,
  type MapPinId,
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

/** Nomor kamar dipisahkan dari ilustrasi agar setiap target ketuk berukuran minimal 44 px. */
function renderFloorHtml(floor: KosMapFloor, hasPlayer: boolean, pinnedRoomId?: number): string {
  const roomsHtml = floor.rooms
    .map((room) => {
      const label = KOS_MAP_STATUS_LABELS[room.status].toLowerCase();
      return `<button type="button" class="map-room ${room.status}" data-map-room="${room.id}" aria-label="Kamar ${room.id}: ${label}${pinnedRoomId === room.id ? ' · Target aktif' : ''}"><span class="map-room-num">${pinnedRoomId === room.id ? '📌 ' : ''}${room.id}</span></button>`;
    })
    .join('');
  return `
        <section class="map-floor${hasPlayer ? ' has-player' : ''}" data-map-floor="${floor.block}-${floor.floor}" aria-label="Blok ${floor.block} lantai ${floor.floor}">
          <div class="map-floor-head">
            <span class="map-floor-title">Blok ${floor.block} · Lt.${floor.floor}</span>
            <span class="map-floor-meta">${floor.occupiedCount}/${floor.rooms.length}</span>
          </div>
          <div class="map-room-grid">${roomsHtml}</div>
        </section>`;
}

function renderFastPinHtml(
  spot: FastTravelSpot,
  selectedPin: MapPinId | null,
  agendaAtGate: boolean
): string {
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
  return `<button type="button" class="map-pin map-pin--${spot.id}${selected ? ' selected' : ''}${locked ? ' locked' : ''}" data-map-pin="${spot.id}" data-fast-travel="${spot.id}" aria-pressed="${selected}" aria-label="${escapeHtml(ariaLabel)}"${disabledAttr}><span class="map-pin-badge" aria-hidden="true">${icon}${lockMark}${agendaMark}</span><span class="map-pin-name">${escapeHtml(spot.label)}</span></button>`;
}

function renderOwnerPinHtml(selectedPin: MapPinId | null, ownerRoom: boolean): string {
  const selected = selectedPin === 'rumah_juragan';
  const hereNote = ownerRoom ? ', kamu di sini' : '';
  return `<button type="button" class="map-pin map-pin--rumah_juragan${selected ? ' selected' : ''}" data-map-pin="rumah_juragan" aria-pressed="${selected}" aria-label="Rumah Juragan, rumah seberang samping Warung Bu Dewi${hereNote}"><span class="map-pin-badge" aria-hidden="true">🏡</span><span class="map-pin-name">Rumah Juragan</span></button>`;
}

/** Akses ke daftar Kamar Kos. */
function renderComplexSignHtml(selected: boolean, occupied: number, total: number): string {
  return `<button type="button" class="map-sign${selected ? ' selected' : ''}" data-map-pin="kompleks" aria-pressed="${selected}" aria-label="Kompleks Kos: ${occupied} dari ${total} kamar terisi"><span aria-hidden="true">🏘️</span> Kompleks Kos</button>`;
}

function renderTooltipCard(title: string, subtitle: string, actionHtml: string): string {
  return `<div class="atlas-layer"><div class="map-tooltip" role="status">
    <div class="map-tooltip-copy">
      <strong class="map-tooltip-title">${escapeHtml(title)}</strong>
      <span class="map-tooltip-sub">${escapeHtml(subtitle)}</span>
    </div>
    <div class="map-tooltip-actions">
      ${actionHtml}
      <button type="button" class="map-tooltip-close" data-map-pin-close aria-label="Tutup info lokasi">×</button>
    </div>
  </div></div>`;
}

function renderTooltipHtml(
  selectedPin: MapPinId | null,
  selectedSpot: FastTravelSpot | undefined,
  map: ReturnType<typeof buildKosMap>,
  ownerRoom: boolean,
  hour: number
): string {
  if (!selectedPin) {
    return '<div class="map-hint">Pilih tujuan atau nomor kamar</div>';
  }
  if (selectedSpot) {
    const unlocked = selectedSpot.unlocked;
    const status = isBuDewiOpenTime(hour) ? 'Buka' : isBuDewiPreparing(hour) ? 'Bersiap' : 'Tutup';
    const subtitle = selectedSpot.id === 'warung_pecel'
      ? status + ' · ' + BU_DEWI_HOURS
      : unlocked ? SPOT_DESCRIPTIONS[selectedSpot.id] : (selectedSpot.lockReason ?? 'Terkunci');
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
  return '<div class="map-hint">Pilih tujuan atau nomor kamar</div>';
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

  const useZoneMarker = ownerRoom || zone !== 'kos';
  const blockHasPlayer = !useZoneMarker && map.player.area === 'block';
  const playerFloor = map.floors.find(f => blockHasPlayer && map.player.block === f.block && map.player.floor === f.floor);
  const marker = playerMarker(zone, ownerRoom, view?.playerPos);
  const floorsHtml = map.floors.map(f => renderFloorHtml(f, f === playerFloor, pin?.room)).join('');
  const illustrationHtml = renderMapIllustration(st, marker, useZoneMarker);
  const kompleksSelected = selectedPin === 'kompleks';
  const fastPinsHtml = fastTravelSpots
    .map((spot) => renderFastPinHtml(spot, selectedPin, Boolean(pin?.gate)))
    .join('');
  const selectedSpot = selectedPin ? fastTravelSpots.find((spot) => spot.id === selectedPin) : undefined;
  const tooltipHtml = renderTooltipHtml(selectedPin, selectedSpot, map, ownerRoom, st.timeOfDay);
  return `
    <div class="phone-app-header map-header" data-agenda="map">
      ${agendaIcon('map')}
      <div class="agenda-copy">Peta Kos<small>${map.occupiedCount}/${map.totalCount} kamar terisi</small></div>
    </div>
    <div class="phone-scroll-body agenda-body compact atlas">
      <button type="button" class="village-open" data-map-expand data-map-key="${map.key}">Buka Peta Kampung</button>
      ${illustrationHtml}
      ${pin ? `<button class="agenda-card" data-app="tugas">📌 ${escapeHtml(pin.hint)}${targetRoom ? ` · Lantai ${targetRoom.floor}` : target ? ` · ${escapeHtml(target.label)}` : ''}</button>` : ''}
      ${tooltipHtml}
      <div class="atlas-places">
        ${renderOwnerPinHtml(selectedPin, ownerRoom)}
        ${renderComplexSignHtml(kompleksSelected, map.occupiedCount, map.totalCount)}
        ${fastPinsHtml}
      </div>
      ${villageCard(st)}
      ${floorsHtml}
        <div class="map-legend" aria-label="Legenda status kamar">
          <span class="map-legend-item"><span class="map-legend-dot occupied" aria-hidden="true"></span>Terisi</span>
          <span class="map-legend-item"><span class="map-legend-dot empty" aria-hidden="true"></span>Kosong</span>
          <span class="map-legend-item"><span class="map-legend-dot due" aria-hidden="true"></span>Jatuh Tempo</span>
          <span class="map-legend-item"><span class="map-legend-player" aria-hidden="true"></span>Kamu</span>
        </div>
      </div>
    `;
}
