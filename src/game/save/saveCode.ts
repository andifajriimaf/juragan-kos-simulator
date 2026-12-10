/** Encode a save state into a shareable base64 code (UTF-8 safe, no deprecated escape/unescape). */
export function encodeSaveCode(state: unknown): string {
  const bytes = new TextEncoder().encode(JSON.stringify(state));
  let binary = '';
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return btoa(binary);
}

/** Decode a save code back into a parsed value. Throws on bad or truncated input. */
export function decodeSaveCode(code: string): unknown {
  const binary = atob(code.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  const json = new TextDecoder().decode(bytes);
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
