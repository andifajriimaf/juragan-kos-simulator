// Intro 2 tahap langsung sejak game dibuka:
// 1) Splash Studio "BABY ZE PRESENTS" (muncul instan sambil dunia 3D dimuat di belakang layar;
//    WebM VP9 + alpha untuk Chrome/Android/Firefox, fallback WebP animasi untuk iOS/Safari).
// 2) Animasi masuk logo "KOSKITA SIMULATOR" (pantulan elastis, sunburst, kilau, bintang),
//    lalu memudar mulus ke layar judul.
// Bisa dilewati kapan saja dengan tap, dan menghormati prefers-reduced-motion.

const STUDIO_DURATION_MS = 2400;
const STUDIO_MIN_REMAINING_MS = 700;
const STAGE_CROSSFADE_MS = 320;
const GAME_LOGO_DURATION_MS = 2000;
const FADE_OUT_MS = 420;

const BABYZE_WEBM_SRC = './intro/babyze_wave.webm';
const BABYZE_WEBP_SRC = './intro/babyze_wave.webp';

interface IntroBootWindow extends Window {
  __introStartedAt?: number;
}

/**
 * Menentukan apakah browser mendukung <video> WebM VP9 dengan kanal alpha transparan.
 * Safari & semua browser di iOS/iPadOS (WebKit) tidak mendukung alpha WebM sehingga harus memakai WebP.
 */
export function shouldUseAlphaWebm(
  userAgent: string,
  maxTouchPoints: number,
  canPlayVp9: string
): boolean {
  const isIosDevice =
    /iPad|iPhone|iPod/i.test(userAgent) ||
    (/Macintosh/i.test(userAgent) && maxTouchPoints > 1) ||
    /CriOS|FxiOS|EdgiOS/i.test(userAgent);
  if (isIosDevice) return false;

  const isSafari =
    /Safari/i.test(userAgent) &&
    !/Chrome|Chromium|Android|Edg|OPR|Firefox|FxiOS|CriOS/i.test(userAgent);
  if (isSafari) return false;

  return canPlayVp9 === 'probably' || canPlayVp9 === 'maybe';
}

function mountWebpFallback(container: HTMLElement): void {
  container.replaceChildren();
  const img = document.createElement('img');
  img.src = BABYZE_WEBP_SRC;
  img.alt = 'Baby Ze';
  img.className = 'intro-babyze-asset';
  img.decoding = 'async';
  container.appendChild(img);
}

function disposeExistingMedia(container: HTMLElement): void {
  const existingVideo = container.querySelector('video');
  if (existingVideo) {
    existingVideo.pause();
    existingVideo.removeAttribute('src');
    existingVideo.load();
  }
  container.replaceChildren();
}

function ensureBabyZeMedia(container: HTMLElement): () => void {
  if (container.childElementCount > 0) {
    return () => {
      disposeExistingMedia(container);
    };
  }

  const probe = document.createElement('video');
  const canPlayVp9 =
    typeof probe.canPlayType === 'function'
      ? probe.canPlayType('video/webm; codecs="vp9"')
      : '';
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : '';
  const touchPoints = typeof navigator !== 'undefined' ? navigator.maxTouchPoints ?? 0 : 0;

  if (!shouldUseAlphaWebm(ua, touchPoints, canPlayVp9)) {
    mountWebpFallback(container);
    return () => {
      disposeExistingMedia(container);
    };
  }

  let disposed = false;
  const video = document.createElement('video');
  video.src = BABYZE_WEBM_SRC;
  video.className = 'intro-babyze-asset';
  video.autoplay = true;
  video.muted = true;
  video.defaultMuted = true;
  video.loop = true;
  video.playsInline = true;
  video.setAttribute('playsinline', '');
  video.setAttribute('webkit-playsinline', '');
  video.preload = 'auto';

  const fallbackToWebp = (): void => {
    if (disposed) return;
    video.pause();
    video.removeAttribute('src');
    video.load();
    mountWebpFallback(container);
  };

  video.addEventListener('error', fallbackToWebp, { once: true });
  container.replaceChildren(video);

  const playPromise = video.play();
  if (playPromise && typeof playPromise.catch === 'function') {
    playPromise.catch(() => {
      fallbackToWebp();
    });
  }

  return () => {
    disposed = true;
    video.removeEventListener('error', fallbackToWebp);
    disposeExistingMedia(container);
  };
}

export function playIntroReveal(): void {
  const overlay = document.getElementById('intro-overlay');
  if (!overlay || overlay.dataset.played === '1') return;
  overlay.dataset.played = '1';

  const studioStage = document.getElementById('intro-stage-studio');
  const gameStage = document.getElementById('intro-stage-game');
  const mediaContainer = document.getElementById('intro-babyze-media');

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reduced) {
    if (mediaContainer) disposeExistingMedia(mediaContainer);
    overlay.classList.remove('show', 'intro-hide');
    overlay.style.display = 'none';
    return;
  }

  const cleanupMedia = mediaContainer ? ensureBabyZeMedia(mediaContainer) : () => {};

  overlay.style.display = '';
  overlay.classList.add('show');
  if (studioStage) {
    studioStage.classList.add('active');
  } else if (gameStage) {
    gameStage.classList.add('active');
  }

  const timers: number[] = [];
  let dismissed = false;

  const clearAllTimers = (): void => {
    for (const id of timers) window.clearTimeout(id);
    timers.length = 0;
  };

  const dismiss = (): void => {
    if (dismissed) return;
    dismissed = true;
    clearAllTimers();
    overlay.removeEventListener('pointerdown', onTap);
    overlay.classList.add('intro-hide');
    window.setTimeout(() => {
      cleanupMedia();
      overlay.classList.remove('show', 'intro-hide');
      overlay.style.display = 'none';
      studioStage?.classList.remove('active', 'leaving');
      gameStage?.classList.remove('active', 'leaving');
    }, FADE_OUT_MS);
  };

  const onTap = (): void => {
    dismiss();
  };
  overlay.addEventListener('pointerdown', onTap);

  if (studioStage && gameStage) {
    const startedAt = (window as IntroBootWindow).__introStartedAt;
    const elapsed = typeof startedAt === 'number' ? Math.max(0, performance.now() - startedAt) : 0;
    const studioWaitMs = Math.max(STUDIO_MIN_REMAINING_MS, STUDIO_DURATION_MS - elapsed);

    timers.push(
      window.setTimeout(() => {
        if (dismissed) return;
        studioStage.classList.remove('active');
        studioStage.classList.add('leaving');
        timers.push(
          window.setTimeout(() => {
            if (dismissed) return;
            cleanupMedia();
            gameStage.classList.add('active');
            timers.push(window.setTimeout(dismiss, GAME_LOGO_DURATION_MS));
          }, STAGE_CROSSFADE_MS)
        );
      }, studioWaitMs)
    );
  } else {
    timers.push(window.setTimeout(dismiss, GAME_LOGO_DURATION_MS));
  }
}
