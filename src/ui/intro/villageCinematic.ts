import { PerspectiveCamera, type Scene, type WebGLRenderer } from 'three';
import { sfx } from '../../audio/index.ts';

export type VillageZone = 'left_lot' | 'market' | 'kos';
type Point = readonly [number, number, number];
interface Shot {
  zone: VillageZone;
  title: string;
  text: string;
  from: Point;
  to: Point;
  look: Point;
  seconds: number;
}

/** Original RT 04 views in the existing side-zone coordinate systems. */
export const VILLAGE_SHOTS: readonly Shot[] = [
  { zone: 'left_lot', title: 'Kebun belakang kos',
    text: 'Dulu ibumu sering merawat tanaman di kebun ini. Kamu bisa menanam dan memanen sendiri.',
    from: [2, 7, 7], to: [-2, 6, 6], look: [-2, 0, -2.5], seconds: 6 },
  { zone: 'left_lot', title: 'Danau',
    text: 'Kalau ingin bersantai, mampirlah ke danau. Kamu juga bisa memancing dari dermaga.',
    from: [1, 5, 5], to: [4, 5.5, 4], look: [13, 0, -6], seconds: 6 },
  { zone: 'market', title: 'Pasar RT 04',
    text: 'Di pasar ada ruko untuk membeli kebutuhan kos. Jangan lupa menyapa pedagang dan cek jam buka.',
    from: [-14, 6, 12], to: [-7, 5, 12], look: [0, 2, 2], seconds: 6 },
  { zone: 'kos', title: 'Kembali ke kos',
    text: 'Tidak perlu mengerjakan semuanya hari ini. Pelan-pelan saja. Selamat pulang, Nak.',
    from: [2.8, 2.1, 6.4], to: [2.2, 1.8, 5.9], look: [0, 1.2, 3.4], seconds: 4 },
];

interface Preview {
  scene: Scene;
  update(dt: number): void;
}
interface VillageHost {
  camera: PerspectiveCamera;
  renderer: WebGLRenderer;
  load(zone: VillageZone): Promise<Preview | null>;
  ambience(dt: number, zone: VillageZone): void;
  onDone(failed: boolean): void;
}

const LOAD_TIMEOUT_MS = 8000;

/** Only renders previews: never changes the player's zone, save, or world position. */
export class VillageCinematic {
  private readonly camera = new PerspectiveCamera(55, 1, 0.35, 180);
  private readonly panel = document.createElement('section');
  private readonly caption = document.createElement('p');
  private readonly title = document.createElement('strong');
  private readonly shade = document.createElement('div');
  private preview: Preview | null = null;
  private index = 0;
  private elapsed = 0;
  private timer: number | undefined;
  private generation = 0;
  private closed = false;

  private readonly host: VillageHost;

  constructor(host: VillageHost) {
    this.host = host;
    this.panel.className = 'village-cinematic';
    this.panel.setAttribute('aria-label', 'Tur lingkungan Pak RT Hendra');
    const speaker = document.createElement('div');
    speaker.className = 'village-cinematic-speaker';
    speaker.textContent = 'Pak RT Hendra';
    this.caption.setAttribute('aria-live', 'polite');
    const actions = document.createElement('div');
    actions.className = 'village-cinematic-actions';
    const next = document.createElement('button');
    next.type = 'button';
    next.textContent = 'Lanjut';
    next.id = 'village-cinematic-next';
    next.onclick = () => this.advance();
    const skip = document.createElement('button');
    skip.type = 'button';
    skip.textContent = 'Lewati tur';
    skip.id = 'village-cinematic-skip';
    skip.onclick = () => this.finish();
    actions.append(next, skip);
    this.panel.append(speaker, this.title, this.caption, actions);
    this.shade.className = 'village-cinematic-shade';
    document.body.append(this.shade, this.panel);
    document.body.classList.add('village-cinematic-active');
  }

  start(): void { this.showShot(); }

  private showShot(): void {
    const shot = VILLAGE_SHOTS[this.index];
    if (!shot || this.closed) { this.finish(); return; }
    const generation = ++this.generation;
    this.preview = null;
    this.elapsed = 0;
    this.title.textContent = shot.title;
    this.caption.textContent = shot.text;
    this.panel.dataset.location = shot.title;
    this.panel.dataset.ready = 'false';
    this.shade.style.opacity = '1';
    this.timer = window.setTimeout(() => this.finish(true), LOAD_TIMEOUT_MS);
    void this.host.load(shot.zone).then(preview => {
      if (this.closed || generation !== this.generation) return;
      window.clearTimeout(this.timer);
      if (!preview) { this.finish(true); return; }
      this.preview = preview;
      this.host.renderer.shadowMap.needsUpdate = true;
      sfx.pulseZoneCrossfade(350);
    }).catch(() => {
      if (!this.closed && generation === this.generation) this.finish(true);
    });
  }

  update(frameSeconds: number): void {
    const shot = VILLAGE_SHOTS[this.index];
    const preview = this.preview;
    if (this.closed || !shot || !preview) return;
    const dt = Math.max(0, Math.min(frameSeconds, 0.25));
    this.elapsed += dt;
    const u = Math.min(1, this.elapsed / shot.seconds);
    const t = u * u * (3 - 2 * u);
    const { from, to, look } = shot;
    if (this.camera.aspect !== this.host.camera.aspect) {
      this.camera.aspect = this.host.camera.aspect;
      this.camera.updateProjectionMatrix();
    }
    this.camera.position.set(from[0] + (to[0] - from[0]) * t,
      from[1] + (to[1] - from[1]) * t, from[2] + (to[2] - from[2]) * t);
    this.camera.lookAt(...look);
    this.shade.style.opacity = String(Math.max(0, 1 - this.elapsed / 0.45, 1 - (shot.seconds - this.elapsed) / 0.45));
    preview.update(Math.min(dt, 0.05));
    this.host.ambience(Math.min(dt, 0.05), shot.zone);
    this.host.renderer.render(preview.scene, this.camera);
    if (this.elapsed >= 0.45 && this.panel.dataset.ready !== 'true') this.panel.dataset.ready = 'true';
    if (u >= 1) this.advance();
  }

  private advance(): void {
    if (this.closed) return;
    window.clearTimeout(this.timer);
    sfx.playClick();
    this.index++;
    this.showShot();
  }

  private finish(failed = false): void {
    if (this.closed) return;
    this.dispose();
    this.host.onDone(failed);
  }

  dispose(): void {
    if (this.closed) return;
    this.closed = true;
    this.generation++;
    window.clearTimeout(this.timer);
    this.preview = null;
    this.shade.remove();
    this.panel.remove();
    document.body.classList.remove('village-cinematic-active');
  }
}
