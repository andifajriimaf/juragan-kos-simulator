import type { CharacterCreatorUI } from './CharacterCreator';
import { ZoneFadeOverlay } from './zoneFade';
import type { PlayerAppearance } from '../types';
import { sfx } from '../audio/index.ts';
import { loadStateDetailed, type SaveLoadResult } from '../game/save/saveState';
import { getDefaultSaveStorage, hydrateDefaultSaveStorage, isCapacitorNativePlatform } from '../game/save/saveStorage';
import { listSaveSlots } from '../game/save/saveSlots';
import { loadDifficultyPreference } from '../game/core/difficulty';
import { installSeededRandomFromQuery } from '../game/core/rng';
import { formatRp as formatRupiah } from '../data/data';
import { applyTextScaleToBody, getTextScaleId } from './settings/textScale';
import { syncStageViewport } from './stageViewport';
import { showGameBootFailure } from './bootFailure';
import './settings/accessibility.css';

export const APP_VERSION = '0.2.0';

export const titleFade = new ZoneFadeOverlay();
export type FirstChoice = { appearance: PlayerAppearance; kosName: string } | null;

export function lockTitleLandscape(): void {
  const docEl = document.documentElement as HTMLElement & { webkitRequestFullscreen?: () => Promise<void> };
  const reqFs = docEl.requestFullscreen?.bind(docEl) ?? docEl.webkitRequestFullscreen?.bind(docEl);
  const tryOrient = () => {
    const orient = screen.orientation as unknown as { lock?: (m: string) => Promise<void> };
    orient?.lock?.('landscape').catch(() => {});
  };
  if (reqFs && !document.fullscreenElement) {
    Promise.resolve(reqFs()).then(tryOrient).catch(tryOrient);
  } else {
    tryOrient();
  }
}

function renderTitle(loaded: SaveLoadResult): void {
  const envBadge = document.getElementById('env-badge');
  if (envBadge) {
    const branch = __GIT_BRANCH__;
    const envName = branch === 'dev' ? 'DEV' : branch === 'test' ? 'TEST' : 'MAIN';
    envBadge.className = `env-badge env-${envName.toLowerCase()}`;
    envBadge.textContent = [envName, __GIT_VERSION__].filter(Boolean).join(' · ');
  }
  const saved = loaded.state;
  document.body.classList.add('on-title-screen');
  applyTextScaleToBody(getTextScaleId(localStorage), document.body.classList);
  document.getElementById('title-version')!.textContent = `Versi ${APP_VERSION}`;
  if (__GIT_BRANCH__ !== 'dev') document.getElementById('btn-sandbox-start')?.classList.add('hidden');
  document.getElementById('title-difficulty')?.classList.toggle('hidden', !!saved);
  if (saved) {
    document.getElementById('btn-reset-save')?.classList.remove('hidden');
    document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
    const playBtn = document.getElementById('btn-play')!;
    playBtn.classList.add('is-continue');
    const playLbl = document.getElementById('title-play-lbl');
    if (playLbl) playLbl.textContent = '▶ Lanjutkan Main';
    const playSub = document.getElementById('title-play-sub');
    if (playSub) {
      playSub.textContent = `${saved.kosName || 'Kos Berkah'} · Hari ${saved.day} · ★${(saved.rating ?? 2).toFixed(1)} · ${formatRupiah(saved.money ?? 0)}`;
    }
  } else {
    const difficulty = loadDifficultyPreference(localStorage);
    document.querySelectorAll<HTMLElement>('[data-difficulty]').forEach(chip => {
      chip.classList.toggle('active', chip.dataset.difficulty === difficulty);
    });
    if (loaded.source === 'corrupt') {
      // Save ada tetapi semua salinannya tak terbaca: jangan diam-diam mulai dari nol.
      document.getElementById('btn-reset-save')?.classList.remove('hidden');
    }
    if (listSaveSlots(getDefaultSaveStorage()).some(Boolean)) {
      document.getElementById('btn-load-slot-title')?.classList.remove('hidden');
    }
  }
}

export async function prepareTitle(): Promise<void> {
  installSeededRandomFromQuery(window.location.search);
  if (isCapacitorNativePlatform()) await hydrateDefaultSaveStorage().catch(() => {});
  const loaded = loadStateDetailed();
  renderTitle(loaded);
  const title = document.getElementById('start-overlay')!;
  const controller = new AbortController();
  const { signal } = controller;
  const mobile = window.matchMedia?.('(pointer: coarse)').matches || /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
  const resize = () => syncStageViewport(mobile);
  resize();
  window.addEventListener('resize', resize, { signal });
  window.visualViewport?.addEventListener('resize', resize, { signal });
  window.visualViewport?.addEventListener('scroll', resize, { signal });

  // Autoplay tanpa suara: mulai pada ketukan pertama, sebelum impor gameplay.
  title.addEventListener('click', () => sfx.startMenuMusic(), { capture: true, signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) sfx.pauseForBackground('document');
    else sfx.resumeFromBackground('document');
  }, { signal });

  // Tahan satu aksi selama modul permainan dimuat, lalu teruskan ke binding asli.
  let started = false;
  let creator: CharacterCreatorUI | undefined;
  async function launch(button?: HTMLButtonElement, choice?: FirstChoice): Promise<void> {
    if (started) return;
    started = true;
    title.setAttribute('aria-busy', 'true');
    const status = document.getElementById('title-save-pill')!;
    status.setAttribute('role', 'status');
    status.textContent = 'Menyiapkan permainan…';
    if (choice !== undefined) void titleFade.beginKosLoad();
    else status.classList.remove('hidden');
    try {
      const game = await import('../main.ts');
      await new Promise<void>(resolve => requestAnimationFrame(() => requestAnimationFrame(() => resolve())));
      controller.abort();
      title.removeAttribute('aria-busy');
      status.classList.add('hidden');
      status.textContent = '';
      const runtime = game.startGame(loaded, creator);
      if (choice !== undefined) await runtime.playFromTitle(choice);
      else button?.click();
    } catch (error) {
      showGameBootFailure(error);
    }
  }
  title.addEventListener('click', event => {
    const button = event.target instanceof Element ? event.target.closest('button') : null;
    if (!button) return;
    event.stopImmediatePropagation();
    if (started) return;
    if (button.id !== 'btn-play') return void launch(button);
    sfx.playClick();
    if (mobile) lockTitleLandscape();
    if (loaded.state) return void launch(undefined, null);
    void import('./CharacterCreator').then(({ CharacterCreatorUI: Creator, DEFAULT_APPEARANCE }) => {
      title.classList.add('hidden');
      creator ??= new Creator();
      creator.open(DEFAULT_APPEARANCE, false,
        (appearance, kosName) => void launch(undefined, { appearance, kosName }),
        'Kos Berkah', () => title.classList.remove('hidden'));
    }).catch(showGameBootFailure);
  }, { capture: true, signal });
  title.dataset.ready = '1';
  const splash = document.getElementById('intro-overlay');
  if (splash) {
    splash.dataset.gameReady = '1';
    splash.dispatchEvent(new Event('game-ready'));
  }
  if (new URLSearchParams(location.search).get('selftest') === '1') void launch();
}
