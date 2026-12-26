import type { PlayerAppearance } from '../../types';
import type { QuaterniusCharOptions } from './types';

export function quaterniusOptsFromPlayer(p: PlayerAppearance): QuaterniusCharOptions {
  // Migrate legacy bodyType/bodyHeight if present
  let bodyBuild = p.bodyBuild;
  if (bodyBuild === undefined) {
    bodyBuild =
      p.bodyType === 'kurus'
        ? 10
        : p.bodyType === 'berisi'
          ? 75
          : p.bodyType === 'gendut'
            ? 95
            : 45;
  }
  let heightRatio = p.heightRatio;
  if (heightRatio === undefined) {
    heightRatio = p.bodyHeight === 'pendek' ? 15 : p.bodyHeight === 'tinggi' ? 85 : 50;
  }

  const ibu = Boolean(p.useIbuKosModel) || p.gender === 'female';
  return {
    gender: p.gender,
    outfitStyle: p.outfitStyle,
    bodyBuild,
    heightRatio,
    accessory: p.accessory ?? 'none',
    skinColor: p.skinColor,
    hairColor: p.hairColor,
    shirtColor: p.shirtColor,
    pantsColor: p.pantsColor,
    isIbuKos: ibu,
    isBapakKos: !ibu,
    dynamicGrounding: true,
  };
}
