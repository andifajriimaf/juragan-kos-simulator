// Bagian SVG kompleks Kos untuk latar Peta Kos: pagar halaman, Blok A, Blok B
// (atau lahan kosong sebelum dibeli), teras, halaman, dan gerbang — digambar
// menyatu dengan pemandangan lain di kanvas 640×240 milik `mapIllustration.ts`.

export interface KosCompoundOptions {
  /** Lantai 2 Blok A sudah dibangun. */
  readonly floor2A: boolean;
  /** Lahan Blok B sudah dibeli. */
  readonly blockB: boolean;
  /** Lantai 2 Blok B sudah dibangun. */
  readonly floor2B: boolean;
}

const WALL_W = 156;
const WALL_A_X = 148;
const WALL_B_X = 322;

function roofSvg(wallX: number, eaveY: number, ridgeY: number): string {
  const eaveL = wallX - 8;
  const eaveR = wallX + WALL_W + 8;
  const ridgeL = wallX + 26;
  const ridgeR = wallX + WALL_W - 26;
  return `
    <path d="M ${eaveL} ${eaveY} L ${ridgeL} ${ridgeY} H ${ridgeR} L ${eaveR} ${eaveY} Z" fill="url(#mapRoof)" stroke="#8a4322" stroke-width="1.6" stroke-linejoin="round"/>
    <path d="M ${eaveL} ${eaveY} L ${ridgeL} ${ridgeY} H ${ridgeR} L ${eaveR} ${eaveY} Z" fill="url(#mapTiles)"/>
    <path d="M ${ridgeL} ${ridgeY} H ${ridgeR}" stroke="#ffd3a8" stroke-width="2" stroke-linecap="round" opacity="0.6"/>
    <path d="M ${eaveL} ${eaveY} H ${eaveR}" stroke="#6d3216" stroke-width="2.4" opacity="0.32"/>`;
}

function wallSvg(wallX: number, topY: number, height: number): string {
  return `
    <rect x="${wallX}" y="${topY}" width="${WALL_W}" height="${height}" fill="url(#mapWall)" stroke="#b08a5c" stroke-width="1.4"/>
    <rect x="${wallX}" y="${topY}" width="6" height="${height}" fill="#4a3418" opacity="0.12"/>
    <rect x="${wallX + WALL_W - 5}" y="${topY}" width="5" height="${height}" fill="#ffffff" opacity="0.14"/>`;
}

function baseSvg(wallX: number): string {
  return `<rect x="${wallX}" y="106" width="${WALL_W}" height="6" fill="#d5bd94"/>
    <path d="M ${wallX} 106 H ${wallX + WALL_W}" stroke="#9d7b4f" stroke-width="1" opacity="0.55"/>`;
}

/** Satu blok kos: atap genteng + fasad 1–2 lantai (baris kamarnya ditumpuk HTML). */
function blockSvg(wallX: number, floor2: boolean): string {
  const shadow = `<ellipse cx="${wallX + WALL_W / 2}" cy="113" rx="${WALL_W / 2 + 10}" ry="8" fill="#33401f" opacity="0.15"/>`;
  if (floor2) {
    return `<g>${shadow}${wallSvg(wallX, 46, 36)}${wallSvg(wallX, 80, 32)}${baseSvg(wallX)}
      <rect x="${wallX - 4}" y="77" width="${WALL_W + 8}" height="5" rx="1.5" fill="#d3b98f" stroke="#a58255" stroke-width="0.8"/>
      <rect x="${wallX - 4}" y="81" width="${WALL_W + 8}" height="2" fill="#5c3f20" opacity="0.22"/>
      ${roofSvg(wallX, 48, 16)}
    </g>`;
  }
  return `<g>${shadow}${wallSvg(wallX, 80, 32)}${baseSvg(wallX)}${roofSvg(wallX, 82, 40)}</g>`;
}

/** Lahan Blok B yang belum dibeli: rerumputan berpagar & papan "dijual". */
function vacantLotSvg(): string {
  return `<g>
    <rect x="336" y="76" width="142" height="40" rx="4" fill="#c2da90" stroke="#9fbd76" stroke-width="1.4" stroke-dasharray="5 4"/>
    <use href="#mapBush" transform="translate(356 102) scale(0.95)"/>
    <use href="#mapBush" transform="translate(462 96) scale(0.8)"/>
    <use href="#mapBush" transform="translate(444 108) scale(0.62)"/>
    <rect x="392" y="80" width="30" height="9" rx="1.5" fill="#f7ead0" stroke="#9c7a4c" stroke-width="1"/>
    <path d="M 396 85 H 418" stroke="#b25b3d" stroke-width="1.4"/>
    <rect x="405" y="89" width="2.6" height="22" fill="#8b5e3c"/>
    <path d="M 340 113 H 474" stroke="#b99a68" stroke-width="1" stroke-dasharray="3 5" opacity="0.8"/>
  </g>`;
}

