import type { KosThemeId } from '../types';

/** Warna & kilap aksen atap Blok B untuk satu tema kos. */
export interface BlockBRoofTrim {
  /** Lisplang depan (kanopi Lt.1 & tepi balkon Lt.2). */
  readonly fasciaHex: number;
  /** Tepi atap datar (garis metal di bibir slab & penthouse). */
  readonly edgeHex: number;
  /** Badan metal penthouse di atas slab atap. */
  readonly metalHex: number;
  readonly fasciaRoughness: number;
  readonly fasciaMetalness: number;
  readonly edgeRoughness: number;
  readonly edgeMetalness: number;
  readonly metalRoughness: number;
  readonly metalMetalness: number;
}

/** Bagian palet tema yang dipakai aksen atap Blok B. */
export interface BlockBRoofTrimTheme {
  readonly id: KosThemeId;
  readonly fasciaHex: number;
  readonly ridgeHex: number;
  readonly gutterHex: number;
}

/**
 * Padankan lisplang, tepi atap, dan aksen metal atap datar Blok B dengan palet tema kos,
 * memakai slot warna yang sama seperti atap Blok A (fascia / ridge / gutter) supaya kedua
 * blok selalu senada. Bentuk atap datar Blok B tidak diubah.
 */
export function blockBRoofTrimFor(theme: BlockBRoofTrimTheme): BlockBRoofTrim {
  const sultan = theme.id === 'sultan';
  const japandi = theme.id === 'japandi';
  return {
    fasciaHex: theme.fasciaHex,
    edgeHex: theme.ridgeHex,
    metalHex: theme.gutterHex,
    fasciaRoughness: sultan ? 0.32 : japandi ? 0.5 : 0.36,
    fasciaMetalness: sultan ? 0.55 : 0.38,
    edgeRoughness: sultan ? 0.25 : 0.3,
    edgeMetalness: sultan ? 0.58 : 0.62,
    metalRoughness: sultan ? 0.24 : japandi ? 0.5 : 0.5,
    metalMetalness: sultan ? 0.72 : 0.45,
  };
}
