// Ilustrasi kecil statis, hanya dirender saat aplikasi dibuka.
const paths = {
  home: 'M3 11l9-8 9 8M5 10v11h14V10M10 21v-7h4v7',
  map: 'M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3zM9 3v15m6-12v15',
  store: 'M4 12v9h16v-9M3 9l2-6h14l2 6M3 9q0 6 6 2 3 4 6 0 6 4 6-2zM10 21v-6h4v6',
  book: 'M12 6Q8 3 3 4v15q5-1 9 2 4-3 9-2V4q-5-1-9 2v15',
  bell: 'M4 18h16l-2-4v-4a6 6 0 1 0-12 0v4zM10 21h4M12 2v2',
  prize: 'M7 3h10v6a5 5 0 1 1-10 0zM7 5H3q0 7 5 7m9-7h4q0 7-5 7M12 14v6m-5 1h10',
  sun: 'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1M5 19l1-1M18 6l1-1',
  wash: 'M4 3h16v18H4zM16 14a4 4 0 1 1-8 0 4 4 0 1 1 8 0M7 6h1m3 0h1',
  paint: 'M3 3h14v6H3zM17 6h4v7h-9v3M10 16h4v6h-4z',
  bill: 'M5 3h14v18l-3-2-4 2-4-2-3 2zM9 7h6M9 11h6M9 15h3',
  report: 'M3 3v18h18M7 17v-4m5 4V8m5 9V4',
  staff: 'M15 21v-3c0-5-12-5-12 0v3M13 8a4 4 0 1 1-8 0 4 4 0 0 1 8 0M16 5q6 3 0 6M17 14q5 0 5 6',
  smile: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M8 14q4 6 8 0M9 9h.1m5.9 0h.1',
  bolt: 'M14 2 4 14h7l-1 8 10-12h-7z',
  incoming: 'M18 6 6 18m0-10v10h10', outgoing:'M6 18 18 6m0 10V6H8',
  task: 'M8 5H5v16h14V5h-3 M9 3h6v4H9z M8 14l3 3 5-6',
  cal: 'M4 5h16v16H4z M8 3v5m8-5v5M4 10h16M8 14h1m3 0h1m3 0h.1M8 17h1m3 0h1',
  bank: 'M2 9l10-6 10 6H2M6 12v6m6-6v6m6-6v6M3 21h18',
  pin: 'M16 3l5 5-4 1-4 5v4L6 11h4l5-4zM4 20l6-6',
  chart: 'M4 4v16h16M8 16v-4m5 4V6m5 10V9',
  wallet: 'M18 8V4L4 7v13h16V8H4m16 4h-6v4h6M16 14h.1',
  swap: 'M3 8h17l-4-4M21 16H4l4 4',
  next: 'M9 6l6 6-6 6', back:'M15 6l-6 6 6 6', close:'M6 6l12 12M6 18L18 6',
  info: 'M21 12a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 11v5M12 8h.01',
  focus: 'M3 7h9m4 0h5M3 17h5m4 0h9M16 7a2 2 0 1 1-4 0 2 2 0 1 1 4 0M12 17a2 2 0 1 1-4 0 2 2 0 1 1 4 0',
  filter: 'M3 6h18M6 12h12M9 18h6', search:'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6',
};
const art = {
  sweep: '<path d="M33 5 19 24" stroke="#915637" stroke-width="4" stroke-linecap="round"/><path d="M15 16Q15 24 4 27Q9 37 24 36L27 23Z" fill="#d28a37"/><path d="M13 24l-5 6m10-3-3 7m7-5-1 5" stroke="#fbcb78" stroke-width="2"/><path d="M16 17l10 7" stroke="#ac5134" stroke-width="5" stroke-linecap="round"/>',
  water: '<path d="M20 29V14" stroke="#41654b" stroke-width="3"/><path d="M20 20Q4 20 5 7Q18 5 20 20" fill="#5c9b65"/><path d="M20 16Q19 3 35 4Q34 18 20 16" fill="#82af59"/><path fill="#b5623e" d="M10 23h20l-3 13H13z"/><rect x="8" y="21" width="24" height="6" rx="2" fill="#e2915e"/>',
  package: '<path fill="#bd7742" d="M5 11l15-6 15 6v19l-15 6-15-6z"/><path fill="#ecaa5e" d="M5 11l15 6v19L5 30z"/><path fill="#f9c882" d="M5 11l15-6 15 6-15 6z"/><path fill="#fff3c9" d="M11 9l5-2 15 6v9l-5 2v-9z"/><path stroke="#975933" stroke-width="2" d="M8 25l7 3"/>'
};

function isIllustration(name: keyof typeof paths | keyof typeof art): name is keyof typeof art {
  return name in art;
}

export function agendaIcon(name: keyof typeof paths | keyof typeof art): string {
  const image = isIllustration(name)
    ? `viewBox="0 0 40 40">${art[name]}`
    : `viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[name]}"/>`;
  return `<svg aria-hidden="true" width="18" height="18" ${image}</svg>`;
}

/** Panel dalam bingkai HP. Judul, pemicu dan isi berupa HTML tepercaya. */
export function agendaSheet(title: string, trigger: string, body: string): string {
  return `<details class="agenda-sheet">
    <summary>${trigger}</summary>
    <div class="agenda-panel">
      <div class="agenda-panel-title"><strong>${title}</strong>
        <button class="agenda-close" type="button" aria-label="Tutup">${agendaIcon('close')}</button>
      </div>
      ${body}
    </div>
  </details>`;
}

export function agendaMenu(title: string, icon: 'focus' | 'info' | 'filter', body: string): string {
  return agendaSheet(title, `<span class="agenda-tool">${agendaIcon(icon)}<span>${title}</span></span>`, body);
}
