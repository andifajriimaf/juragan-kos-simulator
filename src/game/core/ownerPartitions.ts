// Sekat merupakan bagian denah, terpisah dari stok furnitur yang diperjualbelikan.
export const PARTITION_LIMIT = 32;
export const PARTITION_KINDS = ['wall', 'short', 'slats', 'low', 'door', 'window', 'wood', 'glass', 'arch'] as const;
export type PartitionKind = typeof PARTITION_KINDS[number];
export type PartitionId = `partition-${PartitionKind}-${number}`;
export const PARTITIONS = {
  door: { label: 'Pintu geser', width: 2, depth: 0.2, height: 3 },
  wood: { label: 'Pintu kayu', width: 2, depth: 0.2, height: 3 },
  glass: { label: 'Pintu kaca', width: 2, depth: 0.2, height: 3 },
  arch: { label: 'Pintu lengkung', width: 2, depth: 0.2, height: 3 },
  window: { label: 'Jendela', width: 2, depth: 0.2, height: 3 },
  wall: { label: 'Tembok 2 m', width: 2, depth: 0.2, height: 3 },
  short: { label: 'Tembok 1 m', width: 1, depth: 0.2, height: 3 },
  slats: { label: 'Kisi kayu', width: 1.6, depth: 0.2, height: 2.1 },
  low: { label: 'Sekat rendah', width: 2, depth: 0.2, height: 1 },
} as const;

export function isDoor(kind?: PartitionKind) {
  return kind === 'door' || kind === 'wood' || kind === 'glass' || kind === 'arch';
}

export function panelSpan(kind: PartitionKind | undefined, n: unknown) {
  if (typeof n !== 'number' || !Number.isFinite(n)) return;
  const length = Math.round(n * 10) / 10;
  if (kind === 'wall' && length >= .5 && length <= 14) return length;
  if (kind === 'window' && length >= 1 && length <= 3.6) return length;
}

export function partitionKind(id: string): PartitionKind | undefined {
  if (!id.startsWith('partition-')) return;
  const match = /^partition-([a-z]+)-([1-9]\d?)$/.exec(id);
  if (!match || Number(match[2]) > PARTITION_LIMIT) return;
  return PARTITION_KINDS.find(kind => kind === match[1]);
}

export function isPartitionId(id: string): id is PartitionId {
  return partitionKind(id) !== undefined;
}

export function nextPartitionId(kind: PartitionKind, placed: readonly { id: string }[]): PartitionId | undefined {
  const ids = new Set(placed.map(item => item.id).filter(isPartitionId));
  if (ids.size >= PARTITION_LIMIT) return;
  for (let i = 1; i <= PARTITION_LIMIT; i++) {
    const id: PartitionId = `partition-${kind}-${i}`;
    if (!ids.has(id)) return id;
  }
}
