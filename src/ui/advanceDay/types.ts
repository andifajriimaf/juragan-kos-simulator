import type { GameState, RoomState, TenantComplaint, TrashSpotState } from '../../types.ts';
import type { ensureStoryProgress } from '../../story/story.ts';

/** Kategori mutasi m-Banking (sama dengan `logBankTx` di main). */
export type BankTxCategory = 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';

/** Anak kos / calon penghuni yang dipakai alur harian. */
export type DayTenant = NonNullable<GameState['prospectiveTenant']>;

/** Bagian `JuraganKosGame` yang dipakai siklus ganti hari. */
export interface AdvanceDayHost {
  currentState(): GameState;
  ensureRisk(): NonNullable<GameState['risk']>;
  ensureLaundry(): NonNullable<GameState['laundry']>;
  /** Simpan checkpoint awal bab sebelum hari berganti. */
  saveChapterCheckpoint(): void;
  logBankTx(title: string, amount: number, category: BankTxCategory): void;
  clampRating(delta: number, source?: 'routine' | 'satisfaction' | 'cleanliness'): void;
  adjustTenantSatisfaction(t: DayTenant, delta: number): void;
  addCariKosReview(author: string, stars: number, text: string, tag: string): void;
  pushWaSimple(roomIndex: number, text: string, senderOverride?: { name: string; role: string }): void;
  pushWaComplaint(roomIndex: number, complaint: TenantComplaint): void;
  scaleRewardByLevel(baseRp: number): number;
  recordWeeklyProgress(kind: 'collect_rent' | 'jastip_warung' | 'resolve_drama' | 'repair_or_clean'): void;
  ensureWeeklyChallenge(): void;
  updateSeasonEventOnNewDay(events: string[]): void;
  maybeTriggerSocialDrama(events: string[]): void;
  /** Potret 2D penghuni untuk pesan WhatsApp. */
  portraitImageForTenant(t: DayTenant): string;
  /** Bersihkan model tamu malam dari teras. */
  despawnNightGuestImmediate(): void;
  /** Reset daftar warga trotoar yang sudah disapa hari ini. */
  clearGreetedStreetNpcs(): void;
  /** Jeda spawn pelanggan Laundry berikutnya, dalam detik. */
  setLaundrySpawnTimer(seconds: number): void;
  getAvailableRoomRents(): number[];
  getExistingTenantNames(): string[];
  openBankruptcyModal(reasonTitle: string): void;
  /** Kartu ringkasan malam → pagi (modul `daySummaryModal`). */
  openDaySummaryModal(events: string[], monthlyBillSummaryHtml: string): void;
  syncAndSave(): void;
}

/** Konteks bersama yang dioper antar fase ganti hari. */
export interface AdvanceDayCtx {
  host: AdvanceDayHost;
  st: GameState;
  rooms: RoomState[];
  trashSpots: TrashSpotState[];
  events: string[];
  risk: ReturnType<AdvanceDayHost['ensureRisk']>;
  sp: ReturnType<typeof ensureStoryProgress>;
  monthlyBillSummaryHtml: string;
  bankruptcyTriggered: string | null;
  occupiedCount: number;
}
