// Ilustrasi latar Peta Kos bergaya Harvest Moon: jalan setapak, rerumputan,
// pepohonan, kolam/danau, serta siluet bangunan tiap zona. SVG inline ringan,
// tanpa library tambahan; semua pin interaktif ditumpuk lewat HTML di mapTab.

/** SVG latar peta (viewBox 640×256) — dekoratif, pin & tombol ada di atasnya. */
export function renderMapIllustration(): string {
  return `
    <svg class="map-art" viewBox="0 0 640 256" preserveAspectRatio="none" aria-hidden="true" focusable="false">
      <defs>
        <linearGradient id="mapGrass" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#d9efae"/>
          <stop offset="100%" stop-color="#b6dc8c"/>
        </linearGradient>
        <linearGradient id="mapWater" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="#a5e2f2"/>
          <stop offset="100%" stop-color="#4faed6"/>
        </linearGradient>
        <linearGradient id="mapRoof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#e88a4f"/>
          <stop offset="100%" stop-color="#c55d32"/>
        </linearGradient>
        <linearGradient id="mapBlueRoof" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="#7cc7e8"/>
          <stop offset="100%" stop-color="#3f93bf"/>
        </linearGradient>
        <g id="mapTree">
          <rect x="-3" y="6" width="6" height="11" rx="2" fill="#8b5e3c"/>
          <circle cx="0" cy="0" r="12" fill="#5b9743"/>
          <circle cx="-5" cy="-4" r="8" fill="#76b657"/>
          <circle cx="5" cy="-2" r="7" fill="#4b8738"/>
        </g>
        <g id="mapBush">
          <circle cx="-5" cy="0" r="5" fill="#6ea94d"/>
          <circle cx="3" cy="-1" r="6" fill="#57913f"/>
          <circle cx="7" cy="2" r="4" fill="#79b85a"/>
        </g>
        <g id="mapFlower">
          <circle cx="0" cy="0" r="2.2" fill="#fff7d6"/>
          <circle cx="0" cy="0" r="1" fill="#f59e0b"/>
        </g>
      </defs>

      <rect width="640" height="256" fill="url(#mapGrass)"/>
      <ellipse cx="142" cy="42" rx="132" ry="48" fill="#e8f5c8" opacity="0.52"/>
      <ellipse cx="514" cy="222" rx="138" ry="44" fill="#a4d07a" opacity="0.34"/>
      <ellipse cx="336" cy="166" rx="146" ry="70" fill="#d0e9aa" opacity="0.45"/>
      <ellipse cx="60" cy="230" rx="78" ry="32" fill="#a9d27f" opacity="0.35"/>

      <!-- Jalan setapak tanah yang menghubungkan tiap zona -->
      <path d="M 36 112 C 98 104 154 130 210 158 C 254 180 288 198 322 202 C 376 203 424 182 470 168 C 514 155 536 128 534 96"
        fill="none" stroke="#c7aa70" stroke-width="21" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 36 112 C 98 104 154 130 210 158 C 254 180 288 198 322 202 C 376 203 424 182 470 168 C 514 155 536 128 534 96"
        fill="none" stroke="#f1e0b5" stroke-width="14" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M 322 202 C 324 220 320 238 318 256"
        fill="none" stroke="#c7aa70" stroke-width="21" stroke-linecap="round"/>
      <path d="M 322 202 C 324 220 320 238 318 256"
        fill="none" stroke="#f1e0b5" stroke-width="14" stroke-linecap="round"/>
      <path d="M 210 158 C 188 152 166 142 146 132"
        fill="none" stroke="#c7aa70" stroke-width="10" stroke-linecap="round"/>
      <path d="M 210 158 C 188 152 166 142 146 132"
        fill="none" stroke="#f1e0b5" stroke-width="5.5" stroke-linecap="round"/>
      <path d="M 154 146 C 146 160 140 176 142 192"
        fill="none" stroke="#c7aa70" stroke-width="9" stroke-linecap="round"/>
      <path d="M 154 146 C 146 160 140 176 142 192"
        fill="none" stroke="#f1e0b5" stroke-width="4.5" stroke-linecap="round"/>
      <g fill="#e0c691" opacity="0.8">
        <ellipse cx="104" cy="123" rx="4" ry="2.2"/>
        <ellipse cx="176" cy="147" rx="4" ry="2.2"/>
        <ellipse cx="258" cy="187" rx="4" ry="2.2"/>
        <ellipse cx="380" cy="195" rx="4" ry="2.2"/>
        <ellipse cx="452" cy="176" rx="4" ry="2.2"/>
        <ellipse cx="516" cy="140" rx="4" ry="2.2"/>
      </g>

      <!-- Danau & kebun di petak kiri-bawah -->
      <path d="M 62 184 C 76 156 130 152 160 168 C 192 184 196 218 166 234 C 136 250 82 242 62 220 C 52 208 54 194 62 184 Z"
        fill="url(#mapWater)" stroke="#348cb2" stroke-width="3"/>
      <g fill="none" stroke="#e6f8ff" stroke-width="2" stroke-linecap="round" opacity="0.65">
        <path d="M 82 196 C 92 190 102 190 112 196"/>
        <path d="M 126 214 C 136 208 148 208 158 214"/>
        <path d="M 88 224 C 96 220 104 220 112 223"/>
      </g>
      <g fill="#5aa64a">
        <ellipse cx="112" cy="186" rx="8" ry="4"/>
        <ellipse cx="148" cy="228" rx="7" ry="3.5"/>
        <ellipse cx="90" cy="212" rx="6" ry="3"/>
      </g>
      <g fill="#f7b7c8">
        <circle cx="112" cy="184" r="2"/>
        <circle cx="148" cy="226" r="1.8"/>
      </g>
      <g fill="none" stroke="#7a5230" stroke-width="3" stroke-linecap="round">
        <path d="M 72 232 L 72 216"/>
        <path d="M 80 238 L 80 218"/>
        <path d="M 166 226 L 166 210"/>
        <path d="M 60 178 L 60 164"/>
      </g>
      <g>
        <rect x="140" y="180" width="66" height="12" rx="2" fill="#a8794b"/>
        <rect x="144" y="196" width="66" height="12" rx="2" fill="#a8794b"/>
        <rect x="148" y="212" width="66" height="12" rx="2" fill="#a8794b"/>
        <g fill="#5aa64a">
          <circle cx="150" cy="186" r="3"/><circle cx="164" cy="186" r="3"/><circle cx="178" cy="186" r="3"/>
          <circle cx="154" cy="202" r="3"/><circle cx="168" cy="202" r="3"/><circle cx="182" cy="202" r="3"/>
          <circle cx="158" cy="218" r="3"/><circle cx="172" cy="218" r="3"/><circle cx="186" cy="218" r="3"/>
        </g>
        <g fill="#f97316">
          <circle cx="150" cy="184" r="1.5"/><circle cx="168" cy="200" r="1.5"/><circle cx="172" cy="216" r="1.5"/>
        </g>
      </g>

      <!-- Pasar RT 04: deretan tenda & peti dagangan -->
      <g>
        <rect x="22" y="86" width="34" height="26" rx="2" fill="#f6d8a5" stroke="#b98b4f" stroke-width="1.5"/>
        <path d="M 16 88 L 39 66 L 62 88 Z" fill="#e06d53" stroke="#b44b35" stroke-width="1.5"/>
        <path d="M 27 88 L 39 72 L 51 88 Z" fill="#fff3dd" opacity="0.85"/>
        <rect x="50" y="102" width="44" height="28" rx="2" fill="#f7dfb2" stroke="#b98b4f" stroke-width="1.5"/>
        <path d="M 44 104 L 72 82 L 100 104 Z" fill="#5a9e6f" stroke="#3e7f54" stroke-width="1.5"/>
        <path d="M 58 104 L 72 88 L 86 104 Z" fill="#fff3dd" opacity="0.8"/>
        <rect x="26" y="118" width="13" height="11" rx="2" fill="#c98c52"/>
        <rect x="82" y="124" width="12" height="10" rx="2" fill="#c98c52"/>
        <circle cx="34" cy="100" r="3" fill="#f59e0b"/>
        <circle cx="46" cy="100" r="3" fill="#ef4444"/>
        <circle cx="72" cy="116" r="3" fill="#84cc16"/>
        <circle cx="84" cy="116" r="3" fill="#f59e0b"/>
      </g>

      <!-- Rumah Juragan di seberang jalan, samping Warung Bu Dewi -->
      <g transform="translate(288 68)">
        <rect x="100" y="110" width="54" height="42" rx="2" fill="#f7e5c3" stroke="#b0895a" stroke-width="2"/>
        <path d="M 88 113 L 127 84 L 166 113 Z" fill="#cf7542" stroke="#a0532b" stroke-width="2"/>
        <path d="M 106 113 L 127 94 L 148 113 Z" fill="#f5c28f" opacity="0.55"/>
        <rect x="143" y="86" width="9" height="18" rx="1.5" fill="#a8553a"/>
        <rect x="118" y="130" width="17" height="22" rx="1.5" fill="#8b5e3c"/>
        <rect x="104" y="122" width="10" height="10" rx="1.5" fill="#bfe3f2" stroke="#7d9aa8" stroke-width="1.2"/>
        <rect x="141" y="122" width="10" height="10" rx="1.5" fill="#bfe3f2" stroke="#7d9aa8" stroke-width="1.2"/>
        <path d="M 90 152 H 166" stroke="#b98b4f" stroke-width="2" stroke-dasharray="5 4"/>
      </g>

      <!-- Kompleks Kos utama (siluet blok besar di belakang panel kamar) -->
      <g>
        <rect x="188" y="66" width="274" height="78" rx="4" fill="#f8ecd0" stroke="#b0895a" stroke-width="2.5"/>
        <path d="M 176 72 L 214 34 H 436 L 474 72 Z" fill="url(#mapRoof)" stroke="#a44d28" stroke-width="2.5" stroke-linejoin="round"/>
        <g stroke="#f3b27a" stroke-width="1.4" opacity="0.7">
          <path d="M 206 44 H 444"/>
          <path d="M 198 54 H 452"/>
          <path d="M 190 63 H 460"/>
        </g>
        <g fill="#c6e7f4" stroke="#8aa7b8" stroke-width="1.4">
          <rect x="202" y="84" width="14" height="16" rx="1.5"/>
          <rect x="224" y="84" width="14" height="16" rx="1.5"/>
          <rect x="412" y="84" width="14" height="16" rx="1.5"/>
          <rect x="434" y="84" width="14" height="16" rx="1.5"/>
          <rect x="202" y="112" width="14" height="16" rx="1.5"/>
          <rect x="434" y="112" width="14" height="16" rx="1.5"/>
        </g>
        <rect x="300" y="118" width="26" height="26" rx="2" fill="#8b5e3c"/>
        <g stroke="#d8c39a" stroke-width="2" stroke-linecap="round">
          <path d="M 196 148 H 284"/>
          <path d="M 372 148 H 456"/>
          <path d="M 200 144 V 154 M 212 144 V 154 M 224 144 V 154 M 236 144 V 154 M 248 144 V 154 M 260 144 V 154 M 272 144 V 154"/>
          <path d="M 376 144 V 154 M 388 144 V 154 M 400 144 V 154 M 412 144 V 154 M 424 144 V 154 M 436 144 V 154 M 448 144 V 154"/>
        </g>
      </g>

      <!-- Laundry di sisi kanan-atas -->
      <g>
        <rect x="486" y="54" width="96" height="44" rx="3" fill="#e8f2f7" stroke="#7b98a8" stroke-width="2"/>
        <path d="M 478 58 L 500 36 H 572 L 592 58 Z" fill="url(#mapBlueRoof)" stroke="#357fa8" stroke-width="2"/>
        <rect x="500" y="66" width="18" height="18" rx="3" fill="#d7eef8" stroke="#5c95b3" stroke-width="1.4"/>
        <circle cx="509" cy="75" r="4.5" fill="none" stroke="#3f93bf" stroke-width="1.8"/>
        <rect x="530" y="66" width="18" height="18" rx="3" fill="#d7eef8" stroke="#5c95b3" stroke-width="1.4"/>
        <circle cx="539" cy="75" r="4.5" fill="none" stroke="#3f93bf" stroke-width="1.8"/>
        <rect x="556" y="70" width="16" height="28" rx="7" fill="#bfe8fb" stroke="#5c95b3" stroke-width="1.4"/>
        <g fill="#d9f4ff" stroke="#5c95b3" stroke-width="1.2">
          <circle cx="548" cy="46" r="3"/>
          <circle cx="558" cy="40" r="4"/>
          <circle cx="568" cy="47" r="2.5"/>
        </g>
      </g>

      <!-- Warung Bu Dewi di sisi kanan-bawah -->
      <g>
        <rect x="468" y="148" width="104" height="44" rx="3" fill="#fbe7c1" stroke="#b0895a" stroke-width="2"/>
        <path d="M 460 150 L 520 122 L 580 150 Z" fill="#d9534f" stroke="#a33a36" stroke-width="2"/>
        <path d="M 480 150 L 520 130 L 560 150 Z" fill="#fff4df"/>
        <g stroke="#a33a36" stroke-width="1.6">
          <path d="M 486 146 L 500 132"/>
          <path d="M 506 146 L 520 132"/>
          <path d="M 526 146 L 540 132"/>
          <path d="M 546 146 L 560 132"/>
        </g>
        <rect x="486" y="162" width="20" height="12" rx="2" fill="#8b5e3c"/>
        <rect x="534" y="162" width="20" height="12" rx="2" fill="#8b5e3c"/>
        <g fill="none" stroke="#fff7e8" stroke-width="2" stroke-linecap="round" opacity="0.8">
          <path d="M 512 138 C 508 132 516 128 512 122"/>
          <path d="M 524 136 C 520 130 528 126 524 120"/>
        </g>
      </g>

      <!-- Gerbang Kos di depan (bawah-tengah) -->
      <g>
        <rect x="300" y="206" width="7" height="34" rx="2" fill="#9c6b3e"/>
        <rect x="333" y="206" width="7" height="34" rx="2" fill="#9c6b3e"/>
        <rect x="294" y="200" width="52" height="9" rx="2.5" fill="#b97a45" stroke="#7d4f28" stroke-width="1.5"/>
        <path d="M 294 200 L 308 190 H 332 L 346 200 Z" fill="#d9773f" stroke="#9d4e26" stroke-width="1.5"/>
        <circle cx="320" cy="204" r="2.5" fill="#fbbf24"/>
        <rect x="306" y="218" width="28" height="14" rx="2" fill="#f6e2b8" stroke="#9c6b3e" stroke-width="1.4"/>
        <path d="M 312 225 H 328" stroke="#9c6b3e" stroke-width="1.6" stroke-linecap="round"/>
      </g>

      <!-- Pepohonan, semak, & bunga di sekeliling peta -->
      <use href="#mapTree" transform="translate(28 34) scale(0.9)"/>
      <use href="#mapTree" transform="translate(64 26) scale(0.72)"/>
      <use href="#mapTree" transform="translate(112 32) scale(0.82)"/>
      <use href="#mapTree" transform="translate(168 26) scale(0.7)"/>
      <use href="#mapTree" transform="translate(190 64) scale(0.62)"/>
      <use href="#mapTree" transform="translate(612 28) scale(0.82)"/>
      <use href="#mapTree" transform="translate(470 24) scale(0.66)"/>
      <use href="#mapTree" transform="translate(616 126) scale(0.78)"/>
      <use href="#mapTree" transform="translate(612 210) scale(0.86)"/>
      <use href="#mapTree" transform="translate(566 234) scale(0.72)"/>
      <use href="#mapTree" transform="translate(446 232) scale(0.76)"/>
      <use href="#mapTree" transform="translate(386 244) scale(0.66)"/>
      <use href="#mapTree" transform="translate(236 242) scale(0.8)"/>
      <use href="#mapTree" transform="translate(46 154) scale(0.7)"/>
      <use href="#mapTree" transform="translate(228 132) scale(0.6)"/>
      <use href="#mapBush" transform="translate(136 166)"/>
      <use href="#mapBush" transform="translate(580 196)"/>
      <use href="#mapBush" transform="translate(426 122)"/>
      <use href="#mapBush" transform="translate(202 232)"/>
      <use href="#mapBush" transform="translate(30 176)"/>
      <use href="#mapFlower" transform="translate(50 146)"/>
      <use href="#mapFlower" transform="translate(168 172)"/>
      <use href="#mapFlower" transform="translate(468 230)"/>
      <use href="#mapFlower" transform="translate(590 188)"/>
      <use href="#mapFlower" transform="translate(244 224)"/>
      <use href="#mapFlower" transform="translate(226 46)"/>
      <use href="#mapFlower" transform="translate(600 112)"/>

      <!-- Kompas kecil bergaya peta perjalanan -->
      <g transform="translate(618 236)" opacity="0.9">
        <circle cx="0" cy="0" r="10" fill="#fff8e6" stroke="#b98b4f" stroke-width="1.5"/>
        <path d="M 0 -7 L 2.4 2.4 L 0 1 L -2.4 2.4 Z" fill="#d9534f"/>
        <path d="M 0 7 L 1.6 0 L -1.6 0 Z" fill="#6b4a2b"/>
      </g>
    </svg>`;
}
