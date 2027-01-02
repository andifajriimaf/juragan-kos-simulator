export type FurnitureType =
  | 'kasur'
  | 'kasur_mewah'
  | 'kipas'
  | 'meja'
  | 'meja_bagus'
  | 'lemari'
  | 'ac'
  | 'karpet'
  | 'tanaman'
  | 'poster'
  | 'kloset'
  | 'shower'
  | 'wastafel';

export interface FurniturePlacement {
  dx: number;
  dz: number;
  ry: number;
}

export type WallPaintId = 'krem' | 'pink' | 'sage' | 'biru' | 'lavender' | 'modern';

export interface WallPaintCatalogItem {
  id: WallPaintId;
  name: string;
  hex: number;
  cssHex: string;
  price: number;
  ratingBonus: number;
  description: string;
}

export interface FurnitureCatalogItem {
  id: FurnitureType;
  name: string;
  price: number;
  rentBonus: number;
  ratingBonus: number;
  description: string;
  category: 'utama' | 'dekorasi';
}

export type GlobalUpgradeType =
  | 'rak_sepatu'
  | 'dispenser_bersama'
  | 'jemuran_bersama'
  | 'wifi_pro'
  | 'cctv_gerbang'
  | 'talang_air'
  | 'mcb_baru'
  | 'taman_mewah'
  | 'fasad_mewah'
  | 'lantai_2'
  | 'lahan_baru'
  | 'blok_b_lantai_2'
  | 'kolam_mewah'
  | 'laundry_mewah'
  | 'lift'
  | 'panel_surya'
  | 'filter_tandon';

export type TenantTrait = 'rapi' | 'jorok' | 'berisik' | 'pelit' | 'ramah';

export type NamedArcId =
  | 'dimas'
  | 'sari'
  | 'ucok'
  | 'rina_tono'
  | 'mbah_darmi'
  | 'bayu'
  | 'anggita'
  | 'fajar'
  | 'lintang';

export interface GlobalUpgradeItem {
  id: GlobalUpgradeType;
  name: string;
  price: number;
  ratingBonus: number;
  description: string;
}

export type TenantArchetype =
  | 'mahasiswa'
  | 'karyawan'
  | 'gamer'
  | 'anak_rantau'
  | 'kreator'
  | 'desainer'
  | 'wfh';

export type RentStatus = 'paid' | 'due' | 'late';

export type TenantActivity =
  | 'in_room'
  | 'sleeping'
  | 'out'
  | 'garden_bench'
  | 'waiting_ojol'
  | 'shopping_kios'
  | 'chatting_yard'
  | 'strolling_yard';

export interface TenantComplaint {
  id: string;
  kind: 'ac' | 'kasur_mewah' | 'paint' | 'wifi_pro' | 'rak_sepatu' | 'mati_lampu' | 'atap_bocor' | 'pipa_bocor' | 'ac_bocor' | 'plafon_rusak';
  targetPaint?: WallPaintId;
  message: string;
  rewardMoney: number;
  repairCost?: number; // Uang keluar / pengeluaran darurat Juragan!
  resolved: boolean;
}

export interface WhatsAppMessage {
  id: string;
  roomIndex: number;
  roomId: number;
  senderName: string;
  senderRole: string;
  avatarUrl: string;
  day: number;
  timeLabel: string;
  text: string;
  read: boolean;
  complaintId?: string;
  replyText?: string;
  isReminder?: boolean;
  laundryPermission?: 'open' | 'close';
  laundryDeferred?: boolean;
  rentUpgradeDay?: number;
  isRentNegotiation?: boolean;
  /** Konteks percakapan agar pilihan balasan cepat WA cocok dengan isi chat. */
  waContext?: 'rent_upgrade' | 'rent_nego' | 'rent_nego_followup';
}

export interface BankTransaction {
  id: string;
  day: number;
  title: string;
  amount: number; // positive = masuk, negative = keluar
  category: 'sewa' | 'perbaikan' | 'usaha' | 'belanja' | 'lainnya';
}

/** Ringkasan harian untuk Laporan Mingguan di HP (dicatat saat ganti hari). */
export interface DailyReportSnapshot {
  day: number;
  tasksDone: number;
  completedTaskIds?: string[];
  /** Daftar tugas sebagaimana tersedia pada akhir hari, bukan fasilitas saat ini. */
  tasks?: { id: string; title: string; done: boolean }[];
  taskReceipts?: { title: string; amount: number }[];
  /** Capaian kumulatif keluhan tuntas saat hari itu berakhir. */
  complaintsTotal: number;
  /** Rating kos saat hari itu berakhir. */
  rating: number;
}

/** Preset jarak kamera gameplay: dekat, sedang, lebar. */
export type CameraDistancePreset = 'dekat' | 'sedang' | 'lebar';

/** Notifikasi HP Juragan yang belum dibuka (badge merah di ikon HP). */
export interface PhoneBadgeState {
  /** Penyewa baru mulai pindah masuk. */
  tenant: number;
  /** Tagihan sewa jatuh tempo. */
  due: number;
  /** Keluhan penghuni. */
  complaint: number;
  /** Chat WA belum dibaca saat HP terakhir dibuka (badge hilang saat HP dibuka). */
  seenWa: number;
  /** Prestasi siap klaim saat HP terakhir dibuka. */
  seenAch: number;
}

export interface OjolOrderState {
  active: boolean;
  roomIndex: number;
  tenantName: string;
  itemLabel: string; // e.g. 'Nasi Goreng & Es Teh' or 'Paket Shopee'
  orderType: 'food' | 'package';
  pickedUp: boolean;
  placedAtDoor?: boolean;
  notifiedViaWa?: boolean;
  price?: number;
  arrivedDay?: number;
  arrivedHour?: number;
}

export interface PendingRentNegotiation {
  proposedRent: number;
  offerRent: number;
  reasons: string[];
  day: number;
  status: 'pending' | 'accepted_offer' | 'insisted_full';
  /** Ronde nego aktif: 1 = tawaran awal penghuni (bisa Tawar Tengah), 2 = tawaran terakhir penghuni. */
  round?: 1 | 2;
  /** Hari terakhir pengingat WA dikirim saat nego belum dijawab. */
  remindedDay?: number;
}

export type RentContractType = 'monthly' | 'quarterly' | 'weekly';

/** Target investasi akhir permainan yang opsional (berbiaya besar untuk kas berlebih). */
export type LateGameInvestmentGoalId = 'reksa_kos' | 'dana_renovasi_megah' | 'dana_abadi_koskita';

