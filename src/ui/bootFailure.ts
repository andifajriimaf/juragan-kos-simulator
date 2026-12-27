// Error boot harus tetap terlihat walau splash otomatis selesai; reload hanya atas pilihan pemain.
export function runGameBoot(start: () => void, onFailure: (error: unknown) => void): void {
  try {
    start();
  } catch (error) {
    onFailure(error);
  }
}

export function showGameBootFailure(error: unknown): void {
  console.error('Juragan Kampung gagal memulai', error);
  const intro = document.getElementById('intro-overlay');
  intro?.dispatchEvent(new Event('boot-failed'));
  intro?.querySelector('video')?.pause();
  intro?.remove();
  const panel = document.createElement('div');
  panel.setAttribute('role', 'alertdialog');
  panel.setAttribute('aria-modal', 'true');
  panel.setAttribute('aria-label', 'Game gagal dimulai');
  panel.style.cssText = 'position:fixed;inset:0;z-index:100000;display:grid;place-content:center;padding:24px;background:#1a120c;color:#fff;text-align:center;gap:16px';
  const heading = document.createElement('h2');
  heading.textContent = 'Juragan Kampung belum bisa dimulai';
  const message = document.createElement('p');
  message.textContent = 'Tampilan 3D atau proses awal game gagal dimuat. Pastikan browser mendukung WebGL, lalu coba lagi. Progres tidak dihapus.';
  const retry = document.createElement('button');
  retry.type = 'button';
  retry.textContent = 'Coba Lagi';
  retry.style.cssText = 'padding:12px 20px;border:0;border-radius:8px;background:#f6c344;color:#24180d;font:inherit;font-weight:bold;cursor:pointer';
  retry.addEventListener('click', () => window.location.reload(), { once: true });
  panel.append(heading, message, retry);
  document.body.append(panel);
  retry.focus();
}
