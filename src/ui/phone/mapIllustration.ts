// Ilustrasi latar Peta Kos: satu pemandangan kampung utuh bergaya Harvest Moon
// — kompleks kos menyatu dengan halaman & gerbangnya, jalan kampung, rumah
// seberang, pasar, kebun & danau, laundry, sawah, dan pepohonan. SVG inline
// ringan tanpa library; pin & baris kamar ditumpuk lewat HTML di mapTab.

import { mapIllustrationDefsSvg } from './mapIllustrationDefs.ts';
import { kosCompoundSvg } from './mapIllustrationKos.ts';

export interface MapIllustrationOptions {
  /** Lantai 2 Blok A sudah dibangun. */
  readonly floor2A: boolean;
  /** Lahan Blok B sudah dibeli. */
  readonly blockB: boolean;
  /** Lantai 2 Blok B sudah dibangun. */
  readonly floor2B: boolean;
}

/** Pohon & semak di tepi atas serta pinggir kanan peta. */
function borderTreesSvg(): string {
  return `<g>
    <use href="#mapTree" transform="translate(18 16) scale(0.42)"/>
    <use href="#mapTree" transform="translate(46 14) scale(0.36)"/>
    <use href="#mapTree" transform="translate(78 15) scale(0.4)"/>
    <use href="#mapTree" transform="translate(112 14) scale(0.38)"/>
    <use href="#mapTree" transform="translate(500 15) scale(0.34)"/>
    <use href="#mapTree" transform="translate(628 72) scale(0.5)"/>
    <use href="#mapTree" transform="translate(630 138) scale(0.56)"/>
    <use href="#mapTree" transform="translate(612 158) scale(0.42)"/>
    <use href="#mapBush" transform="translate(126 30) scale(0.8)"/>
    <use href="#mapBush" transform="translate(126 78) scale(0.72)"/>
    <use href="#mapBush" transform="translate(10 136) scale(0.75)"/>
    <use href="#mapBush" transform="translate(12 158) scale(0.68)"/>
    <use href="#mapFlower" transform="translate(10 84)"/>
    <use href="#mapFlower" transform="translate(128 102)"/>
    <use href="#mapFlower" transform="translate(622 50)"/>
    <use href="#mapFlower" transform="translate(502 130)"/>
  </g>`;
}

