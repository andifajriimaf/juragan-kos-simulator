import type { FurnitureType, GameState, RoomState, WeeklyChallengeState } from '../../../types.ts';
import type { CHARACTER_ARCS } from '../../../story/arcs.ts';
import type { DialogueChoice, DialogueOpenConfig } from '../../dialogue/NpcDialogueUI.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Anak kos yang sedang ditemui (bagian `RoomState` yang dipakai modal). */
export type Tenant = NonNullable<RoomState['tenant']>;

/** Bagian `JuraganKosGame` yang dipakai modal penghuni kos. */
export interface TenantModalHost {
  currentState(): GameState;
  openRpgDialogue(cfg: DialogueOpenConfig): void;
  closeRpgDialogue(): void;
  closeModal(): void;
  toast(msg: string, variant?: 'ok' | 'warn' | 'danger'): void;
  syncAndSave(): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction'): void;
  adjustReputation(delta: number): void;
  adjustTenantSatisfaction(t: Tenant, delta: number): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  scaleRewardByLevel(baseRp: number): number;
  recordDailyActivity(): void;
  recordWeeklyProgress(kind: WeeklyChallengeState['kind'], amount?: number): void;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureDailyChores(): NonNullable<GameState['dailyChores']>;
  /** Topik side-story yang sudah dipakai hari ini (reset otomatis saat hari berganti). */
  ensureDailySideStoryTopics(): { day: number; ids: Set<string> };
  hangoutDay(): number;
  setHangoutDay(day: number): void;
  isBuDewiOpen(): boolean;
  pushWaSimple(roomIndex: number, text: string): void;
  openShopModal(): void;
  openQuickRepairMinigame(title: string, desc: string, onDone: (perfect?: boolean) => void): void;
  openBrewCoffeeMinigame(title: string, desc: string, onDone: () => void): void;
  openFurnitureRepairModal(roomIndex: number, fId: FurnitureType): void;
  openDramaMediation(room: RoomState): void;
  openCharacterArcStep(roomIndex: number, arcId: keyof typeof CHARACTER_ARCS, stepIdx: number): void;
  openTenantSideStory(roomIndex: number, storyId: string): void;
  /** Potret 3D penghuni memakai model GLB yang sama dengan di dunia. */
  portraitForTenant(t: Tenant, roomIdx?: number): DialogueOpenConfig['portrait'];
  /** Potret 2D cadangan kalau kanvas potret 3D tidak siap. */
  portraitImageForTenant(t: Tenant): string;
  /** Animasi pemain di dunia 3D (mis. selebrasi). */
  playPlayerGesture(gesture: 'celebrate', duration?: number): void;
  /** Animasi penghuni kamar di dunia 3D (mis. melambai / mengangguk). */
  playTenantGesture(roomIndex: number, gesture: 'wave' | 'nod', duration?: number): void;
  /** Efek di atas kamar (uang / hati) sebagai umpan balik. */
  spawnRoomFeedback(roomIndex: number, kind: 'cash' | 'heart'): void;
  /** Properti tangan pemain (mis. gelas kopi) selama beberapa detik. */
  setPlayerHandProp(kind: 'coffee' | 'serve_coffee', duration?: number): void;
}


/** State bersama yang dibaca/ditulis tiap kelompok pilihan dialog penghuni. */
export interface TenantChoiceCtx {
  host: TenantModalHost;
  st: GameState;
  room: RoomState;
  t: Tenant;
  roomIndex: number;
  rent: number;
  choices: DialogueChoice[];
  metaHtml: string;
}
