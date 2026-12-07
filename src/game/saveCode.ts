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

/** Minimal shape check before replacing the running game state. */
export function isValidSaveState(value: unknown): boolean {
  if (!value || typeof value !== 'object') return false;
  const rooms = (value as { rooms?: unknown }).rooms;
  return Array.isArray(rooms) && rooms.length >= 3;
}