/** Kebun & Danau (kiri atas) dan Pasar RT 04 (kiri bawah, di tepi jalan). */
function leftAreaSvg(): string {
  return `<g>
    <!-- Danau -->
    <path d="M 14 48 C 14 32 32 22 58 24 C 86 26 108 32 116 48 C 122 62 106 74 82 76 C 56 78 28 74 18 64 C 12 58 13 53 14 48 Z"
      fill="url(#mapWater)" stroke="#3d87ab" stroke-width="2"/>
    <g fill="none" stroke="#eaf9ff" stroke-width="1.6" stroke-linecap="round" opacity="0.6">
      <path d="M 32 40 q 8 -5 16 0"/>
      <path d="M 60 58 q 9 -5 18 0"/>
      <path d="M 84 34 q 6 -4 12 0"/>
      <path d="M 40 64 q 7 -4 14 0"/>
    </g>
    <g fill="#4f9a49">
      <ellipse cx="36" cy="52" rx="6" ry="3"/>
      <ellipse cx="72" cy="40" rx="5" ry="2.6"/>
      <ellipse cx="92" cy="62" rx="5.5" ry="2.8"/>
    </g>
    <g fill="#f7b7c8">
      <circle cx="39" cy="50" r="1.5"/>
      <circle cx="70" cy="38" r="1.3"/>
    </g>
    <g stroke="#4c8a3a" stroke-width="1.4" stroke-linecap="round">
      <path d="M 22 62 v -8 M 26 64 v -9 M 30 63 v -7 M 108 70 v -7 M 112 69 v -8"/>
    </g>
    <!-- Dermaga kecil -->
    <rect x="92" y="44" width="30" height="6" rx="1" fill="#a8794b" stroke="#7a5230" stroke-width="0.8"/>
    <path d="M 100 44 V 50 M 108 44 V 50 M 116 44 V 50" stroke="#7a5230" stroke-width="0.6" opacity="0.6"/>
    <rect x="95" y="50" width="3" height="6" fill="#7a5230"/>
    <rect x="117" y="50" width="3" height="6" fill="#7a5230"/>

    <!-- Bedeng kebun -->
    <path d="M 14 83 H 126 M 14 132 H 126 M 14 83 V 132 M 126 83 V 132" fill="none" stroke="#b08a5c" stroke-width="1.2" opacity="0.8"/>
    <rect x="18" y="86" width="104" height="12" rx="3" fill="#7b5432" stroke="#5f3f24" stroke-width="0.8"/>
    <rect x="21" y="88" width="98" height="8" rx="2" fill="#946a43"/>
    <rect x="22" y="88" width="96" height="8" rx="2" fill="url(#mapCropLeaf)"/>
    <rect x="18" y="102" width="104" height="12" rx="3" fill="#7b5432" stroke="#5f3f24" stroke-width="0.8"/>
    <rect x="21" y="104" width="98" height="8" rx="2" fill="#946a43"/>
    <rect x="22" y="104" width="96" height="8" rx="2" fill="url(#mapCropFruit)"/>
    <rect x="18" y="118" width="104" height="12" rx="3" fill="#7b5432" stroke="#5f3f24" stroke-width="0.8"/>
    <rect x="21" y="120" width="98" height="8" rx="2" fill="#946a43"/>
    <rect x="22" y="120" width="96" height="8" rx="2" fill="url(#mapCropLeaf)"/>
    <g transform="translate(110 84)">
      <path d="M 0 0 V 14 M -6 5 H 6" stroke="#8b5e3c" stroke-width="1.4" stroke-linecap="round"/>
      <circle cx="0" cy="1" r="3.4" fill="#f2d7a0" stroke="#b0895a" stroke-width="0.6"/>
      <path d="M -5 0 H 5 L 0 -5 Z" fill="#c9a25a"/>
    </g>

    <!-- Pasar RT 04: dua lapak beratap tenda -->
    <ellipse cx="36" cy="158" rx="34" ry="4" fill="#33401f" opacity="0.16"/>
    <rect x="10" y="144" width="3" height="14" fill="#8b5e3c"/>
    <rect x="60" y="144" width="3" height="14" fill="#8b5e3c"/>
    <path d="M 6 144 L 14 132 H 58 L 66 144 Z" fill="url(#mapAwningRed)" stroke="#a2483a" stroke-width="1"/>
    <rect x="12" y="145" width="48" height="10" rx="1.5" fill="#b98b4f" stroke="#8a6234" stroke-width="0.8"/>
    <g>
      <circle cx="20" cy="149" r="2.2" fill="#f472b6"/>
      <circle cx="26" cy="149" r="2.2" fill="#fbbf24"/>
      <circle cx="32" cy="149" r="2.2" fill="#84cc16"/>
      <circle cx="38" cy="149" r="2.2" fill="#ef4444"/>
      <circle cx="44" cy="149" r="2.2" fill="#f97316"/>
      <circle cx="50" cy="149" r="2.2" fill="#84cc16"/>
    </g>
    <rect x="14" y="154" width="12" height="5" rx="1" fill="#c98c52"/>
    <rect x="46" y="154" width="12" height="5" rx="1" fill="#c98c52"/>
    <ellipse cx="98" cy="158" rx="32" ry="4" fill="#33401f" opacity="0.16"/>
    <rect x="72" y="144" width="3" height="14" fill="#8b5e3c"/>
    <rect x="118" y="144" width="3" height="14" fill="#8b5e3c"/>
    <path d="M 68 144 L 76 132 H 114 L 124 144 Z" fill="url(#mapAwningGreen)" stroke="#3e7f54" stroke-width="1"/>
    <rect x="74" y="145" width="44" height="10" rx="1.5" fill="#b98b4f" stroke="#8a6234" stroke-width="0.8"/>
    <g fill="#fbbf24">
      <circle cx="82" cy="149" r="2"/>
      <circle cx="90" cy="149" r="2"/>
      <circle cx="98" cy="149" r="2"/>
      <circle cx="106" cy="149" r="2"/>
      <circle cx="112" cy="149" r="2"/>
    </g>
    <rect x="78" y="154" width="12" height="5" rx="1" fill="#c98c52"/>
    <rect x="106" y="154" width="12" height="5" rx="1" fill="#c98c52"/>
  </g>`;
}

