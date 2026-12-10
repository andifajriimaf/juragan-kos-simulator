export interface JuraganLevelInfo {
  level: number;
  title: string;
  nextHint: string;
}

/** HUD level box: current chapter title and hint, or the max-level state when every chapter is done. */
export function describeJuraganLevel(
  active: { title: string; objectiveLabel: string } | null,
  level: number,
  maxStoryLevel: number
): JuraganLevelInfo {
  if (!active) {
    return {
      level: maxStoryLevel,
      title: 'Legenda Abadi Juragan Kos',
      nextHint: `Maksimal! Semua ${maxStoryLevel} Level tuntas!`,
    };
  }
  const cleanTitle = active.title.replace(/^Level \d+:\s*/, '');
  return {
    level,
    title: cleanTitle,
    nextHint: active.objectiveLabel,
  };
}
