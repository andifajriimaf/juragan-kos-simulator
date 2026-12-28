// Mulai pembuka tanpa menunggu Three.js dan modul dunia 3D.
import './style.css';
import { startOpening } from './ui/introReveal.ts';
import { showGameBootFailure } from './ui/bootFailure.ts';

let loading = false;
function loadMenu(): void {
  if (loading) return;
  loading = true;
  void import('./main.ts').then(game => game.startGame()).catch(showGameBootFailure);
}

try {
  startOpening(loadMenu);
} catch {
  document.getElementById('intro-overlay')?.remove();
  loadMenu();
}
