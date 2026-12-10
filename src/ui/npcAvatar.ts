// Avatar SVG unik per NPC (anak kos, warga, ojol, rival) untuk HP Juragan & dialog.
// Dipindah dari `JuraganPhoneUI` supaya bisa dipakai modul HP mana pun tanpa
// saling impor. Perilaku tidak diubah, hanya pindah file.

const FEMALE_NAME_RE =
  /dinda|siti|rina|ayu|putri|lestari|nadia|sari|tari|bella|mega|maya|citra|dewi|intan|wulan|nisa|tia|tiara|fitri|zahra|mbah|darmi|dina|luna|rani|siska|vivi|linda|sinta|ani|yuni|laila|farah|amel|cinta|nina|ibu|nenek/i;

/** Avatar SVG data-URL yang deterministik dari nama NPC (warna & aksesori ikut nama). */
export function makeUniqueNpcAvatar(
  name: string,
  role = '',
  shirtColorHex?: number,
  skinColorHex?: number
): string {
  const hash = [...name].reduce((acc, ch) => ((acc * 31 + ch.charCodeAt(0)) >>> 0), 7);
  const isFemale = FEMALE_NAME_RE.test(name);
  const isElder = /mbah|darmi|nenek|pak rt|hendra/i.test(name);
  const isOjol = /ucok|ojol|kurir/i.test(name + ' ' + role);
  const isRival = /melati|saingan|rival/i.test(name + ' ' + role);

  const bgPalette = ['#fde68a', '#bae6fd', '#fbcfe8', '#bbf7d0', '#ddd6fe', '#fed7aa', '#fecdd3', '#a7f3d0'];
  const bg = isOjol ? '#bbf7d0' : isRival ? '#fecdd3' : bgPalette[hash % bgPalette.length];

  const skinPool = ['#f3c6a5', '#e7b18c', '#d89b72', '#f7d2b6'];
  const skin =
    typeof skinColorHex === 'number'
      ? '#' + (skinColorHex & 0xffffff).toString(16).padStart(6, '0')
      : skinPool[hash % skinPool.length];

  const shirtPool = ['#2563eb', '#dc2626', '#059669', '#7c3aed', '#d97706', '#0d9488', '#e11d48', '#334155'];
  const shirt = isOjol
    ? '#16a34a'
    : typeof shirtColorHex === 'number'
      ? '#' + (shirtColorHex & 0xffffff).toString(16).padStart(6, '0')
      : shirtPool[(hash >> 2) % shirtPool.length];

  const hair = isElder ? '#64748b' : ['#1e1b18', '#3b2417', '#27272a', '#4a2c1a'][hash % 4];
  const hasGlasses = /skripsi|kantor|dosen|it|pak rt|hendra|mbah|darmi/i.test(name + ' ' + role) || hash % 5 === 0;
  const hasHijab = isFemale && !isElder && hash % 3 === 0;
  const hasPeci = /pak rt|hendra/i.test(name);
  const hasMustache = !isFemale && (isElder || /ucok|bapak|pak/i.test(name));

  const hairBack = hasHijab
    ? `<ellipse cx="32" cy="36" rx="18" ry="20" fill="${shirt}"/>`
    : isFemale
      ? `<path d="M15 32 C14 14,50 14,49 32 L50 47 C45 50,19 50,14 47 Z" fill="${hair}"/>`
      : `<path d="M17 28 C17 13,47 13,47 28 C44 21,20 21,17 28 Z" fill="${hair}"/>`;

  const hairFront = hasHijab
    ? `<path d="M16 28 C18 14,46 14,48 28 C44 20,20 20,16 28 Z" fill="${shirt}"/>`
    : isFemale
      ? `<path d="M17 26 C20 14,44 14,47 26 C42 20,28 19,17 26 Z" fill="${hair}"/>`
      : hasPeci
        ? `<rect x="19" y="10" width="26" height="11" rx="3" fill="#18181b"/>`
        : `<path d="M18 25 C21 14,43 14,46 25 C40 19,24 19,18 25 Z" fill="${hair}"/>`;

  const glassesSvg = hasGlasses
    ? `<g stroke="#1e293b" stroke-width="1.5" fill="rgba(255,255,255,0.22)"><circle cx="26" cy="30" r="4.2"/><circle cx="38" cy="30" r="4.2"/><line x1="30.2" y1="30" x2="33.8" y2="30"/></g>`
    : '';
  const mustacheSvg = hasMustache
    ? `<path d="M27 36 Q32 34 37 36" stroke="${hair}" stroke-width="2.2" stroke-linecap="round" fill="none"/>`
    : '';
  const smileSvg = isRival
    ? `<path d="M28 39 Q32 37 36 39" stroke="#9f1239" stroke-width="1.6" stroke-linecap="round" fill="none"/>`
    : `<path d="M28 38 Q32 41.5 36 38" stroke="#9a3412" stroke-width="1.6" stroke-linecap="round" fill="none"/>`;

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64"><rect width="64" height="64" rx="32" fill="${bg}"/>${hairBack}<path d="M14 64 C16 49,48 49,50 64 Z" fill="${shirt}"/><rect x="28" y="42" width="8" height="8" rx="3" fill="${skin}"/><circle cx="32" cy="30" r="13.5" fill="${skin}"/>${hairFront}<circle cx="26.5" cy="30" r="1.8" fill="#1e293b"/><circle cx="37.5" cy="30" r="1.8" fill="#1e293b"/>${glassesSvg}${mustacheSvg}${smileSvg}</svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}
