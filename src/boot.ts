// Mulai pembuka tanpa menunggu Three.js dan modul dunia 3D.
import './style.css';
import './ui/modals/cozyChore.css';
import { startOpening } from './ui/introReveal.ts';
import { showGameBootFailure } from './ui/bootFailure.ts';

let loading = false;
function loadMenu(): void {
  if (loading) return;
  loading = true;
  const prepare = () => void import('./ui/titleBoot.ts').then(menu => menu.prepareTitle()).catch(showGameBootFailure);
  if (typeof requestIdleCallback === 'function') requestIdleCallback(prepare, { timeout: 300 });
  else setTimeout(prepare, 0);
}

try {
  startOpening(loadMenu);
} catch {
  document.getElementById('intro-overlay')?.remove();
  loadMenu();
}
