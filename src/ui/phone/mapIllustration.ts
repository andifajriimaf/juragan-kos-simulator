import type { GameState } from '../../types.ts';
import type { MapPinId, MapPoint } from './mapLayout.ts';

// Titik diukur dari ilustrasi, terpisah dari koordinat dunia dan tujuan fast travel.
const locations = [
  ['lahan_kiri', 'Kebun & Danau', 48, 26],
  ['gerbang', 'Kos', 41, 66],
  ['pasar', 'Pasar RT 04', 80, 50],
  ['rumah_juragan', 'Rumah Juragan', 15, 87],
] as const satisfies ReadonlyArray<readonly [MapPinId, string, number, number]>;

const closedRoads = [
  [30, 6, 'utara Kos'],
  [66, 6, 'utara Pasar'],
  [6, 75, 'barat Kos'],
] as const;

export function renderMapIllustration(st: GameState, marker: MapPoint, zone: boolean): string {
  const portrait = st.player?.useIbuKosModel || st.player?.gender === 'female' ? 'ibu' : 'bapak';
  const labels = locations.map(([id, label, x, y]) =>
    `<button type="button" data-map-place="${id}" style="left:${x}%;top:${y}%"><span>${label}</span></button>`
  ).join('');
  const locks = closedRoads.map(([x, y, name]) =>
    `<span class="village-lock" role="img" aria-label="Jalan ${name} belum dibuka" style="left:${x}%;top:${y}%"><svg viewBox="0 0 32 36" aria-hidden="true"><path d="M8 16V11a8 8 0 1 1 16 0v5" fill="none" stroke="#5f391c" stroke-width="4"/><rect x="3" y="14" width="26" height="20" rx="4" fill="#e7a34f" stroke="#5f391c" stroke-width="2"/><path d="M16 22v5" stroke="#502807" stroke-width="4" stroke-linecap="round"/></svg></span>`
  ).join('');
  return `<dialog class="village" aria-label="Peta Kampung">
    <div class="village-scene" tabindex="-1" autofocus>
      <img class="map-art" src="./peta-kampung.webp" decoding="async" alt="Kebun di atas Danau, Kos di bawah Danau, Pasar di kanan Kos">
      <strong class="village-title">Peta Kampung</strong>
      <button type="button" data-map-dismiss aria-label="Tutup peta dan lihat daftar lokasi">×</button>
      ${locks}${labels}
      <span class="map-player-pin${zone ? ' map-player-pin--zone' : ''}" data-map-player
        style="left:${marker.left}%;top:${marker.top}%">
        <img src="./portraits/hud-${portrait}.webp" alt="Posisi kamu sekarang">
      </span>
    </div>
  </dialog>`;
}
