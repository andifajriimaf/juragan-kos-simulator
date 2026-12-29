import { sfx } from '../audio/index.ts';
import type { ZoneFadeOverlay } from './zoneFade';
import { mapAssetSnapshot, waitForMapAssets, warmMapShaders } from '../world/mapAssetReadiness';
import { yieldWorldFrame } from '../world/worldBuildStages';
import { showGameBootFailure } from './bootFailure';

/** One cold load per session. Reuse the normal kos transition and its real asset counters. */
export class FirstKosLoad {
  private state: 'idle' | 'loading' | 'ready' = 'idle';
  private start?: ReturnType<typeof mapAssetSnapshot>;
  private last = 0;

  constructor(private fade: ZoneFadeOverlay, private signal: AbortSignal) {}

  async prepare(build: (report: (message: string, percent: number) => void) => Promise<void>): Promise<boolean> {
    if (this.state === 'ready') return true;
    if (this.state === 'loading') return false;
    this.state = 'loading';
    sfx.setLoadingKos(true);
    try {
      await this.fade.beginKosLoad();
      this.start = mapAssetSnapshot();
      await build((text, value) => this.fade.mapStage(text, value));
      return true;
    } catch (error) {
      sfx.setLoadingKos(false);
      if (!this.signal.aborted) showGameBootFailure(error);
      return false;
    }
  }

  async finish(light: () => void, compile: () => Promise<unknown>, render: () => void, enter: () => void): Promise<void> {
    if (this.state === 'ready') return enter();
    if (!this.start || this.signal.aborted) return;
    try {
      await waitForMapAssets(this.start, ({ loaded, total }) => {
        // GLTF can discover more textures while loading. Never move backwards.
        this.last = Math.max(this.last, 55 + (total ? 38 * loaded / total : 0));
        this.fade.mapStage('Memuat aset dan lingkungan…', this.last);
      }, this.signal);
      this.fade.mapStage('Menyiapkan pencahayaan…', 94);
      await yieldWorldFrame();
      light();
      this.fade.mapStage('Menyiapkan tampilan…', 96);
      await yieldWorldFrame();
      await warmMapShaders(compile, this.signal);
      if (this.signal.aborted) return;
      this.fade.mapStage('Menampilkan halaman kos…', 98);
      await yieldWorldFrame();
      render();
      this.fade.mapStage('Siap!', 100);
      await yieldWorldFrame();
      if (this.signal.aborted) return;
      sfx.setLoadingKos(false);
      this.state = 'ready';
      this.start = undefined;
      enter();
      this.fade.fromBlack();
    } catch (error) {
      sfx.setLoadingKos(false);
      if (!this.signal.aborted) showGameBootFailure(error);
    }
  }
}