/** P4-03: fokus target aktivitas harian pilihan pemain sesuai strategi. */
export type DailyTaskFocusId = 'seimbang' | 'bersih' | 'sosial';

export interface LateGameInvestmentState {
  /** Target investasi yang sedang dikumpulkan (opsional, tidak pernah wajib). */
  activeGoalId?: LateGameInvestmentGoalId | null;
  /** Jumlah kas yang sudah disetor ke target aktif. */
  saved?: number;
  /** Target investasi yang sudah selesai (dibayar sekali, tidak bisa diulang). */
  completedGoalIds?: LateGameInvestmentGoalId[];
}

export interface TenantData {
  lastFavoriteMealDay?: number;
  id: string;
  name: string;
  gender?: 'male' | 'female';
  archetype: TenantArchetype;
  archetypeLabel: string;
  bio: string;
  wishSummary: string;
  preferredPaint?: WallPaintId;
  preferredFurniture: FurnitureType[];
  /**
   * Persyaratan WAJIB dari calon penghuni ini sendiri (subset dari wishlist):
   * kamar belum bisa ditempati bila satu pun belum terpenuhi (tombol kamar disable).
   * Selain ini (preferredFurniture sisanya + cat) bersifat opsional/pelengkap bonus.
   */
  requiredFurniture?: FurnitureType[];
  excuse: string;
  dailyBudget: number;
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  hasHijab: boolean;
  hasCap: boolean;
  needsAC: boolean;
  wifiSensitive: boolean;
  messiness: number; // 0..1
  lateChance: number; // 0..1
  rentStatus: RentStatus;
  daysStayed: number;
  missedPayments: number;
  agreedRent: number;
  pendingRent?: number; // Tarif baru yang sudah disepakati & berlaku mulai siklus tagihan berikutnya
  pendingRentReasons?: string[]; // Rangkuman upgrade yang memicu penyesuaian tarif
  pendingRentDay?: number; // Hari terakhir penyesuaian tarif dicatat (maks 1 WA rangkuman/hari/kamar)
  rentNegotiation?: PendingRentNegotiation | null; // Nego aktif jika kenaikan melewati budget atau sifat pelit
  moveOutOnCycleEnd?: boolean; // Penghuni pamit pindah sopan setelah siklus tagihan saat ini berakhir
  nextBillDay?: number; // Hari jatuh tempo tagihan sewa berikutnya (tiap BILLING_CYCLE_DAYS = 10 hari)
  lastScheduleReminderBillDay?: number; // Siklus jatuh tempo terakhir yang sudah dikirimi pengingat jadwal WA
  lastBuDewiDay?: number; // Hari terakhir anak kos ini nitip Warung Bu Dewi (maks 1x/hari per penghuni)
  matchScore: number; // number of wishes matched on move-in
  activity?: TenantActivity;
  movedInDay?: number;
  movedInHour?: number;
  complaint?: TenantComplaint | null;
  // Sistem Cerita Anak Kos, Sifat, Kepuasan, Deposit & Penagihan
  trait?: TenantTrait;
  satisfaction?: number; // 0..100 (default 72)
  lastSatisfactionDelta?: number; // Perubahan kepuasan hari ini untuk ringkasan malam
  zeroSatisfactionDays?: number; // Hari berturut-turut kepuasan kritis (<=5%) sebelum pamit pindah
  depositPaid?: number; // Deposit 1 bulan saat masuk sebagai pengaman
  storyArcId?: NamedArcId;
  storyArcStep?: number; // 0..3 (3 = selesai)
  storyArcDone?: boolean;
  storyArcFailed?: boolean;
  storyArcOutcome?: string;
  storyArcReconciled?: boolean;
  letterDueDay?: number;
  dimasGrantedTime?: boolean;
  storyArcFollowupSeen?: boolean;
  politePayDay?: number; // Hari janji bayar jika ditagih baik-baik / dikasih tempo
  partialRentPaid?: number; // Cicilan 50% yang sudah dibayar agar pelunasan hanya menagih sisa
  politeEvictOnMiss?: boolean; // Janji "bayar besok" tidak ditepati → dipersilakan keluar
  graceBonusEligible?: boolean; // Peluang tip/review bagus kalau dikasih tempo
  contractBonusMonths?: number; // Perpanjangan kontrak 6 bulan (mis. Sari)
  lastArcTriggerDay?: number;
  lastSideStoryDay?: number;
  /** #34 Jenis kontrak sewa (default 'monthly' untuk save lama). */
  contractType?: RentContractType;
  /** #33 Nama penghuni yang merekomendasikan calon penyewa ini lewat jalur referensi WA. */
  referredByName?: string;
  /** #38 Tanggal ulang tahun penghuni (1..30 pada kalender RT 04). */
  birthdayDate?: number;
  /** P4-30: loyalitas penghuni 0..100 (opsional agar save lama tetap kompatibel). */
  loyalty?: number;
  sharedHarvestDay?: number;
  recentRenovation?: { day: number; paint?: WallPaintId; furniture?: FurnitureType };
  /** C-23: hari terakhir ngobrol & bantu tetangga kamar (maks. 1×/hari, opsional). */
  lastInteractionDay?: number;
}

export interface RoomState {
  id: number; // 101-103, 201-203 (Lantai 2), 301-303 (Blok B / Lahan Baru)
  name: string;
  floor: 1 | 2;
  block?: 'A' | 'B';
  wallPaint: WallPaintId;
  doorOpen: boolean;
  bathDoorOpen?: boolean;
  invitedIn?: boolean;
  lampBroken: boolean;
  lampOn?: boolean;
  bathLampOn?: boolean;
  fanOn?: boolean;
  furniture: Record<FurnitureType, boolean>;
  furnitureCondition?: Partial<Record<FurnitureType, number>>; // 0..100% kondisi barang
  cheapRepairRiskUntilDay?: Partial<Record<FurnitureType, number>>; // Risiko rusak lagi dalam 3 hari (tukang murah)
  furniturePos?: Partial<Record<FurnitureType, FurniturePlacement>>; // offset tata-letak kustom
  customRentDelta?: number; // Penyesuaian tarif khusus per kamar (-100rb .. +150rb)
  tenant: TenantData | null;
}

export interface TrashSpotState {
  id: string;
  x: number;
  z: number;
  roomIndex: number | null;
  active: boolean;
}

export interface NightGuestState {
  active: boolean;
  roomIndex: number;
  name: string;
}

