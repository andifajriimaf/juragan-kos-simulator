export interface MoveOutThreatInput {
  testMode: boolean;
  tierId: string;
  rivalActive: boolean;
  rivalWinning: boolean;
  rating: number;
  rivalRating: number;
  day: number;
  satisfaction: number | undefined;
}

/** Whether a tenant sends the "thinking of moving to Kos Melati" warning today. */
export function shouldWarnMoveOut(input: MoveOutThreatInput): boolean {
  if (input.testMode) return false;
  const losingToRival =
    input.rivalActive && !input.rivalWinning && input.rating < input.rivalRating;
  const pressured = input.tierId === 'crisis' || losingToRival;
  return pressured && input.day % 7 === 3 && (input.satisfaction ?? 74) < 65;
}

/** Clamp a satisfaction change to 0..100 and report the delta actually applied. */
export function applySatisfactionChange(
  current: number | undefined,
  delta: number
): { satisfaction: number; applied: number } {
  const cur = current ?? 74;
  const next = Math.max(0, Math.min(100, Math.round(cur + delta)));
  return { satisfaction: next, applied: next - cur };
}
