import { sfx } from '../../audio/index.ts';

interface ChoreHost {
  readonly modalOpen: boolean;
  openModal(title: string, bodyHtml: string): void;
  closeModal(): void;
  recordWeeklyProgress(kind: 'repair_or_clean', delta?: number): void;
  staffHired?: boolean;
}

export type Chore = 'bulb' | 'ac' | 'wifi' | 'jug' | 'screws' | 'sweep' | 'water';
const scenes: Record<Chore, [number, number, string]> = {
  bulb: [0, 0, 'Putar bohlam atau ketuk tiga kali'],
  ac: [1, 0, 'Usap debu di sepanjang filter'],
  wifi: [0, 1, 'Geser steker ke port atau ketuk steker'],
  jug: [1, 1, 'Tahan keran sampai air mencapai garis'],
  screws: [0, 2, 'Ketuk tiap baut untuk memutar obeng'],
  sweep: [1, 2, 'Usap atau ketuk empat titik sampah'],
  water: [0, 3, 'Ketuk tiga titik untuk menyiram'],
};

export function openChore(host: ChoreHost,
  kind: Chore, title: string, desc: string, art: string, done: (manual: boolean) => void) {
  const [x, y, instruction] = scenes[kind];
  host.openModal(title.replace(/^[^\p{L}]+/u, ''), `
    <section class="chore">
      <strong aria-live="polite"></strong>
      <div class="chore-board ch-${kind}" style="background-position:${100*x}% ${100*y/3}%">${art}</div>
      <small></small>
      <footer><progress max="1" value="0" aria-label="Progres"></progress>
        ${host.staffHired ? '<button type="button">Kang Ujang</button>' : ''}
        <button type="button">Lewati</button>
      </footer>
    </section>`);
  const root = document.querySelector<HTMLElement>('#modal-body .chore')!;
  const board = root.querySelector<HTMLElement>('.chore-board')!;
  const hint = root.querySelector('strong')!;
  const meter = root.querySelector('progress')!;
  hint.textContent = instruction;
  root.querySelector('small')!.textContent = desc;
  const controller = new AbortController();
  const { signal } = controller;
  const timers = new Set<number>();
  let finished = false;
  const active = () => !signal.aborted && root.isConnected && host.modalOpen;
  const observer = new MutationObserver(() => {
    if (!active() || root.closest('.hidden')) controller.abort();
  });
  observer.observe(root.parentElement!, { childList: true });
  observer.observe(document.getElementById('modal-backdrop')!, { attributes: true, attributeFilter: ['class'] });
  signal.addEventListener('abort', () => {
    observer.disconnect();
    timers.forEach(id => window.clearTimeout(id));
  }, { once: true });

  function delay(ms: number, run: () => void) {
    const id = window.setTimeout(() => {
      timers.delete(id);
      if (active()) run();
    }, ms);
    timers.add(id);
  }
  function finish(manual = true) {
    if (finished || !active()) return;
    finished = true;
    const commit = () => {
      controller.abort();
      host.closeModal();
      host.recordWeeklyProgress('repair_or_clean', 1);
      done(manual);
    };
    if (!manual) return commit();
    meter.value = 1;
    board.classList.add('ch-done');
    hint.textContent = 'Beres!';
    sfx.playBell();
    delay(540, commit);
  }
  root.querySelectorAll('footer button').forEach(btn => btn.addEventListener('click', () => {
    sfx.playClick();
    finish(false);
  }, { signal }));

  // Satu sentuhan aktif. Posisi dinormalisasi terhadap ilustrasi, termasuk pada layar pendek.
  function drag(move: (x: number, y: number, start: boolean) => void, release?: () => void) {
    let pointer: number | undefined;
    let rect: DOMRect;
    function sample(e: PointerEvent) {
      if (pointer !== e.pointerId || finished || !active()) return;
      move(100 * (e.clientX - rect.left) / rect.width, 100 * (e.clientY - rect.top) / rect.height, e.type === 'pointerdown');
    }
    board.addEventListener('pointerdown', e => {
      if (pointer !== undefined || finished || e.button !== 0) return;
      pointer = e.pointerId;
      rect = board.getBoundingClientRect();
      board.setPointerCapture(pointer);
      sample(e);
    }, { signal });
    board.addEventListener('pointermove', sample, { signal });
    for (const type of ['pointerup', 'pointercancel', 'lostpointercapture'] as const) {
      board.addEventListener(type, e => {
        if (pointer !== e.pointerId) return;
        pointer = undefined;
        release?.();
      }, { signal });
    }
  }
  return { board, hint, meter, delay, signal, finish, drag };
}

export function targets(count: number, label: string) {
  return Array.from({ length: count }, (_, i) =>
    `<button type="button" aria-label="${label} ${i + 1}"></button>`).join('');
}
