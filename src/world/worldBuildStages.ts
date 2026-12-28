// Let the browser present a frame before the next expensive group of scene builders.
export function yieldWorldFrame(): Promise<void> {
  return new Promise(resolve => requestAnimationFrame(() => resolve()));
}

export async function buildWorldStages(
  stages: ReadonlyArray<() => void>,
  pause: (() => Promise<void>) | undefined,
  completed?: (count: number, total: number) => void,
): Promise<void> {
  let count = 0;
  for (const build of stages) {
    if (pause) await pause();
    build();
    completed?.(++count, stages.length);
  }
}