/** Teras batu di depan tiap blok + jalan setapak dari gerbang ke bangunan. */
function terracesSvg(hasBlockB: boolean): string {
  const terraceB = hasBlockB
    ? `<rect x="320" y="112" width="160" height="9" fill="#e7d5ad" stroke="#c2a878" stroke-width="0.8"/>
       <rect x="320" y="112" width="160" height="9" fill="url(#mapPaving)"/>`
    : '';
  return `<g>
    <rect x="146" y="112" width="160" height="9" fill="#e7d5ad" stroke="#c2a878" stroke-width="0.8"/>
    <rect x="146" y="112" width="160" height="9" fill="url(#mapPaving)"/>
    ${terraceB}
    <path d="M 307 112 H 333 L 338 152 H 302 Z" fill="#e7d5ad" stroke="#c2a878" stroke-width="0.8"/>
    <path d="M 307 112 H 333 L 338 152 H 302 Z" fill="url(#mapPaving)"/>
    <rect x="302" y="152" width="36" height="8" fill="#e7d5ad" stroke="#c2a878" stroke-width="0.8"/>
  </g>`;
}

/** Halaman kos: jemuran, pot teras, kendaraan parkir, & bedeng bunga pagar. */
function yardSvg(hasBlockB: boolean): string {
  const potsB = hasBlockB
    ? `<use href="#mapPot" transform="translate(327 120)"/><use href="#mapPot" transform="translate(475 120)"/>`
    : '';
  const bikeB = hasBlockB
    ? `<g transform="translate(360 122)">
        <ellipse cx="14" cy="17" rx="15" ry="2.8" fill="#2f3a1c" opacity="0.18"/>
        <circle cx="4" cy="13" r="3.2" fill="#2a2a2a"/><circle cx="4" cy="13" r="1.3" fill="#9aa0a6"/>
        <circle cx="22" cy="13" r="3.2" fill="#2a2a2a"/><circle cx="22" cy="13" r="1.3" fill="#9aa0a6"/>
        <path d="M 4 13 L 10 7 H 18 L 22 13 Z" fill="#4f8fb5" stroke="#2f6788" stroke-width="0.8"/>
        <path d="M 9 7 H 17" stroke="#3b2c20" stroke-width="2" stroke-linecap="round"/>
        <path d="M 20 7 L 23 3" stroke="#4b5563" stroke-width="1.3" stroke-linecap="round"/>
      </g>`
    : '';
  return `<g>
    <!-- Jemuran halaman -->
    <path d="M 164 126 V 146 M 216 126 V 146" stroke="#8b5e3c" stroke-width="1.8" stroke-linecap="round"/>
    <path d="M 164 130 Q 190 134 216 130" fill="none" stroke="#efe8d3" stroke-width="1"/>
    <path d="M 172 132 h 8 l 1 9 h -10 Z" fill="#9fc8ea" stroke="#6d93b3" stroke-width="0.6"/>
    <path d="M 187 133 h 9 v 8 h -9 Z" fill="#f6e3c2" stroke="#c0a371" stroke-width="0.6"/>
    <path d="M 201 132 h 8 l 2 10 h -12 Z" fill="#f2b8c6" stroke="#c48092" stroke-width="0.6"/>
    <!-- Kendaraan parkir -->
    <g transform="translate(246 122)">
      <ellipse cx="14" cy="17" rx="15" ry="2.8" fill="#2f3a1c" opacity="0.18"/>
      <circle cx="4" cy="13" r="3.2" fill="#2a2a2a"/><circle cx="4" cy="13" r="1.3" fill="#9aa0a6"/>
      <circle cx="22" cy="13" r="3.2" fill="#2a2a2a"/><circle cx="22" cy="13" r="1.3" fill="#9aa0a6"/>
      <path d="M 4 13 L 10 7 H 18 L 22 13 Z" fill="#c94f3d" stroke="#8a3024" stroke-width="0.8"/>
      <path d="M 9 7 H 17" stroke="#3b2c20" stroke-width="2" stroke-linecap="round"/>
      <path d="M 20 7 L 23 3" stroke="#4b5563" stroke-width="1.3" stroke-linecap="round"/>
    </g>
    ${bikeB}
    <!-- Pot tanaman di depan teras -->
    <use href="#mapPot" transform="translate(152 120)"/>
    <use href="#mapPot" transform="translate(299 120)"/>
    ${potsB}
    <!-- Bedeng bunga di sepanjang pagar depan -->
    <rect x="150" y="141" width="134" height="8" rx="4" fill="#7d5836"/>
    <rect x="152" y="142.5" width="130" height="5" rx="2.5" fill="url(#mapFlowers)"/>
    <rect x="354" y="141" width="128" height="8" rx="4" fill="#7d5836"/>
    <rect x="356" y="142.5" width="124" height="5" rx="2.5" fill="url(#mapFlowers)"/>
    <use href="#mapBush" transform="translate(150 151) scale(0.7)"/>
    <use href="#mapBush" transform="translate(486 151) scale(0.7)"/>
  </g>`;
}