/** Sawah (kanan atas) dan bangunan Laundry (kanan tengah). */
function rightAreaSvg(): string {
  const riceRows = [24, 36, 48]
    .map(
      (y) =>
        `<g fill="none" stroke="#6fa54a" stroke-width="1.2" stroke-linecap="round" opacity="0.85">
          <path d="M 524 ${y} v 3 M 534 ${y} v 3 M 544 ${y} v 3 M 554 ${y} v 3 M 564 ${y} v 3 M 574 ${y} v 3 M 584 ${y} v 3 M 594 ${y} v 3 M 604 ${y} v 3 M 614 ${y} v 3"/>
        </g>`
    )
    .join('');
  return `<g>
    <!-- Sawah bertingkat -->
    <rect x="512" y="14" width="122" height="44" rx="5" fill="#c3dc93" stroke="#a8c17a" stroke-width="1"/>
    <rect x="518" y="19" width="110" height="10" rx="2" fill="#a7d073"/>
    <rect x="518" y="31" width="110" height="10" rx="2" fill="#9bc767"/>
    <rect x="518" y="43" width="110" height="10" rx="2" fill="#a7d073"/>
    ${riceRows}

    <!-- Laundry -->
    <ellipse cx="560" cy="118" rx="54" ry="7" fill="#33401f" opacity="0.16"/>
    <rect x="514" y="84" width="92" height="30" fill="#eef5f9" stroke="#7f9aaa" stroke-width="1.4"/>
    <rect x="514" y="108" width="92" height="6" fill="#d4e4ec"/>
    <path d="M 504 86 L 532 56 H 590 L 616 86 Z" fill="url(#mapRoofBlue)" stroke="#2f7399" stroke-width="1.5" stroke-linejoin="round"/>
    <path d="M 504 86 L 532 56 H 590 L 616 86 Z" fill="url(#mapTiles)"/>
    <path d="M 532 56 H 590" stroke="#d3f0fb" stroke-width="1.8" stroke-linecap="round" opacity="0.75"/>
    <path d="M 504 86 H 616" stroke="#245b7a" stroke-width="2" opacity="0.35"/>
    <g fill="#cfeaf6" stroke="#5f93ad" stroke-width="1.1">
      <rect x="524" y="90" width="22" height="16" rx="2"/>
      <rect x="552" y="90" width="22" height="16" rx="2"/>
    </g>
    <g fill="none" stroke="#3f8cb2" stroke-width="1.4">
      <circle cx="535" cy="98" r="4.4"/>
      <circle cx="563" cy="98" r="4.4"/>
    </g>
    <rect x="582" y="92" width="13" height="22" rx="1.5" fill="#a9d3e4" stroke="#5f93ad" stroke-width="1"/>
    <rect x="546" y="70" width="24" height="8" rx="1.5" fill="#f7ead0" stroke="#9c7a4c" stroke-width="0.9"/>
    <rect x="510" y="114" width="100" height="8" fill="#e7d5ad" stroke="#c2a878" stroke-width="0.7"/>
    <rect x="510" y="114" width="100" height="8" fill="url(#mapPaving)"/>
  </g>`;
}

