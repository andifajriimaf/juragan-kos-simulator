import { sfx } from '../audio/index.ts';
import { AUDIO_PREF_KEY, sanitizeAudioSettings } from '../audio/core.ts';

// Film memuat 7,5 detik animasi. Sisa trek membiarkan bunyi gong memudar di menu interaktif.
const FILM_URL = './intro/juragan-kampung-v2.mp4';
const HANDOFF_SECONDS = 7.5;
const LOAD_LIMIT_MS = 4000;
const STALL_LIMIT_MS = 3500;
const FADE_MS = 450;

export function openingVolume(storage: Pick<Storage, 'getItem'>): number {
  try {
    const preferences = sanitizeAudioSettings(JSON.parse(storage.getItem(AUDIO_PREF_KEY) ?? 'null'));
    return preferences.muted ? 0 : preferences.master * preferences.bgm;
  } catch {
    return 0;
  }
}

function animateTitle(overlay: HTMLElement): void {
  const title = document.getElementById('start-overlay');
  const logo = title?.querySelector<HTMLImageElement>('.title-logo-img');
  const panel = title?.querySelector<HTMLElement>('.title-menu');
  if (!logo || !panel || !logo.animate || document.body.classList.contains('auto-landscape-rotated')) return;
  const bounds = logo.getBoundingClientRect();
  if (!bounds.width) return;

  // Reproduksi posisi logo pada frame terakhir video 1024 × 480 (object-fit: cover).
  const scale = Math.max(overlay.clientWidth / 1024, overlay.clientHeight / 480);
  const dx = overlay.clientWidth / 2 - bounds.left - bounds.width / 2;
  const dy = overlay.clientHeight / 2 - bounds.top - bounds.height / 2;
  // object-fit: contain menyisakan ruang kosong pada layar pendek.
  const width = logo.naturalHeight
    ? Math.min(bounds.width, bounds.height * logo.naturalWidth / logo.naturalHeight)
    : bounds.width;
  if (!width) return;
  const initial = `translate(${dx}px,${dy}px) scale(${550 * scale / width})`;
  logo.animate([{ transform: initial }, { transform: initial, offset: 0.24 }, { transform: 'none' }],
    { duration: 850, easing: 'ease-in-out' });
  panel.animate([
    { transform: 'translateY(115%)', opacity: 0 },
    { transform: 'translateY(-3%)', opacity: 1, offset: 0.82 },
    { transform: 'none', opacity: 1 },
  ], { delay: 340, duration: 550, fill: 'backwards', easing: 'ease-out' });
}

export function playOpeningFilm(overlay: HTMLElement, loadGame: () => void, fallback: () => void): void {
  const video = document.createElement('video');
  if (!video.canPlayType('video/mp4; codecs="avc1.4D401F,mp4a.40.2"')) {
    fallback();
    return;
  }
  const controller = new AbortController();
  const { signal } = controller;
  const sound = document.createElement('button');
  sound.type = 'button';
  sound.className = 'opening-sound';
  sound.textContent = '♫  Ketuk untuk suara';
  sound.hidden = true;
  video.className = 'opening-film';
  video.preload = 'auto';
  video.playsInline = true;
  video.disablePictureInPicture = true;
  video.setAttribute('aria-hidden', 'true');
  let volume = 0;
  try { volume = openingVolume(window.localStorage); } catch { /* storage tidak tersedia */ }
  video.volume = volume;
  video.muted = volume === 0;
  overlay.classList.add('opening');
  overlay.append(video, sound);

  let url = '';
  let entered = false;
  let started = false;
  let timer = 0;
  function release(): void {
    window.clearTimeout(timer);
    controller.abort();
    video.pause();
    video.removeAttribute('src');
    video.load();
    if (url) URL.revokeObjectURL(url);
    video.remove();
    sound.remove();
    overlay.classList.remove('opening');
  }
  function dismiss(): void {
    if (entered || signal.aborted) return;
    entered = true;
    sound.hidden = true;
    animateTitle(overlay);
    document.querySelector('.title-logo-emblem')?.classList.add('gold-reveal');
    overlay.classList.add('intro-hide');
    window.setTimeout(() => {
      overlay.style.display = 'none';
      overlay.classList.remove('show', 'intro-hide');
    }, FADE_MS);
    // Ekor gong tetap berjalan hingga ended, juga ketika menu segera diketuk.
    if (!video.muted) sfx.startMenuMusic();
  }
  function fail(): void {
    if (signal.aborted) return;
    if (started) { loadGame(); dismiss(); }
    release();
    if (!started && overlay.isConnected) fallback();
  }
  function watch(ms: number): void {
    window.clearTimeout(timer);
    timer = window.setTimeout(fail, ms);
  }
  function progress(): void {
    // Tunggu frame pertama tampil sebelum modul besar bersaing dengan pemutar.
    if (started && video.currentTime > 0) loadGame();
    if (video.currentTime >= HANDOFF_SECONDS) {
      loadGame();
      if (overlay.dataset.gameReady === '1') dismiss();
    }
    if (entered && !video.muted && Number.isFinite(video.duration)) {
      const tail = Math.max(0, (video.duration - video.currentTime) / (video.duration - HANDOFF_SECONDS));
      video.volume = volume * Math.min(1, tail);
    }
    if (!video.paused) watch(STALL_LIMIT_MS);
  }
  async function resume(): Promise<void> {
    if (signal.aborted || document.hidden || !url) return;
    watch(started ? STALL_LIMIT_MS : LOAD_LIMIT_MS);
    try {
      await video.play();
    } catch {
      if (signal.aborted || document.hidden) return;
      if (video.muted) { fail(); return; }
      video.muted = true;
      sound.hidden = entered;
      try { await video.play(); } catch { if (!document.hidden) fail(); }
    }
  }
  overlay.addEventListener('click', () => {
    if (entered || !volume || !video.muted || !url) return;
    sfx.unlockOpeningAudio();
    video.muted = false;
    sound.hidden = true;
    void resume();
  }, { signal });
  video.addEventListener('playing', () => { started = true; overlay.classList.add('intro-started'); progress(); }, { signal });
  video.addEventListener('timeupdate', progress, { signal });
  overlay.addEventListener('game-ready', progress, { signal });
  video.addEventListener('ended', () => {
    window.clearTimeout(timer);
    loadGame();
    const finish = (): void => { dismiss(); release(); };
    if (overlay.dataset.gameReady === '1') finish();
    else overlay.addEventListener('game-ready', finish, { once: true, signal });
  }, { signal });
  video.addEventListener('error', fail, { signal });
  overlay.addEventListener('boot-failed', release, { signal });
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      window.clearTimeout(timer);
      video.pause();
    } else if (url) {
      void resume();
    } else {
      watch(LOAD_LIMIT_MS);
    }
  }, { signal });

  // Satu respons utuh untuk cache PWA. URL blob juga melayani byte-range Safari saat offline.
  watch(LOAD_LIMIT_MS);
  void fetch(FILM_URL, { signal, priority: 'high' }).then(response => {
    if (!response.ok) throw new Error('Intro tidak tersedia');
    return response.blob();
  }).then(blob => {
    if (signal.aborted) return;
    url = URL.createObjectURL(blob);
    video.src = url;
    return resume();
  }).catch(fail);
}
