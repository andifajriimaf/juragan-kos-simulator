/** Encode a save state into a shareable base64 code (UTF-8 safe). */
export function encodeSaveCode(state: unknown): string {
  const json = JSON.stringify(state);
  return btoa(unescape(encodeURIComponent(json)));
}

/** Decode a save code back into a parsed value. Throws on bad or truncated input. */
export function decodeSaveCode(code: string): unknown {
  const json = decodeURIComponent(escape(atob(code.trim())));
  return JSON.parse(json);
}

/** Shape check before replacing the running game state. */
export function isValidSaveState(value: unknown): boolean {
  if (!value || typeof value !== 'object' || Array.isArray(value)) return false;
  const obj = value as {
    rooms?: unknown;
    day?: unknown;
    money?: unknown;
    player?: unknown;
  };
  if (!Array.isArray(obj.rooms) || obj.rooms.length < 3) return false;
  if (typeof obj.day !== 'number' || !Number.isFinite(obj.day) || obj.day < 1) return false;
  if (typeof obj.money !== 'number' || !Number.isFinite(obj.money)) return false;
  if (!obj.player || typeof obj.player !== 'object' || Array.isArray(obj.player)) return false;
  return true;
}