/** Trotoar, jalan aspal kampung, zebra cross depan gerbang, & lampu jalan. */
function roadSvg(): string {
  return `<g>
    <rect x="0" y="160" width="640" height="8" fill="#e7d8b8"/>
    <rect x="0" y="160" width="640" height="8" fill="url(#mapPaving)"/>
    <path d="M 0 160 H 640" stroke="#c6b38a" stroke-width="1.2"/>
    <path d="M 0 168 H 640" stroke="#b09a6f" stroke-width="1.2"/>

    <rect x="0" y="168" width="640" height="30" fill="url(#mapRoad)"/>
    <path d="M 0 169.4 H 640" stroke="#ffffff" stroke-opacity="0.22" stroke-width="1.4"/>
    <rect x="0" y="171" width="640" height="1.2" fill="#e8edf2" opacity="0.4"/>
    <rect x="0" y="194" width="640" height="1.2" fill="#e8edf2" opacity="0.4"/>
    <path d="M 2 183 H 638" stroke="#f4e7c3" stroke-width="2.2" stroke-dasharray="14 12" stroke-linecap="round" opacity="0.85"/>
    <g fill="#f3f5f7" opacity="0.85">
      <rect x="303" y="172" width="5" height="22"/>
      <rect x="311" y="172" width="5" height="22"/>
      <rect x="319" y="172" width="5" height="22"/>
      <rect x="327" y="172" width="5" height="22"/>
      <rect x="335" y="172" width="5" height="22"/>
    </g>

    <rect x="0" y="198" width="640" height="8" fill="#e7d8b8"/>
    <rect x="0" y="198" width="640" height="8" fill="url(#mapPaving)"/>
    <path d="M 0 198 H 640" stroke="#b09a6f" stroke-width="1.2"/>
    <path d="M 0 206 H 640" stroke="#c6b38a" stroke-width="1.2"/>

    <!-- Lampu jalan -->
    <rect x="126" y="132" width="2.2" height="30" rx="1" fill="#4b5563"/>
    <circle cx="127" cy="130" r="8" fill="#fde68a" opacity="0.2"/>
    <circle cx="127" cy="130" r="3.4" fill="#fde68a" stroke="#6b7280" stroke-width="1"/>
    <rect x="505" y="132" width="2.2" height="30" rx="1" fill="#4b5563"/>
    <circle cx="506" cy="130" r="8" fill="#fde68a" opacity="0.2"/>
    <circle cx="506" cy="130" r="3.4" fill="#fde68a" stroke="#6b7280" stroke-width="1"/>
  </g>`;
}