export type HairStyle = 'short' | 'parted' | 'long' | 'ponytail' | 'hijab' | 'cap';
export type OutfitStyle = 'polo' | 'shirt' | 'hoodie' | 'batik';
export type BodyType = 'kurus' | 'normal' | 'berisi' | 'gendut';
export type BodyHeight = 'pendek' | 'sedang' | 'tinggi';
export type HeadAccessory = 'none' | 'glasses' | 'cap' | 'peci';

export interface PlayerAppearance {
  name: string;
  gender: 'male' | 'female';
  useIbuKosModel?: boolean; // Optional: explicit Ibu Kos (daster batik + rol rambut) 3D model!
  bodyBuild?: number; // 0 (Ramping) .. 100 (Berisi)
  heightRatio?: number; // 0 (Mungil) .. 100 (Tinggi)
  bodyType?: BodyType; // legacy fallback
  bodyHeight?: BodyHeight; // legacy fallback
  accessory?: HeadAccessory;
  skinColor: number;
  hairStyle: HairStyle;
  hairColor: number;
  outfitStyle: OutfitStyle;
  shirtColor: number;
  pantsColor: number;
}

export type SideBusinessType = 'none' | 'laundry' | 'kios';

/** Staf yang bisa digaji & dinegosiasikan upahnya */
export type StaffId = 'ujang' | 'rini';

export type LaundryServiceTier = 'reguler' | 'kilat';

export interface LaundryCustomer {
  id: string;
  name: string;
  clothesCount: number; // 1..4 pakaian (Rp 5.000 per pakaian)
  status: 'waiting_dropoff' | 'waiting_pickup';
  /** Tarif per pakaian saat serah terima, tanpa tip atau bonus. */
  acceptedPricePerItem?: number;
  machineIndex?: number;
  paymentMethod?: 'cash' | 'qris'; // Tunai (butuh kembalian) atau QRIS
  cashGiven?: number; // Uang tunai yang diserahkan pelanggan (misal Rp 20.000 / 50.000 / 100.000)
  /** Paket layanan Laundry: reguler (standar) atau kilat (+45% tarif & batas waktu ketat). */
  serviceTier?: LaundryServiceTier;
  /** Sisa waktu layanan (detik nyata) khusus order Kilat untuk bonus tepat waktu. */
  deadlineSeconds?: number;
  suppliesUsed?: boolean;
  urgentNotified?: boolean;
  /** ID kamar jika pelanggan ini adalah penghuni kos yang berlangganan Laundry. */
  tenantRoomId?: number;
  shirtColor: number;
  pantsColor: number;
  skinColor: number;
  hairColor: number;
  isFemale: boolean;
  hasHijab: boolean;
}

export interface LaundryMachineState {
  status: 'idle' | 'prep_wash' | 'washing' | 'washed' | 'drying' | 'done';
  customerId: string | null;
  customerName: string;
  clothesCount: number;
  progress: number; // 0..1 (untuk fase washing atau drying)
  hasDetergent?: boolean; // Sudah masukkan detergen ke laci mesin cuci bawah
  hasSoftener?: boolean; // Sudah masukkan pewangi ke laci mesin cuci bawah (+bonus tip wangi!)
  stainBonus?: boolean; // Bawa bonus tip noda bersih manual dari Papan Cek Noda
  condition?: number; // 0..100% kondisi mesin cuci
  cheapRepairRiskUntilDay?: number;
}

export interface LaundryHeldBundle {
  customerId: string;
  customerName: string;
  clothesCount: number;
  clean: boolean;
  fragrant?: boolean; // Pakai pewangi -> bonus tip pelanggan
  stainCleaned?: boolean; // Sudah dibersihkan nodanya di Papan Pengamatan Noda
  stainBonus?: boolean; // Bonus bersih manual dari Papan Noda
  ironed?: boolean; // Sudah disetrika licin di Zona Setrika Uap
  ironBonus?: boolean; // Bonus rapi manual dari Setrika Uap
}

export interface LaundryState {
  customers: LaundryCustomer[];
  machines: LaundryMachineState[];
  held: LaundryHeldBundle | null;
  doorOpen?: boolean;
  acceptingOrders?: boolean;
  closedByRiniDay?: number;
  todayLate?: number;
  todayRepairs?: number;
  lowStockNotified?: boolean;
  serviceNotified?: boolean;
  nextArrivalSeconds?: number;
  todayCustomersServed: number;
  todayClothesWashed: number;
  todayRevenue: number;
  totalRevenue: number;
}

export type StarterTraitId = 'ramah' | 'cekatan' | 'hemat';

/** P4-21/22: fase target akhir — setelah fasilitas lengkap, atau pasca level maksimal. */
export type EndgameGoalPhase = 'facilities' | 'post_max';

/** P4-21/22: ID target akhir (lihat `src/game/core/endgameGoals.ts`). */
export type EndgameGoalId =
  | 'fac_rooms_full'
  | 'fac_rating_max'
  | 'fac_laundry_1000'
  | 'fac_reputation_95'
  | 'fac_album_full'
  | 'legend_income_150'
  | 'legend_mewah_rooms'
  | 'legend_side_stories'
  | 'legend_hearts'
  | 'legend_laundry_3000'
  | 'legend_income_500'
  | 'legend_tenants_100'
  | 'legend_reputation_100'
  | 'legend_accreditation_4'
  | 'legend_branch_2'
  | 'legend_service_30'
  | 'legend_community_project';

/** P4-39..P4-45: catatan random event & dunia (batas negatif harian, jeda perbaikan, keseimbangan positif/negatif). */
export interface RandomEventTrackerState {
  /** Hari pemilik angka `negativeCount` / `positiveCount` di bawah. */
  day: number;
  negativeCount: number;
  positiveCount: number;
  /** Hari terakhir WiFi rusak & hari pertama terlihat sudah diperbaiki (masa jeda P4-42). */
  lastWifiBreakDay?: number;
  lastWifiFixDay?: number;
  /** Kamar yang lampunya terakhir putus karena event acak (deteksi perbaikan P4-42). */
  brokenLampRoomId?: number;
  lastLampBreakDay?: number;
  lastLampFixDay?: number;
  /** Riwayat hitungan event per hari (maks 14 hari) untuk evaluasi keseimbangan P4-43. */
  history?: { day: number; positive: number; negative: number }[];
}

