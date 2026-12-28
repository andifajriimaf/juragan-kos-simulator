// Mulai pembuka tanpa menunggu Three.js dan modul dunia 3D.
import './style.css';
import { startOpening } from './ui/introReveal.ts';
import { showGameBootFailure } from './ui/bootFailure.ts';

// Unduh modul selagi film berjalan. Di layar sentuh, bangun dunia saat logo sudah diam.
const opening = new Promise<void>((resolve) => {
  try {
    startOpening(resolve);
    if (!navigator.maxTouchPoints) resolve();
  } catch {
    document.getElementById('intro-overlay')?.remove();
    resolve();
  }
});

void Promise.all([opening, import('./main.ts')])
  .then(([, game]) => game.startGame())
  .catch(showGameBootFailure);
