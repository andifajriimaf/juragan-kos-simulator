// Resolve artwork in this module before creating MAP_INFO, even in a cyclic chunk graph.
const lakeArt = new URL('../assets/map-loading/lake.webp', import.meta.url).href;
const marketArt = new URL('../assets/map-loading/market.webp', import.meta.url).href;

export type LoadingMap = 'kos' | 'left_lot' | 'market';

const MAP_INFO: Record<LoadingMap, { label: string; art: string; icon: string }> = {
  kos: { label: 'KosKita', art: './title-courtyard.webp', icon: '🏠' },
  left_lot: { label: 'Danau & Kebun', art: lakeArt, icon: '🎣' },
  market: { label: 'Pasar RT 04', art: marketArt, icon: '🛍️' },
};

/** Low-priority preload during idle, never allocates GPU scene resources. */
export function prefetchMapLoadingArt(): void {
  for (const info of Object.values(MAP_INFO)) {
    const image = new Image();
    image.fetchPriority = 'low';
    image.src = info.art;
  }
}

/** Reused inside the existing fade overlay, not a second fullscreen WebGL scene. */
export class MapLoadingScreen {
  readonly root = document.createElement('div');
  private readonly title = document.createElement('h2');
  private readonly status = document.createElement('p');
  private readonly bar = document.createElement('progress');
  private readonly percent = document.createElement('span');

  constructor() {
    this.root.className = 'map-loading-screen';
    this.root.hidden = true;
    this.root.setAttribute('role', 'status');
    this.root.setAttribute('aria-live', 'polite');
    const panel = document.createElement('div');
    panel.className = 'map-loading-panel';
    const row = document.createElement('div');
    row.className = 'map-loading-progress';
    this.bar.max = 100;
    this.bar.setAttribute('aria-label', 'Progres memuat peta');
    row.append(this.bar, this.percent);
    panel.append(this.title, this.status, row);
    this.root.append(panel);
  }

  show(target: LoadingMap): void {
    const map = MAP_INFO[target];
    this.title.textContent = map.icon + ' Menuju ' + map.label;
    this.root.style.backgroundImage = 'url("' + map.art + '")';
    this.root.hidden = false;
    this.setStage('Menyiapkan peta…');
  }

  setStage(message: string, progress?: number): void {
    if (this.status.textContent !== message) this.status.textContent = message;
    if (progress === undefined) {
      this.bar.removeAttribute('value');
      this.percent.textContent = '';
    } else {
      this.bar.value = Math.max(0, Math.min(100, Math.round(progress)));
      this.percent.textContent = this.bar.value + '%';
    }
  }

  hide(): void {
    this.root.hidden = true;
    this.root.style.backgroundImage = '';
  }
}