export interface AlumniEntry {
  name: string; roomId: number; day: number; archetype: string;
  weddingLetterDay?: number;
  visit?: { kind: 'reuni' | 'berbagi'; day: number; completed: boolean };
  relationship?: number; reason?: 'pindah_baik' | 'tidak_diketahui';
}
export interface DepartureEntry {
  name: string; roomId: number; day: number; reason: string;
}
export interface StoryProgress {
  prologueSeen: boolean;
  claimedChapters: number[];
  /** P4-17: ID misi bab yang pernah tercapai — XP & centang tidak pernah turun. */
  missionDoneLatch?: string[];
  /** P4-21/22: ID target akhir (setelah fasilitas lengkap & pasca level maksimal) yang sudah diklaim. */
  claimedEndgameGoals?: string[];
  endgameService?: { day: number; streak: number; best: number };
  /** P4-25: riwayat jenis drama terakhir agar drama yang sama tidak berulang dalam waktu dekat. */
  recentDramaKinds?: { kind: string; day: number }[];
  /** P4-30: catatan keputusan Juragan terhadap penghuni (efek jangka panjang loyalitas). */
  tenantDecisionLog?: {
    tenantName: string;
    roomId: number;
    kind: string;
    day: number;
    loyaltyDelta: number;
  }[];
  completedSideStories: string[];
  /** Pilihan cerita pribadi, untuk dialog lanjutan dan kenangan. */
  sideStoryChoices?: Record<string, 'A' | 'B'>;
  complaintsResolvedCount: number;
  rentsCollectedCount: number;
  claimedAchievements?: string[];
  warungServedCount?: number;
  laundryServedCount?: number;
  passersbyGreetedCount?: number;
  communityEventsDone?: number;
  waOpenedCount?: number;
  dailyActivityCount?: number;
  lastComplaintDay?: number;
  /** Hari terakhir calon penghuni arc cerita sempat datang (maks 1×/hari). */
  namedArcProspectDay?: number;
  /** 6.5.3: fasilitas yang reaksinya sudah dikirim ke penghuni (sekali per fasilitas). */
  seenFacilityReactions?: string[];
  /** 6.5.4: tanda kerusakan/kebersihan terakhir per kamar untuk mendeteksi keluhan & ucapan syukur. */
  roomDefectSignatures?: Record<string, string>;
  /** 6.5.4: hari terakhir reaksi penghuni per kunci (maks 1 WA per kamar/hari). */
  tenantReactionDayByKey?: Record<string, number>;
  /** 6.5.7: kalimat sapaan terakhir per penghuni agar tidak berulang. */
  recentTenantLines?: Record<string, string[]>;
  somad?: import('./story/somad').SomadRecord;
  rivalSomadStage?: number;
  buDewiEpisode?: number;
  kangUjangEpisode?: number;
  mbakRiniEpisode?: number;
  pakRtEpisode?: number;
  celebratedChapters?: number[];
  epilogueSeen?: boolean;
  legacyPath?: string;
  finale?: { day: number; name: string; served: number; alumni: number; stories: number };
  lastEventDay?: number;
  seenMilestones?: string[];
  completedCharacterArcs?: NamedArcId[];
  failedCharacterArcs?: NamedArcId[];
  spawnedNamedTenants?: NamedArcId[];
  lastDilemmaDay?: number;
  completedDilemmas?: string[];
  recentDilemmas?: string[];
  recentWeeklyEvents?: string[];
  cheapRepairDueDay?: number;
  lastWeeklyEventDay?: number;
  seenWeeklyEvents?: string[];
  festivalStamps?: Partial<Record<import('./game/core/seasons').SeasonId, string>>;
  seenSeasonalFestivals?: string[];
  lastIncidentDay?: number;
  kosMelatiBought?: boolean;
  kosMelatiDefeated?: boolean;
  endingSeen?: boolean;
  seenEndings?: string[];
  /** Snapshot pada momen ending nyata, tidak berubah saat pemain melanjutkan. */
  endingHistory?: { milestone: 'rival' | 'epilogue' | 'bankruptcy'; id: string; day: number; reputation: number; arcsDone: number; arcsFailed: number; sideStories: number; money: number }[];
  /** Snapshot nama penghuni per kamar untuk mendeteksi alumni yang pindah */
  tenantRoster?: Record<string, string>;
  /** Riwayat alumni kos (penghuni yang sudah pindah/keluar) */
  alumni?: AlumniEntry[];
  /** Perpisahan yang bukan rekomendasi positif: tidak menambah jumlah alumni. */
  departures?: DepartureEntry[];
  /** Snapshot identitas dan hubungan penghuni untuk mendeteksi keluar dengan aman. */
  tenantRosterDetails?: Record<string, { id: string; relationship: number; satisfaction: number }>;
  mbahDarmiRecipeUnlocked?: boolean;
  ucokCourierActive?: boolean;
  curfewAllowedForUcok?: boolean;
  anggitaInternetActive?: boolean;
  anggitaPartnerActive?: boolean;
  /** Poin kedekatan (0–100, setara 0–5 ♥ ala Harvest Moon) per warga/penghuni. */
  npcAffinity?: Record<string, number>;
  /** Hari terakhir memberi bingkisan per NPC (maks. 1x per hari per NPC). */
  lastGiftDayByNpc?: Record<string, number>;
  /** ID heart event yang sudah pernah dipicu agar tidak berulang. */
  seenHeartEvents?: string[];
  /** Buku Koleksi RT 04: daftar jenis ikan yang pernah ditangkap. */
  discoveredFish?: FishingCatchId[];
  /** Buku Koleksi RT 04: rekor berat terbesar (kg) per spesies ikan. */
  bestFishWeightKg?: Partial<Record<FishingCatchId, number>>;
  /** Buku Koleksi RT 04: daftar jenis hasil panen kebun yang pernah dipanen. */
  discoveredCrops?: GardenCropId[];
  /** Buku Koleksi RT 04: favorit bingkisan NPC yang sudah terungkap (key NPC -> GiftItemId). */
  discoveredNpcFavorites?: Record<string, string>;
  /** Milestone Buku Koleksi / Album RT 04 yang sudah diklaim ('half' = 50%, 'full' = 100%). */
  claimedAlbumMilestones?: ('half' | 'full')[];
  /** #33 Hari terakhir penghuni mengirim rekomendasi teman via WA. */
  lastReferralDay?: number;
  /** #35 Hari terakhir drama bentrok kebiasaan antar-tetangga muncul di WA. */
  lastNeighborMediationDay?: number;
  /** #38 Kenangan ulang tahun yang sudah dirayakan di Album RT 04 (`key:date`). */
  birthdayMemories?: string[];
  /** #41 Hari terakhir alumni mengirim kabar & oleh-oleh via WA. */
  kosFriends?: { a: string; b: string; since: number; stage: number }[];
  kosMoments?: { day: number; sender: string; text: string }[];
  courtyard?: { day: number; kind: string; nextDay: number; answered?: boolean };
  farewellNotes?: { day: number; sender: string; text: string }[];
  bayuReferralDay?: number;
  lastKosMomentDay?: number;
  lastVisitDay?: number;
  lastAlumniGiftDay?: number;
  /** #43 Rekor omzet Laundry harian tertinggi (untuk Koran RT 04 Akhir Musim). */
  bestLaundryDayRevenue?: number;
  /** #43 Indeks musim terakhir yang sudah diterbitkan Koran RT 04-nya. */
  lastNewspaperSeasonIndex?: number;
  lastNewspaperStats?: { playerScore: number; rivalScore: number; occupied: number; served: number; shipping: number; laundry: number; headline: string };
  /** P4-39..P4-45: catatan random event & dunia (opsional agar save lama tetap kompatibel). */
  randomEvents?: RandomEventTrackerState;
  /** B-14: hari terakhir kejadian acak kontekstual muncul (maks. 1×/hari, opsional). */
  lastContextualEventDay?: number;
}

