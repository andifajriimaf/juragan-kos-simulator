export interface WarungOrderSpec {
  mainId: 'ayam' | 'lele' | 'sate_usus' | 'sate_kulit';
  mainLabel: string;
  isGrill: boolean;
  drinkId: 'es_teh' | 'kopi' | 'susu';
  drinkLabel: string;
}

/** Turn a warung menu item name into the food and drink the cook has to prepare. */
export function getWarungOrderSpec(itemName: string): WarungOrderSpec {
  const mainId: WarungOrderSpec['mainId'] = /Pecel Ayam/i.test(itemName)
    ? 'ayam'
    : /Pecel Lele/i.test(itemName)
      ? 'lele'
      : /Sate Usus/i.test(itemName)
        ? 'sate_usus'
        : 'sate_kulit';
  const mainLabel =
    mainId === 'ayam'
      ? '🍗 Pecel Ayam'
      : mainId === 'lele'
        ? '🐟 Pecel Lele'
        : mainId === 'sate_usus'
          ? '🍢 Sate Usus'
          : '🍢 Sate Kulit Ayam';
  const isGrill = mainId === 'sate_usus' || mainId === 'sate_kulit';
  const drinkId: WarungOrderSpec['drinkId'] = /Kopi/i.test(itemName)
    ? 'kopi'
    : /Susu/i.test(itemName)
      ? 'susu'
      : 'es_teh';
  const drinkLabel = drinkId === 'kopi' ? '☕ Kopi' : drinkId === 'susu' ? '🥛 Susu' : '🧊 Es Teh Manis';
  return { mainId, mainLabel, isGrill, drinkId, drinkLabel };
}
