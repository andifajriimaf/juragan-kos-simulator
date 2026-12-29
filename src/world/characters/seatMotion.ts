// Putar badan sebelum menekuk lutut, lalu beri waktu untuk kembali tegak.
const SIT_SEC = 0.64;
const RISE_SEC = 0.46;

function smooth(t: number) {
  t = Math.max(0, Math.min(1, t));
  return t * t * (3 - 2 * t);
}

export function advanceSeatPhase(phase: number, seated: boolean, dt: number) {
  return seated ? Math.min(1, phase + dt / SIT_SEC) : Math.max(0, phase - dt / RISE_SEC);
}

export function kneeWeight(phase: number) {
  return smooth((phase - 0.22) / 0.69);
}

export function lapWeight(phase: number) {
  return smooth((phase - 0.3) / 0.7);
}

// The vertical reach of a rotating thigh follows the cosine of its angle.
export function hipDrop(weight: number) {
  return 1 - Math.cos(weight * Math.PI / 2);
}

export function seatLean(phase: number, clock: number) {
  const forward = smooth(phase / 0.55);
  const settle = smooth((phase - 0.55) / 0.45);
  return 0.23 * forward * (1 - settle) + (0.045 + 0.009 * Math.sin(clock * 2.2)) * settle;
}
