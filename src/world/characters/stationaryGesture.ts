import type { CharacterGesture } from './types.ts';

/** Gerakan kerja harus selesai di tempat. Sapaan dan ekspresi boleh sambil jalan. */
export function isStationaryGesture(gesture: CharacterGesture | null | undefined): boolean {
  switch (gesture) {
    case 'knock':
    case 'repair':
    case 'router':
    case 'bulb':
    case 'drop':
    case 'sweep':
    case 'water':
    case 'sip':
    case 'serve_coffee':
    case 'pet':
      return true;
    default:
      return false;
  }
}
