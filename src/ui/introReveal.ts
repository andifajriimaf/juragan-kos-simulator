// Intro logo reveal ala intro gim mobile: logo me-zoom masuk dengan semburan cahaya,
// diam sesaat, lalu overlay memudar dan layar judul tampil. Bisa di-tap untuk melewati.
// Diputar sekali per load halaman, tepat setelah boot loader selesai. Menghormati
// prefers-reduced-motion (langsung dilewati tanpa animasi).

const INTRO_DURATION_MS = 1950;

export function playIntroReveal(): void {
  const overlay = document.getElementById('intro-overlay');
  if (!overlay || overlay.dataset.played === '1') return;
  overlay.dataset.played = '1';

  const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  if (reduced) return; // overlay tetap display:none dari CSS

  overlay.classList.add('show');
  let dismissed = false;
  const dismiss = (): void => {
    if (dismissed) return;
    dismissed = true;
    overlay.classList.add('intro-hide');
    window.setTimeout(() => {
      overlay.classList.remove('show', 'intro-hide');
    }, 450);
  };

  const timer = window.setTimeout(dismiss, INTRO_DURATION_MS);
  const onTap = (): void => {
    window.clearTimeout(timer);
    overlay.removeEventListener('pointerdown', onTap);
    dismiss();
  };
  overlay.addEventListener('pointerdown', onTap);
}