export interface RetentionState {
  /** Tanggal kalender lokal terakhir klaim absen harian (YYYY-MM-DD). */
  lastLoginDate?: string;
  /** Panjang streak absen harian (1..7). */
  loginStreak?: number;
  /** Timestamp (ms) terakhir kali pemain aktif/menyimpan game untuk hitung offline income. */
  lastSeenTimestamp?: number;
}

export interface StaffAutomationState {
  /** Kang Ujang otomatis membersihkan sampah halaman & perbaikan ringan harian. */
  ujangAutoMaintain?: boolean;
  /** Mbak Rini bekerja 2× lebih cepat menyelesaikan antrean laundry. */
  riniAutoLaundry?: boolean;
}

export interface ToolUpgradesState {
  /** Penyiram Otomatis Kebun KosKita (semua bedeng tersiram otomatis tiap pagi). */
  autoSprinkler?: boolean;
  /** Joran Pro Lahan Kiri (peluang ikan Segar & Langka lebih tinggi, kurangi sampah). */
  proFishingRod?: boolean;
}

export interface DebtAndRiskState {
  loanBalance: number;
  loanSource?: 'none' | 'bank' | 'rentenir' | 'kur';
  loanInterestRate?: number;
  loanAutoDebit?: boolean; // Auto-debit cicilan minimal tiap 30 hari jika saldo cukup
  criticalDebtStartDay?: number | null; // Masa kritis 14 hari misi "Lunasi Utang"
  powerCutUntilDay?: number; // Listrik diputus 1 hari saat saldo minus
  staffStrikeUntilDay?: number; // Staf mogok saat gaji gagal dibayar / saldo minus
  unpaidStaffSalary?: number; // Tunggakan gaji staf yang belum terbayar dari bulan lalu
  forceCollectDates?: number[]; // Daftar hari menagih paksa (untuk cek >=3x/bulan)
  badReviewPenaltyUntilDay?: number; // Penalti review jelek di WA grup kampung
  evictDisciplineUntilDay?: number; // 14 hari peluang telat bayar penghuni lain turun
  preventiveServiceUntilDay?: number; // Servis preventif mingguan Kang Ujang aktif sampai hari ini
  emergencyRescueStartDay?: number | null; // Misi darurat <1.5★ "Selamatkan Nama Kos" (7 hari)
  lateRepairsCount?: number; // Statistik penyebab bangkrut
  forceCollectTotalCount?: number;
  laundrySupplies?: number; // Stok deterjen/pewangi (satuan pakaian)
  warungSupplies?: number; // Stok bahan baku warung (satuan porsi)
  rentMarkupPct?: number; // Kenaikan sewa global dari dilema (mis. +10%)
  bonusStarterRecipe?: boolean; // Bonus 1 resep warung saat mulai baru pasca bangkrut
}

export type GardenCropId = 'kangkung' | 'cabai' | 'tomat' | 'jagung' | 'sawi' | 'wortel';

export interface LeftLotGardenPlotState {
  unlocked: boolean;
  crop: GardenCropId | null;
  growthDays: number;
  wateredToday: boolean;
  /** Tanah alami telah dicangkul (opsional pada save kebun lama). */
  tilled?: boolean;
  /** Berapa kali bedeng ini diberi Pupuk Subur (naikkan peluang Panen Kualitas Emas ★). */
  fertilizedCount?: number;
  /** Berapa kali tanaman dirawat/disiram secara rutin sejak ditanam. */
  careCount?: number;
}

export interface LeftLotGardenState {
  waterRemaining?: number;
  /** Tingkat lahan kebun tepi danau 1–5; tidak ada pada save lama. */
  fieldLevel?: number;
  plots: LeftLotGardenPlotState[];
  totalHarvested: number;
  /** Stok bibit sayur yang dibeli di Toko Tanaman Pasar RT 04 (opsional demi kompatibilitas save lama). */
  seedStock?: Partial<Record<GardenCropId, number>>;
  /** Stok pupuk percepat tumbuh (+1 hari) dari Toko Tanaman Pasar RT 04. */
  fertilizerStock?: number;
  /** Stok hasil panen kebun yang tersimpan di Tas pemain sebelum disetor ke Kotak Kirim. */
  harvestStock?: Partial<Record<GardenCropId, number>>;
  /** Stok hasil panen kebun Kualitas Emas (★, 1,5× harga) yang tersimpan di Tas pemain. */
  goldHarvestStock?: Partial<Record<GardenCropId, number>>;
}

export type FishingFishId = 'lele' | 'nila' | 'gurame' | 'patin';
export type FishingTrashId = 'sepatu_tua' | 'kaleng_bekas' | 'ranting_kayu' | 'tulang_ikan' | 'botol_kaca';
export type FishingCatchId = FishingFishId | FishingTrashId;
export type FishingBaitId = 'cacing' | 'pelet_emas';

