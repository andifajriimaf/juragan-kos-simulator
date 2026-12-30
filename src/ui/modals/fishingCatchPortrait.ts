import type { FishingFishId } from '../../types.ts';
import type { FishingCatchSpec } from '../../game/sideZone/fishingRules.ts';

interface Portrait {
  back: string;
  flank: string;
  fin: string;
  body: string;
  tail: string;
  fins: string;
  markings: string;
  whiskers?: string;
  eyeY: number;
}

// Profil menyamping, dengan pangkal ekor yang sama untuk animasi kibasan.
const PORTRAITS: Record<FishingFishId, Portrait> = {
  lele: {
    back: '#263952', flank: '#72869a', fin: '#647990', eyeY: 44,
    body: 'M50 47C89 41 119 26 157 36Q178 41 179 51C175 67 118 67 86 58L50 55Z',
    tail: 'M55 47C33 43 14 28 13 46S24 74 54 55Z',
    fins: 'M54 49Q68 25 132 34L141 41ZM56 54Q83 70 111 66L125 57Z',
    markings: '<path d="M66 49Q97 41 134 41M85 53L122 49" stroke="#c2d8da" stroke-width="3" stroke-dasharray="1 8"/>',
    whiskers: 'M172 53Q198 56 184 77M169 54Q150 56 145 82M175 56Q169 62 170 71',
  },
  nila: {
    back: '#145565', flank: '#54bcb1', fin: '#f58a59', eyeY: 39,
    body: 'M49 45Q69 41 85 29C121 10 159 28 179 48Q178 62 143 73C95 87 76 59 49 56Z',
    tail: 'M54 45Q41 42 17 26Q10 35 18 50Q10 62 17 76Q39 59 54 56Z',
    fins: 'M65 42L66 23L74 24L78 17L86 20L92 12L99 16L107 9L112 15L121 10L125 18L135 16L140 30ZM67 56Q69 84 111 78L128 65Z',
    markings: '<path d="M74 38l8 23 1-27M88 30l9 34 2-38M103 25l9 36 3-38M119 24l8 33 4-31" fill="#154659" opacity=".56"/>',
  },
  patin: {
    back: '#254470', flank: '#8dc5ed', fin: '#659ed1', eyeY: 42,
    body: 'M48 47C88 42 111 19 153 35Q176 43 179 50C171 66 130 79 101 68Q67 55 48 54Z',
    tail: 'M54 46Q22 20 9 20L29 51L8 80Q25 79 54 55Z',
    fins: 'M101 36Q115 24 106 8Q126 13 134 33ZM60 54Q79 79 127 76L141 65Z',
    markings: '<path d="M53 50Q111 33 138 42Q100 42 70 52Z" fill="#233d68"/><path d="M72 54Q113 45 138 48" fill="none" stroke="#f7ffff" stroke-width="3"/>',
    whiskers: 'M173 53Q184 57 180 64M170 54Q159 58 158 69',
  },
  gurame: {
    back: '#9b4b29', flank: '#f4b74e', fin: '#eb783d', eyeY: 38,
    body: 'M49 44C68 39 83 14 126 20Q155 20 168 39L179 46L176 54C145 91 96 88 67 63L49 57Z',
    tail: 'M55 45L20 29Q5 50 20 73L55 56Z',
    fins: 'M58 45Q55 10 125 13L144 30ZM58 55Q55 89 120 84L138 71Z',
    markings: '<path d="M77 42q10 12 19 0q10 12 19 0q10 12 19 0M86 53q10 12 19 0q10 12 19 0M89 32q10 12 19 0q10 12 19 0" stroke="#fff2ad" fill="none" stroke-width="3" opacity=".65"/><circle cx="67" cy="51" r="5" fill="#663922"/>',
    whiskers: 'M133 72Q120 95 55 88M137 71Q115 87 82 85',
  },
};

export function fishingCatchPortrait(spec: FishingCatchSpec): string {
  const id = spec.id;
  if (id !== 'lele' && id !== 'patin' && id !== 'nila' && id !== 'gurame') {
    return `<span aria-hidden="true" style="font-size:30px;padding:5px;">${spec.emoji}</span>`;
  }
  const fish = PORTRAITS[id];
  const prefix = `fi-${id}`;
  return `<svg viewBox="0 0 200 100" aria-hidden="true" width="128" height="64"
    style="display:block;flex:none;width:clamp(96px,32%,128px);height:auto;border-radius:10px;background:radial-gradient(ellipse at 48% 35%,#368b99,#155369 62%,#0b324e);">
    <style>
      @media (prefers-reduced-motion:no-preference) {
        @keyframes fi-land { from {transform:translateY(12px) rotate(-10deg) scale(.8)} 60% {transform:translateY(-3px) rotate(3deg) scale(1.03)} }
        @keyframes fi-flick { 50% {transform:scaleX(.77) rotate(-9deg)} }
        #${prefix}-body {transform-origin:100px 50px;animation:fi-land .55s ease-out}
        #${prefix}-tail {transform-origin:52px 50px;animation:fi-flick .35s ease-in-out 3}
      }
    </style>
    <defs>
      <linearGradient id="${prefix}-skin" x2="0" y2="1">
        <stop stop-color="${fish.back}"/><stop offset=".47" stop-color="${fish.flank}"/>
        <stop offset=".88" stop-color="#fff6d9"/><stop offset="1" stop-color="#d5dbcb"/>
      </linearGradient>
      <linearGradient id="${prefix}-fin" x2="0" y2="1">
        <stop stop-color="${fish.fin}"/><stop offset="1" stop-color="${fish.back}"/>
      </linearGradient>
    </defs>
    <g fill="none" stroke="#bafaff" opacity=".58" stroke-width="2">
      <circle cx="26" cy="16" r="4"/><circle cx="41" cy="26" r="2"/><circle cx="165" cy="82" r="3"/>
    </g>
    <path d="M166 8l3 8 8 3-8 3-3 8-3-8-8-3 8-3ZM40 70l2 6 6 2-6 2-2 6-2-6-6-2 6-2Z" fill="#fff5c2"/>
    <g id="${prefix}-body" stroke="#102f43" stroke-width="2.5" stroke-linejoin="round" stroke-linecap="round" fill="url(#${prefix}-fin)">
      <g id="${prefix}-tail">
        <path d="${fish.tail}"/>
        <path d="M44 49L23 39M44 53L23 63" stroke="#ffefca" opacity=".45"/>
      </g>
      <path d="${fish.fins}"/>
      <path d="${fish.body}" fill="url(#${prefix}-skin)"/>
      <g stroke="none">${fish.markings}</g>
      <path d="M138 35Q129 49 141 60" fill="none" opacity=".55"/>
      <path d="M132 51Q113 48 103 63Q121 67 132 51Z"/>
      <path d="M169 51q4 3 9-1" fill="none"/>
      ${fish.whiskers ? `<path d="${fish.whiskers}" fill="none" stroke="${id === 'gurame' ? '#ffdc83' : '#c8e0e6'}"/>` : ''}
      <g transform="translate(155 ${fish.eyeY})">
        <circle r="8" fill="#ffe6a0"/><circle r="5.8" fill="#102034" stroke="none"/>
        <circle cx="2" cy="-2" r="2.3" fill="white" stroke="none"/>
      </g>
    </g>
  </svg>`;
}
