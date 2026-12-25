// Definisi bersama SVG latar Peta Kos: gradasi tanah/air/atap, pola genteng,
// paving, rumput, bunga, tanaman, tenda pasar, dan simbol pohon/semak/pot.
// Dipakai oleh `mapIllustration.ts` (kanvas 640×240).

export function mapIllustrationDefsSvg(): string {
  return `
    <defs>
      <linearGradient id="mapGrass" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#d8ecb0"/>
        <stop offset="55%" stop-color="#c3e094"/>
        <stop offset="100%" stop-color="#aacd7c"/>
      </linearGradient>
      <linearGradient id="mapWater" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="#b9e8f7"/>
        <stop offset="55%" stop-color="#78cbe8"/>
        <stop offset="100%" stop-color="#4aa4ce"/>
      </linearGradient>
      <linearGradient id="mapRoad" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#7a838e"/>
        <stop offset="45%" stop-color="#646d78"/>
        <stop offset="100%" stop-color="#515963"/>
      </linearGradient>
      <linearGradient id="mapRoof" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#e79a63"/>
        <stop offset="100%" stop-color="#bd5b30"/>
      </linearGradient>
      <linearGradient id="mapRoofBlue" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#9bd3ea"/>
        <stop offset="100%" stop-color="#4a95bd"/>
      </linearGradient>
      <linearGradient id="mapWall" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0%" stop-color="#fbf1dc"/>
        <stop offset="100%" stop-color="#ecd9b4"/>
      </linearGradient>
      <pattern id="mapTiles" width="14" height="8" patternUnits="userSpaceOnUse">
        <path d="M 0 8 Q 7 0 14 8" fill="none" stroke="#8a3c17" stroke-opacity="0.32" stroke-width="1.2"/>
      </pattern>
      <pattern id="mapPaving" width="12" height="8" patternUnits="userSpaceOnUse">
        <path d="M 0 0 H 12 M 0 4 H 12 M 6 0 V 4 M 0 4 V 8 M 12 4 V 8" fill="none" stroke="#b09a6f" stroke-opacity="0.5" stroke-width="0.7"/>
      </pattern>
      <pattern id="mapTufts" width="56" height="40" patternUnits="userSpaceOnUse">
        <g fill="none" stroke="#7fae5a" stroke-width="1.1" stroke-linecap="round" opacity="0.5">
          <path d="M 8 14 q 1 -4 3 -5 M 12 14 q 0 -4 -2 -6"/>
          <path d="M 38 30 q 1 -4 3 -5 M 42 30 q 0 -4 -2 -6"/>
          <path d="M 28 6 q 1 -3 2 -4"/>
          <path d="M 50 16 q 1 -3 2 -4"/>
        </g>
        <g fill="none" stroke="#e2f2bc" stroke-width="1" stroke-linecap="round" opacity="0.55">
          <path d="M 20 28 q 1 -3 3 -4"/>
          <path d="M 44 8 q 1 -3 2 -4"/>
        </g>
      </pattern>
      <pattern id="mapFlowers" width="12" height="8" patternUnits="userSpaceOnUse">
        <circle cx="3" cy="4" r="1.6" fill="#f472b6"/>
        <circle cx="7" cy="2" r="1.4" fill="#fde047"/>
        <circle cx="10" cy="6" r="1.5" fill="#fb923c"/>
      </pattern>
      <pattern id="mapCropLeaf" width="13" height="8" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2.3" fill="#63a84a"/>
        <circle cx="3.2" cy="3" r="1.1" fill="#96cf72"/>
      </pattern>
      <pattern id="mapCropFruit" width="13" height="8" patternUnits="userSpaceOnUse">
        <circle cx="4" cy="4" r="2.2" fill="#5c9f44"/>
        <circle cx="5.4" cy="3" r="1.2" fill="#f97316"/>
      </pattern>
      <pattern id="mapAwningRed" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="4" height="8" fill="#e2604f"/>
        <rect x="4" width="4" height="8" fill="#fbf1dd"/>
      </pattern>
      <pattern id="mapAwningGreen" width="8" height="8" patternUnits="userSpaceOnUse">
        <rect width="4" height="8" fill="#4f9d6c"/>
        <rect x="4" width="4" height="8" fill="#fbf1dd"/>
      </pattern>
      <g id="mapTree">
        <ellipse cx="2" cy="1" rx="13" ry="4" fill="#33401f" opacity="0.22"/>
        <rect x="-2.2" y="-13" width="4.4" height="14" rx="1.8" fill="#7a5230"/>
        <circle cx="-6" cy="-20" r="9" fill="#457f36"/>
        <circle cx="6" cy="-18" r="8.4" fill="#3c7030"/>
        <circle cx="0" cy="-27" r="10" fill="#57973f"/>
        <circle cx="-3.4" cy="-30" r="6" fill="#7bb65a"/>
        <circle cx="4.4" cy="-24" r="5" fill="#69a94f"/>
        <circle cx="0" cy="-34" r="3.6" fill="#8cc46a" opacity="0.8"/>
      </g>
      <g id="mapBush">
        <ellipse cx="1" cy="1" rx="8" ry="2.6" fill="#33401f" opacity="0.18"/>
        <circle cx="-4" cy="-3" r="4.6" fill="#4f8c3c"/>
        <circle cx="3" cy="-4" r="5.4" fill="#3f7832"/>
        <circle cx="0" cy="-7" r="4.6" fill="#63a24a"/>
        <circle cx="-1.4" cy="-8" r="2.6" fill="#82bb60"/>
      </g>
      <g id="mapFlower">
        <circle cx="0" cy="0" r="2" fill="#fff7d6"/>
        <circle cx="0" cy="0" r="1" fill="#f59e0b"/>
      </g>
      <g id="mapPot">
        <path d="M -4 0 H 4 L 2.6 6 H -2.6 Z" fill="#c0663a" stroke="#8f4a27" stroke-width="0.6"/>
        <circle cx="0" cy="-1.6" r="3.6" fill="#5b9a44"/>
        <circle cx="-1.4" cy="-2.6" r="2" fill="#7fbd5c"/>
      </g>
    </defs>`;
}