export interface LeftLotFishingState {
  lastFishedDay: number;
  castsToday: number;
  totalCaught: number;
  bestCatchId?: FishingCatchId | null;
  pendingCatchId?: FishingCatchId | null;
  pendingSweetSpot?: boolean;
  pendingWeightKg?: number;
  /** Stok ikan/tangkapan di Tas pemain (bisa ditaruh ke Kotak Kirim, Warung, atau bingkisan warga). */
  fishStock?: Partial<Record<FishingCatchId, number>>;
  /** Jumlah ikan "Ikan Babon" (+20% harga jual, berat >= 85% maxKg) yang berada di dalam `fishStock`. */
  trophyFishStock?: Partial<Record<FishingCatchId, number>>;
  /** Status kepemilikan joran pancing (dibeli di Toko Pancing Pasar RT 04; save lama dengan totalCaught > 0 otomatis dianggap punya). */
  ownedFishingRod?: boolean;
  /** Level joran: 0 = belum punya, 1 = Joran Pemula, 2 = Joran Pro. */
  fishingRodTier?: 0 | 1 | 2;
  /** Stok umpan pancing habis pakai dari Toko Pancing Pasar RT 04. */
  baitStock?: Partial<Record<FishingBaitId, number>>;
  /** Umpan pancing yang sedang dipilih/dipasang sebelum melempar kail. */
  activeBait?: FishingBaitId | null;
  /** Rekor berat terbesar (kg) per spesies ikan yang pernah ditangkap. */
  bestWeightBySpecies?: Partial<Record<FishingCatchId, number>>;
}

export type ShippingBinSource = 'garden' | 'fishing';

export interface ShippingBinItem {
  source: ShippingBinSource;
  itemId: string;
  label: string;
  basePrice: number;
  quantity: number;
}

export interface LeftLotShippingBinState {
  items: ShippingBinItem[];
  totalShippedCount: number;
  totalShippedEarned: number;
  lastPayoutDay?: number | null;
  lastPayoutAmount?: number;
  /** Rekor setoran Kotak Kirim tertinggi yang pernah dicairkan Bang Ucok (untuk dialog spesial). */
  bestPayoutAmount?: number;
  /** Kunci Hot Item harian saat setoran pertama hari itu agar pembelian petak ekspansi siang tidak membatalkan bonus +35%. */
  lockedHotItemDay?: number;
  lockedHotItemId?: string;
}

export interface CommunityOrderRequirement {
  kind: 'garden' | 'fish' | 'expansion';
  itemId: string;
  label: string;
  qty: number;
}

export interface CommunityOrderState {
  id: string;
  requester: string;
  title: string;
  description: string;
  requirements: CommunityOrderRequirement[];
  startDay: number;
  deadlineDay: number;
  rewardMoney: number;
  rewardReputation: number;
  rewardSeedCropId: GardenCropId;
  rewardSeedQty: number;
  completed: boolean;
}

export type LeftLotExpansionPlotId =
  | 'extra_veggie'
  | 'fruit_orchard'
  | 'greenhouse'
  | 'fish_smokehouse';

export interface LeftLotExpansionPlotState {
  unlocked: boolean;
  /** Akumulasi hari tumbuh (mendukung pecahan saat melambat di salju / cepat di Rumah Kaca). */
  growthProgress: number;
  /** Jumlah panen siap ambil yang menumpuk di petak (maks 4). */
  readyBatches: number;
  totalHarvested: number;
  /** Tingkat perluasan lahan ke belakang (1 = dasar, 3 = paling luas) untuk lahan utama. */
  landLevel?: number;
}

export type ExpansionBagItemId = LeftLotExpansionPlotId | 'ikan_asap' | 'selai_buah';

export interface LeftLotExpansionState {
  plots: Record<LeftLotExpansionPlotId, LeftLotExpansionPlotState>;
  lastAdvancedDay: number;
  totalProcessedShipped: number;
  /** Stok hasil panen petak ekspansi & produk olahan 2× yang tersimpan di Tas pemain. */
  harvestStock?: Partial<Record<ExpansionBagItemId, number>>;
}

export type PendingOnlineOrderKind = 'furniture' | 'plant';

export interface PendingOnlineOrder {
  readonly id: string;
  readonly kind: PendingOnlineOrderKind;
  readonly itemId: string;
  readonly label: string;
  readonly quantity: number;
  readonly basePrice: number;
  readonly shippingFee: number;
  readonly orderedDay: number;
  /** Indeks kamar tujuan pesanan (opsional; dipakai mencegah double-tap per kamar tanpa memblokir kamar lain). */
  readonly roomIndex?: number;
}

export type KosIdentity = 'mahasiswa' | 'karyawan' | 'asri' | 'premium' | 'keluarga';

