// Ekstra dialog keputusan: baris konsekuensi finansial & hubungan NPC,
// penanda dialog yang sudah pernah dibaca (bisa dilewati), serta setelan
// "otomatis lewati dialog yang sudah dibaca". Murni: tanpa DOM/Three.js.

export interface DecisionConsequence {
  finance?: string;
  relation?: 'naik' | 'turun';
  text: string;
}

/** Baris konsekuensi singkat yang ditampilkan di bawah label pilihan keputusan. */
export function describeDecisionConsequence(label: string): DecisionConsequence | null {
  const l = label.toLowerCase();
  if (l.includes('beri waktu') || l.includes('tempo') || l.includes('sampai besok') || l.includes('cicil')) {
    return { finance: 'Pembayaran tertunda', relation: 'naik', text: 'Kepercayaan naik ♥ · pembayaran tertunda' };
  }
  if (l.includes('tagih')) {
    return { finance: 'Uang cepat masuk', relation: 'turun', text: 'Berpotensi menurunkan hubungan ♥ · uang cepat masuk' };
  }
  if (l.includes('pekerjaan') || l.includes('tawarkan')) {
    return { relation: 'naik', text: 'Membuka interaksi pekerjaan ♥' };
  }
  if (l.includes('keluar') || l.includes('usir')) {
    return { finance: 'Deposit jadi pengaman', relation: 'turun', text: 'Kamar kehilangan penghuni · hubungan bisa turun' };
  }
  return null;
}

export const DIALOGUE_SEEN_KEY = 'juragan_kos_dialog_seen_v1';
export const AUTO_SKIP_READ_KEY = 'juragan_kos_auto_skip_read_v1';
export const DIALOGUE_SEEN_LIMIT = 200;

function defaultStorage(): Storage | undefined {
  try {
    return typeof localStorage !== 'undefined' ? localStorage : undefined;
  } catch {
    return undefined;
  }
}

/** Kunci stabil dialog (pembicara + potongan teks pembuka). */
export function dialogueKey(speaker: string, text: string): string {
  return `dlg:${speaker.trim().toLowerCase()}:${text.trim().slice(0, 48)}`;
}

function readSeen(storage: Storage | undefined): string[] {
  try {
    const raw = storage?.getItem(DIALOGUE_SEEN_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === 'string') : [];
  } catch {
    return [];
  }
}

export function isDialogueSeen(key: string, storage: Storage | undefined = defaultStorage()): boolean {
  return readSeen(storage).includes(key);
}

export function markDialogueSeen(key: string, storage: Storage | undefined = defaultStorage()): void {
  try {
    const list = readSeen(storage).filter((k) => k !== key);
    list.push(key);
    while (list.length > DIALOGUE_SEEN_LIMIT) list.shift();
    storage?.setItem(DIALOGUE_SEEN_KEY, JSON.stringify(list));
  } catch {
    // ignore storage errors
  }
}

export function getAutoSkipReadDialogs(storage: Storage | undefined = defaultStorage()): boolean {
  try {
    return storage?.getItem(AUTO_SKIP_READ_KEY) === '1';
  } catch {
    return false;
  }
}

export function setAutoSkipReadDialogs(enabled: boolean, storage: Storage | undefined = defaultStorage()): void {
  try {
    storage?.setItem(AUTO_SKIP_READ_KEY, enabled ? '1' : '0');
  } catch {
    // ignore storage errors
  }
}

/** Lama efek ketik (ms) dari kecepatan teks tersimpan; 0 = instan. */
export function estimateTypingMs(text: string, msPerChar: number): number {
  if (msPerChar <= 0) return 0;
  return Math.max(0, text.length * msPerChar);
}
