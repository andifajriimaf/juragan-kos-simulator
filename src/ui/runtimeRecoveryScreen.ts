/** Recovery is explicit: never endlessly reload or delete the player's save. */
export class RuntimeRecoveryScreen {
  private root: HTMLDivElement | null = null;
  private timer = 0;
  private controller = new AbortController();

  show(message: string, allowRetry = true): void {
    this.hide();
    const root = document.createElement('div');
    root.setAttribute('role', 'alertdialog');
    root.setAttribute('aria-modal', 'true');
    root.setAttribute('aria-label', 'Pemulihan game');
    root.style.cssText = 'position:fixed;inset:0;z-index:99999;background:#243a2b;color:#fff4d2;display:grid;place-content:center;padding:24px;text-align:center;gap:12px';
    const title = document.createElement('h2');
    title.textContent = 'Memulihkan Juragan Kampung';
    const description = document.createElement('p');
    description.textContent = message;
    root.append(title, description);
    if (allowRetry) {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.textContent = 'Muat Ulang Game';
      retry.style.cssText = 'padding:12px 20px;border:0;border-radius:8px;background:#f2d88b;color:#243a2b;font:inherit;font-weight:bold';
      retry.addEventListener('click', () => location.reload(), { once: true, signal: this.controller.signal });
      root.append(retry);
    }
    document.body.append(root);
    this.root = root;
  }

  waitForGraphics(): void {
    this.hide();
    this.timer = window.setTimeout(() => {
      this.timer = 0;
      this.show('Tampilan 3D belum pulih. Tunggu sebentar atau kembali ke simpanan terakhir.');
    }, 4000);
  }

  hide(): void {
    if (this.timer) window.clearTimeout(this.timer);
    this.timer = 0;
    this.controller.abort();
    this.controller = new AbortController();
    this.root?.remove();
    this.root = null;
  }

  dispose(): void {
    this.hide();
    this.controller.abort();
  }
}