export interface GameState {
  kosIdentity?: KosIdentity;
  kosIdentityDay?: number;
  kosFocus?: KosIdentity;
  kosName: string;
  /** Progres rumah pribadi (opsional untuk save lama). */
  ownerHouse?: import("./game/core/ownerHouseProgress.ts").OwnerHouseProgress;
  ownerFurniture?: import("./game/core/ownerFurniture.ts").OwnerFurnitureInventory;
  ownerDecor?: import("./game/core/ownerDecor.ts").Layout;
  cookedRecipes?: string[];
  lastOutdoorDay?: Partial<Record<'lake_fish' | 'garden_crop', number>>;
  ownerLife?: import("./game/core/ownerLife.ts").OwnerLife;
  player: PlayerAppearance;
  money: number;
  day: number;
  timeOfDay: number; // 0..24 (starts 7.0)
  weather?: 'sunny' | 'rain' | 'cloudy';
  /** Hujan pernah turun hari ini, disimpan agar kebun tetap terairi walau malam cerah. */
  rainOccurredToday?: boolean;
  branchCount?: number; // Nomor cabang Prestige (mulai 1); tidak menambah tarif sewa otomatis.
  runStats?: import("./game/core/lifetimeStats.ts").RunStats;
  monthlyCare?: import("./game/core/monthlyGoals.ts").MonthlyCareProgress;
  prestigeScenario?: 'renovasi' | 'komunitas' | 'usaha';
  prestigeHistory?: { branch: number; day: number; rating: number; revenue: number; tenants: number; endings: string[]; trophies: string[] }[];
  villageFundedLevel?: number;
  bannerInstalled?: boolean; // Spanduk "TERIMA KOS" di pagar depan (mempercepat calon penghuni di awal game)
  plantStock?: { bonsai: number; maple: number };
  /** Pesanan Toko Online HP (+15% ongkir) yang dikirim kurir dan tiba besok pagi (opsional demi kompatibilitas save lama). */
  pendingOnlineOrders?: PendingOnlineOrder[];
  /** Pesanan Komunitas Mingguan RT 04 yang aktif di HP Juragan (opsional demi kompatibilitas save lama). */
  communityOrder?: CommunityOrderState | null;
  saveVersion?: number; // Schema version untuk migrasi save yang aman
  galonStock?: number; // Stok galon siap jual di Kios Teras
  tokenQuota?: number; // Kuota saldo agen Token Listrik PLN
  customPlants?: { id: string; kind: 'bonsai' | 'maple'; x: number; z: number; wateredDay?: number }[];
  story?: StoryProgress;
  starterTrait?: StarterTraitId;
  /** Pilihan cerita & kenangan prolog (kosmetik; tidak mengubah ekonomi). */
  introNarrative?: import("./story/introNarrative.ts").IntroNarrativeProgress;
  rating: number; // 1.0..5.0
  rooms: RoomState[];
  inventory: Record<FurnitureType, number>;
  upgrades: Record<GlobalUpgradeType, boolean>;
  sideBusiness: SideBusinessType;
  laundry?: LaundryState;
  /** Kebun sayur mini di Lahan Kiri (opsional agar save lama tetap kompatibel). */
  leftLotGarden?: LeftLotGardenState;
  /** Aktivitas mancing di sungai Lahan Kiri (opsional agar save lama tetap kompatibel). */
  leftLotFishing?: LeftLotFishingState;
  /** Kotak Kirim hasil panen & mancing Lahan Kiri (opsional agar save lama tetap kompatibel). */
  leftLotShippingBin?: LeftLotShippingBinState;
  /** Ekspansi 4 petak Hybrid 2+2 Lahan Kiri (opsional agar save lama tetap kompatibel). */
  leftLotExpansion?: LeftLotExpansionState;
  /** Level kapasitas Tas pemain (1=10, 2=20, 3=35; opsional agar save lama tetap kompatibel). */
  bagLevel?: 1 | 2 | 3;
  /** Akreditasi Kos Teladan 4 tingkat dari inspeksi 14-harian Pak RT Hendra (opsional). */
  accreditation?: {
    tier: 0 | 1 | 2 | 3 | 4;
    lastInspectionDay: number;
    lastScore: number;
  };
  /** Penanda barang Pasar Loak Akhir Pekan RT 04 yang sudah dibeli (opsional). */
  fleaMarketBought?: Record<string, boolean>;
  wifiBroken: boolean;
  trashSpots: TrashSpotState[];
  pulledWeedIds?: string[];
  /** Hari in-game saat rumpun rumput liar yang sudah dicabut tumbuh lagi. */
  weedRegrowAt?: Record<string, number>;
  prospectiveTenant: TenantData | null;
  prospectiveArrivedHour?: number;
  prospectiveArrivedDay?: number;
  nightGuest: NightGuestState;
  ojolOrder: OjolOrderState;
  warungSpecialDay?: number;
  warungSpecialCount?: number;
  buDewiOrder?: {
    roomIndex: number;
    tenantName: string;
    itemLabel: string;
    cost: number;
    tip: number;
    paidUpfront?: boolean;
    /** 'pending_wa' = penghuni baru chat WA minta titip (belum transfer); default 'accepted' */
    status?: 'pending_wa' | 'accepted';
    /** true = titipan berasal dari chat WA (penghuni tidak ditemui langsung). */
    viaWa?: boolean;
    /** Jam batas antar (default 21.5 = 21:30) */
    deadlineHour?: number;
    /** Jam kresek ditaruh, bukan waktu penghuni bangun. */
    deliveredHour?: number;
    payoutReceived?: boolean;
    pickedUp: boolean;
    placedAtDoor?: boolean;
    notifiedViaWa?: boolean;
    day: number;
  } | null;
  /** Hari terakhir WA otomatis titip Warung Bu Dewi dikirim (maks 1×/malam) */
  buDewiWaPromptDay?: number;
  whatsappMessages?: WhatsAppMessage[];
  bankHistory?: BankTransaction[];
  /** Riwayat ringkas harian untuk Laporan Mingguan di HP (dicatat saat ganti hari). */
  dailyReportHistory?: DailyReportSnapshot[];
  /** Notifikasi HP Juragan yang belum dibuka (penyewa baru, tagihan jatuh tempo, keluhan). */
  phoneBadge?: PhoneBadgeState;
  /** Preset jarak kamera terakhir yang dipilih (dekat/sedang/lebar), ikut di save. */
  cameraPreset?: CameraDistancePreset;
  totalEarned: number;
  totalSpent?: number;
  tenantsServed: number;
  /** Preset kesulitan yang dipilih saat mulai main (save lama = Normal) */
  difficulty?: 'santai' | 'normal' | 'ketat';
  energy?: number; // 0..100 stamina
  dailyChores?: {
    day: number;
    sweptMorning: boolean;
    wateredAfternoon: boolean;
    codDelivered: boolean;
    coffeeSoldCount: number;
    coffeeTenantIds?: string[];
    galonRefilled: boolean;
    galonSoldCount?: number;
    tokenSoldCount?: number;
    streetHelpCount?: number;
    helpedStreetNpcIds?: string[];
    promotedStreetNpcIds?: string[];
    streetDealUsed?: boolean;
    ojolArrivedToday?: number;
    emergencyDailyRentUsed?: boolean;
    emergencyAdvanceRentUsed?: boolean;
    comboCount?: number;
    bonusClaimed?: boolean;
    /** Perayaan semua tugas harian tuntas sudah dijalankan hari ini (sekali/hari). */
    celebratedAllDone?: boolean;
  };
  happyStreakDays?: number;
  catVisits?: { meals: number; lastDay: number };
  hasPetCat?: boolean; // 3D Kucing Peliharaan
  petCatName?: string;
  petCatPettedDay?: number;
  catFedDay?: number;
  catBed?: boolean;
  catBowl?: boolean;
  hasPetDog?: boolean; // 3D Anjing Pug
  petDogName?: string;
  petDogPettedDay?: number;
  staffHired?: boolean; // 3D Kang Ujang (Penjaga & Kebersihan Kos)!
  laundryStaffHired?: boolean; // 3D Mbak Rini (Staf Penjaga Laundry Rp 1.500.000)!
  staffSalary?: Partial<Record<StaffId, number>>; // Gaji bulanan hasil negosiasi
  staffMorale?: Partial<Record<StaffId, number>>; // 0..100, dari hasil negosiasi & gaji
  staffStrikeDays?: Partial<Record<StaffId, number>>; // Hari mogok masing-masing staf (day-based)
  staffSalaryNegotiatedDay?: Partial<Record<StaffId, number>>; // Hari terakhir negosiasi gaji per staf (cooldown)
  lastDramaDay?: number;
  exteriorPaint?: 'default' | 'putih' | 'sage' | 'terakota' | 'biru' | 'krem_cerah';
  promoDiscountActive?: boolean;
  testMode?: boolean; // Mode Tes aktif (kebal bangkrut & bebas uang)
  reputation?: number; // 0..100 reputasi moral/sosial Juragan (untuk ending & dilema)
  risk?: DebtAndRiskState;
  chapterCheckpointJson?: string; // Save otomatis awal bab untuk opsi ulang saat bangkrut
  chapterCheckpointLevel?: number;
  // ===== 5 Fitur Anti-Bosen + Level Unlock (opsional agar 100% kompatibel save lama) =====
  kosTheme?: KosThemeId;
  unlockedThemes?: KosThemeId[];
  yardDecor?: Partial<Record<YardDecorId, boolean>>;
  activeDrama?: SocialDramaState | null;
  activeSeasonEvent?: SeasonEventState | null;
  cariKosReviews?: CariKosReview[];
  weeklyChallenge?: WeeklyChallengeState;
  /** Retensi mobile: streak absen harian & timestamp terakhir main untuk offline income. */
  retention?: RetentionState;
  /** Upgrade otomasi staf (mid-late game). */
  staffAutomation?: StaffAutomationState;
  /** Upgrade alat kebun & pancing Lahan Kiri (money sink mid-late game). */
  toolUpgrades?: ToolUpgradesState;
  /** Target investasi akhir permainan opsional (opsional agar save lama tetap kompatibel). */
  lateGameInvestment?: LateGameInvestmentState;
  /** P4-03: fokus target aktivitas harian pilihan pemain hari ini (opsional agar save lama kompatibel). */
  dailyTaskFocus?: { day: number; focusId: DailyTaskFocusId };
  /** P4-05: status klaim tantangan aktivitas harian late game (opsional agar save lama kompatibel). */
  dailyTaskChallenge?: { day: number; claimed?: boolean };
  seenExpansionReminders?: string[];
}

