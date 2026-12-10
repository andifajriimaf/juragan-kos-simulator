// Perekam ring-buffer error runtime untuk membantu laporan bug pemain (terutama di APK/HP).
// Pure & bebas DOM agar mudah diuji.

export const ERROR_LOG_KEY = 'juragan_kos_error_log_v1';
export const MAX_ERROR_LOG_ENTRIES = 25;

export interface RuntimeErrorEntry {
  at: string;
  source: 'error' | 'rejection';
  message: string;
  detail?: string;
  count?: number;
}

export function loadErrorLog(storage?: Pick<Storage, 'getItem'>): RuntimeErrorEntry[] {
  try {
    const raw = storage?.getItem(ERROR_LOG_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e): e is RuntimeErrorEntry =>
        Boolean(e && typeof e.at === 'string' && typeof e.message === 'string' && (e.source === 'error' || e.source === 'rejection'))
    );
  } catch {
    return [];
  }
}

export function recordRuntimeError(
  entry: Omit<RuntimeErrorEntry, 'at'> & { at?: string },
  storage?: Pick<Storage, 'getItem' | 'setItem'>
): RuntimeErrorEntry[] {
  const cleanMsg = entry.message.trim().slice(0, 260);
  if (!cleanMsg) return loadErrorLog(storage);
  const cleanDetail = entry.detail ? entry.detail.trim().slice(0, 320) : undefined;
  const at = entry.at ?? new Date().toISOString();
  const list = loadErrorLog(storage);
  const existingIdx = list.findIndex(
    (e) => e.source === entry.source && e.message === cleanMsg && e.detail === cleanDetail
  );
  if (existingIdx >= 0) {
    const prev = list.splice(existingIdx, 1)[0];
    list.push({
      ...prev,
      at,
      count: (prev.count ?? 1) + 1,
    });
  } else {
    list.push({
      at,
      source: entry.source,
      message: cleanMsg,
      ...(cleanDetail ? { detail: cleanDetail } : {}),
    });
  }
  const trimmed = list.slice(-MAX_ERROR_LOG_ENTRIES);
  try {
    storage?.setItem(ERROR_LOG_KEY, JSON.stringify(trimmed));
  } catch {
    // storage penuh / diblokir — abaikan
  }
  return trimmed;
}

export function clearErrorLog(storage?: Pick<Storage, 'removeItem'>): void {
  try {
    storage?.removeItem(ERROR_LOG_KEY);
  } catch {
    // abaikan
  }
}

export function formatErrorReport(
  entries: RuntimeErrorEntry[],
  meta: { appVersion: string; saveVersion: number; day: number; userAgent?: string }
): string {
  const header = [
    `=== Kos & Laundry Tycoon — Laporan Log Error ===`,
    `Versi App: ${meta.appVersion} | Save v${meta.saveVersion} | Hari ${meta.day}`,
    `Perangkat: ${(meta.userAgent || 'unknown').slice(0, 140)}`,
    `Jumlah Log: ${entries.length}`,
    `------------------------------------------------`,
  ];
  if (entries.length === 0) {
    header.push('(Belum ada error tercatat — game berjalan normal.)');
    return header.join('\n');
  }
  const lines = entries.map(
    (e, idx) =>
      `${idx + 1}. [${e.at}] (${e.source})${e.count && e.count > 1 ? ` (×${e.count})` : ''} ${e.message}${e.detail ? ` | ${e.detail}` : ''}`
  );
  return [...header, ...lines].join('\n');
}