/** Pagar depan kos (bata rendah) + gerbang beratap di tengah halaman. */
function frontWallAndGateSvg(): string {
  const pillarsLeft = [134, 166, 198, 230, 262];
  const pillarsRight = [352, 384, 416, 448, 480];
  const pillarSvg = (xs: readonly number[], offset: number): string =>
    xs
      .map(
        (x) =>
          `<rect x="${x}" y="${150 + offset}" width="5" height="${11 - offset}" fill="#c9b389"/><rect x="${x - 1}" y="${148.5 + offset}" width="7" height="3" rx="1" fill="#b97a4a"/>`
      )
      .join('');
  return `<g>
    <rect x="131" y="152" width="167" height="8" fill="#d9c8a4" stroke="#a98a5f" stroke-width="1"/>
    <rect x="342" y="152" width="157" height="8" fill="#d9c8a4" stroke="#a98a5f" stroke-width="1"/>
    ${pillarSvg(pillarsLeft, 0)}
    ${pillarSvg(pillarsRight, 0)}
    <!-- Gerbang kos -->
    <ellipse cx="320" cy="161" rx="34" ry="4" fill="#33401f" opacity="0.16"/>
    <rect x="294" y="130" width="8" height="31" fill="#cfb591" stroke="#9c7a4c" stroke-width="1"/>
    <rect x="338" y="130" width="8" height="31" fill="#cfb591" stroke="#9c7a4c" stroke-width="1"/>
    <rect x="293" y="128" width="10" height="4" rx="1" fill="#b97a4a"/>
    <rect x="337" y="128" width="10" height="4" rx="1" fill="#b97a4a"/>
    <path d="M 286 134 L 304 118 H 336 L 354 134 Z" fill="url(#mapRoof)" stroke="#8a4322" stroke-width="1.4" stroke-linejoin="round"/>
    <path d="M 286 134 L 304 118 H 336 L 354 134 Z" fill="url(#mapTiles)"/>
    <path d="M 304 118 H 336" stroke="#ffd3a8" stroke-width="1.8" stroke-linecap="round" opacity="0.6"/>
    <rect x="310" y="133" width="20" height="8" rx="1.5" fill="#f7ead0" stroke="#9c7a4c" stroke-width="1"/>
    <circle cx="320" cy="137" r="1.6" fill="#4d7c2f"/>
    <rect x="303" y="142" width="16" height="18" fill="#9c6b3e" stroke="#6f4a28" stroke-width="1"/>
    <rect x="321" y="142" width="16" height="18" fill="#9c6b3e" stroke="#6f4a28" stroke-width="1"/>
    <path d="M 307 144 V 158 M 311 144 V 158 M 315 144 V 158 M 325 144 V 158 M 329 144 V 158 M 333 144 V 158" stroke="#7a5230" stroke-width="0.8" opacity="0.7"/>
  </g>`;
}

/** Seluruh kompleks kos: pagar halaman, blok kamar, teras, halaman, & gerbang. */
export function kosCompoundSvg(opts: KosCompoundOptions): string {
  const hedgeBumps = [150, 182, 214, 246, 278, 310, 342, 374, 406, 438, 470, 492]
    .map((x) => `<circle cx="${x}" cy="14" r="5.5"/>`)
    .join('');
  return `<g>
    <!-- Pagar belakang (pohon pagar) & tembok samping -->
    <rect x="131" y="11" width="368" height="12" rx="6" fill="#5d9647"/>
    <rect x="131" y="18" width="368" height="4" rx="2" fill="#477a37" opacity="0.65"/>
    <g fill="#6fa955">${hedgeBumps}</g>
    <rect x="131" y="20" width="6" height="136" fill="#d9c8a4" stroke="#a98a5f" stroke-width="1"/>
    <rect x="493" y="20" width="6" height="136" fill="#d9c8a4" stroke="#a98a5f" stroke-width="1"/>
    <!-- Halaman dalam pagar -->
    <rect x="137" y="22" width="356" height="131" fill="#cbe29c" opacity="0.72"/>
    ${opts.blockB ? '' : `<path d="M 330 98 V 152" stroke="#9c7a4c" stroke-width="1.4"/><path d="M 330 110 H 350 M 330 124 H 350 M 330 138 H 350" stroke="#9c7a4c" stroke-width="1"/>`}
    ${blockSvg(WALL_A_X, opts.floor2A)}
    ${opts.blockB ? blockSvg(WALL_B_X, opts.floor2B) : vacantLotSvg()}
    ${terracesSvg(opts.blockB)}
    ${yardSvg(opts.blockB)}
    ${frontWallAndGateSvg()}
  </g>`;
}