export type KosThemeId = 'klasik' | 'minimalis' | 'industrial' | 'japandi' | 'sultan';
export type YardDecorId = 'motor_canopy' | 'gazebo_taman' | 'lonceng_angin' | 'jam_dinding' | 'pot_gantung' | 'lampu_hias';

export interface SocialDramaState {
  id: string;
  kind: 'musik_malam' | 'rebutan_kamar_mandi' | 'parkir_motor' | 'teras_berantakan' | 'jemuran_hilang' | 'masak_bareng' | 'piring_numpuk' | 'antre_jemuran';
  title: string;
  desc: string;
  roomIndex: number;
  tenantA: string;
  tenantB: string;
  dayTriggered: number;
  resolved: boolean;
}

export interface SeasonEventState {
  kind: 'normal' | 'tanggal_tua' | 'musim_maba' | 'hujan_ekstrem' | 'lebaran';
  label: string;
  desc: string;
  dayStarted: number;
  thrPaid?: boolean;
}

export interface CariKosReview {
  id: string;
  author: string;
  stars: number; // 1..5
  text: string;
  day: number;
  tag: string;
}

export interface WeeklyChallengeState {
  week: number;
  kind: 'collect_rent' | 'resolve_drama' | 'jastip_warung' | 'repair_or_clean' | 'lake_fish' | 'garden_crop';
  title: string;
  target: number;
  progress: number;
  rewardMoney: number;
  rewardRating: number;
  rewardLabel: string;
  claimed: boolean;
  /** B-18: true bila tantangan dipilih dinamis mengikuti kondisi kos (opsional). */
  dynamic?: boolean;
  /** B-18: alasan pemilihan dinamis (opsional, aman untuk save lama). */
  dynamicReason?: string;
}

/** Toko Pasar Kampung RT 04 (kategori yang sama dengan Promo Harian Pasar). */
export type MarketShopId =
  | 'seed'
  | 'fishing'
  | 'furniture'
  | 'electronics'
  | 'sanitation'
  | 'decor_material'
  | 'pet';

/** Model 3D NPC yang berdiri di dunia; dipakai juga oleh potret dialog agar sama persis dengan NPC-nya. */
export interface NpcModelLook {
  glb: string;
  height: number;
  gender: 'male' | 'female';
}

export interface InteractableInfo {
  id: string;
  kind:
    | 'door'
    | 'bath_door'
    | 'trash'
    | 'wifi'
    | 'notice_board'
    | 'lamp'
    | 'prospective'
    | 'tenant'
    | 'night_guest'
    | 'furniture_slot'
    | 'bed_sleep'
    | 'placed_plant'
    | 'garden_bench'
    | 'elevator'
    | 'ojol_courier'
    | 'side_business'
    | 'laundry_customer'
    | 'laundry_machine'
    | 'laundry_stain_board'
    | 'laundry_ironing'
    | 'laundry_sign'
    | 'laundry_door'
    | 'warung_tenda'
    | 'ac'
    | 'pet_cat'
    | 'pet_dog'
    | 'staff_npc'
    | 'rival_somad'
    | 'street_npc'
    | 'market_shop_notice'
    | 'banner_kos'
    | 'adjacent_lot_sale'
    | 'future_lot_sale'
    | 'dispenser_galon'
    | 'yard_chore'
    | 'weed'
    | 'zone_portal_left'
    | 'zone_portal_market'
    | 'zone_portal_kos'
    | 'zone_portal_left_top'
    | 'zone_portal_market_west'
    | 'street_end_locked'
    | 'left_lot_water_pump'
    | 'left_lot_garden_plot'
    | 'left_lot_fishing_spot'
    | 'lake_bench'
    | 'left_lot_shipping_bin'
    | 'left_lot_expansion_plot'
    | 'owner_room_entry'
    | 'owner_room_exit'
    | 'owner_room_bed'
    | 'owner_room_desk'
    | 'owner_room_activity'
    | 'owner_room_switch';
  label: string;
  roomIndex?: number;
  trashId?: string;
  weedId?: string;
  slotType?: FurnitureType;
  laundryIndex?: number;
  warungIndex?: number;
  gardenPlotIndex?: number;
  expansionPlotId?: LeftLotExpansionPlotId;
  npcName?: string;
  npcRole?: string;
  /** Model NPC ini di dunia (mis. penjual Pasar V4) supaya potret dialog mengikutinya. */
  npcModel?: NpcModelLook;
  /** Toko Pasar RT 04 yang dijaga NPC penjual ini (pembelian lewat dialognya). */
  marketShop?: MarketShopId;
}
