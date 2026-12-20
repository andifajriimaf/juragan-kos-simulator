// Helper pure pencahayaan lampu jalan PJU Lahan Usaha (tanpa DOM/Three.js).

export interface LeftLotStreetLampLevels {
  readonly pointIntensity: number;
  readonly bulbEmissive: number;
  readonly glowOpacity: number;
}

/** Hitung intensitas lampu jalan PJU Lahan Usaha berdasarkan fase waktu & cuaca hujan. */
export function computeLeftLotStreetLampLevels(
  isNight: boolean,
  isDusk: boolean,
  isRain: boolean
): LeftLotStreetLampLevels {
  if (isNight) {
    return { pointIntensity: 5.4, bulbEmissive: 2.4, glowOpacity: 0.24 };
  }
  if (isDusk) {
    return {
      pointIntensity: isRain ? 3.8 : 2.1,
      bulbEmissive: isRain ? 1.85 : 1.15,
      glowOpacity: isRain ? 0.18 : 0.1,
    };
  }
  if (isRain) {
    // Hujan siang hari: nyalakan PJU hangat agar Lahan Usaha tetap terang & nyaman
    return { pointIntensity: 3.2, bulbEmissive: 1.65, glowOpacity: 0.15 };
  }
  return { pointIntensity: 0, bulbEmissive: 0.08, glowOpacity: 0 };
}