/** Rumah Juragan & Warung Bu Dewi di seberang jalan + pepohonan pinggir. */
function southLotsSvg(): string {
  return `<g>
    <rect x="0" y="206" width="640" height="34" fill="#c6de96"/>
    <path d="M 0 209 H 232 M 332 209 H 348 M 432 209 H 640" stroke="#c7b48d" stroke-width="2.4"/>

    <!-- Rumah Juragan -->
    <path d="M 232 209 H 268 M 292 209 H 332" stroke="#b5946a" stroke-width="2.2"/>
    <path d="M 268 209 V 215 M 292 209 V 215" stroke="#8f6f49" stroke-width="2"/>
    <rect x="274" y="209" width="12" height="14" fill="#e7d5ad" opacity="0.85"/>
    <ellipse cx="280" cy="238" rx="52" ry="5" fill="#33401f" opacity="0.16"/>
    <rect x="244" y="222" width="72" height="16" fill="#f6e8cd" stroke="#b08a5c" stroke-width="1.2"/>
    <path d="M 236 223 L 252 210 H 308 L 324 223 Z" fill="url(#mapRoof)" stroke="#8a4322" stroke-width="1.3" stroke-linejoin="round"/>
    <path d="M 236 223 L 252 210 H 308 L 324 223 Z" fill="url(#mapTiles)"/>
    <path d="M 252 210 H 308" stroke="#ffd3a8" stroke-width="1.5" stroke-linecap="round" opacity="0.6"/>
    <rect x="274" y="226" width="12" height="12" rx="1" fill="#8b5e3c" stroke="#6f4a28" stroke-width="0.8"/>
    <rect x="254" y="226" width="12" height="8" rx="1" fill="#bfe3f2" stroke="#7d9aa8" stroke-width="0.8"/>
    <rect x="294" y="226" width="12" height="8" rx="1" fill="#bfe3f2" stroke="#7d9aa8" stroke-width="0.8"/>

    <!-- Warung Pecel Bu Dewi -->
    <ellipse cx="390" cy="238" rx="46" ry="5" fill="#33401f" opacity="0.16"/>
    <rect x="356" y="222" width="3" height="16" fill="#8b5e3c"/>
    <rect x="421" y="222" width="3" height="16" fill="#8b5e3c"/>
    <path d="M 350 222 L 362 210 H 418 L 430 222 Z" fill="url(#mapAwningRed)" stroke="#a2483a" stroke-width="1.2"/>
    <path d="M 350 222 H 430" stroke="#8a3c2e" stroke-width="1.6" opacity="0.5"/>
    <rect x="360" y="223" width="58" height="10" rx="1.5" fill="#b0743f" stroke="#8a5a30" stroke-width="0.8"/>
    <g fill="#fef3c7">
      <circle cx="372" cy="228" r="2.2"/>
      <circle cx="382" cy="228" r="2.2"/>
      <circle cx="392" cy="228" r="2.2"/>
      <circle cx="402" cy="228" r="2.2"/>
    </g>
    <circle cx="390" cy="214" r="2.6" fill="#fde68a" stroke="#d97706" stroke-width="0.8"/>
    <g fill="#8b5e3c">
      <circle cx="366" cy="237" r="2.2"/>
      <circle cx="376" cy="237" r="2.2"/>
      <circle cx="406" cy="237" r="2.2"/>
      <circle cx="416" cy="237" r="2.2"/>
    </g>

    <!-- Pepohonan & semak seberang jalan -->
    <use href="#mapTree" transform="translate(16 226) scale(0.5)"/>
    <use href="#mapTree" transform="translate(92 234) scale(0.56)"/>
    <use href="#mapTree" transform="translate(168 226) scale(0.48)"/>
    <use href="#mapTree" transform="translate(214 236) scale(0.42)"/>
    <use href="#mapTree" transform="translate(462 234) scale(0.5)"/>
    <use href="#mapTree" transform="translate(534 226) scale(0.54)"/>
    <use href="#mapTree" transform="translate(598 234) scale(0.52)"/>
    <use href="#mapBush" transform="translate(48 236) scale(0.8)"/>
    <use href="#mapBush" transform="translate(132 234) scale(0.72)"/>
    <use href="#mapBush" transform="translate(446 238) scale(0.7)"/>
    <use href="#mapBush" transform="translate(568 238) scale(0.75)"/>

    <!-- Kompas kecil -->
    <g transform="translate(622 226)" opacity="0.9">
      <circle r="8.5" fill="#fff8e6" stroke="#b98b4f" stroke-width="1.3"/>
      <path d="M 0 -6 L 2 2 L 0 0.8 L -2 2 Z" fill="#d9534f"/>
      <path d="M 0 6 L 1.4 0 L -1.4 0 Z" fill="#6b4a2b"/>
    </g>
  </g>`;
}

/** SVG latar peta (viewBox 640×240) — dekoratif, pin & tombol ada di atasnya. */
export function renderMapIllustration(opts: MapIllustrationOptions): string {
  return `
    <svg class="map-art" viewBox="0 0 640 240" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      ${mapIllustrationDefsSvg()}
      <rect width="640" height="240" fill="url(#mapGrass)"/>
      <ellipse cx="128" cy="34" rx="96" ry="30" fill="#e6f4c4" opacity="0.35"/>
      <ellipse cx="536" cy="192" rx="112" ry="26" fill="#a4cf78" opacity="0.3"/>
      <ellipse cx="302" cy="212" rx="182" ry="16" fill="#b7d88a" opacity="0.25"/>
      <rect width="640" height="240" fill="url(#mapTufts)"/>
      ${borderTreesSvg()}
      ${leftAreaSvg()}
      ${rightAreaSvg()}
      ${kosCompoundSvg({ floor2A: opts.floor2A, blockB: opts.blockB, floor2B: opts.floor2B })}
      ${roadSvg()}
      ${southLotsSvg()}
    </svg>`;
}
