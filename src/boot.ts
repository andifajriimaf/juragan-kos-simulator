// Mulai pembuka tanpa menunggu Three.js dan modul dunia 3D.
import './style.css';
import { startOpening } from './ui/introReveal.ts';
import { showGameBootFailure } from './ui/bootFailure.ts';

try {
  startOpening();
} catch {
  document.getElementById('intro-overlay')?.remove();
}

void import('./main.ts').catch(showGameBootFailure);
