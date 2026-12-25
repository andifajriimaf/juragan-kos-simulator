// Update per-frame pemain: kontrol gerak, jalan intro otomatis, ambience & audio
// lalu lintas, penutupan pintu otomatis, privasi kamar, energi lari/duduk, dan
// tampilan tombol lari/joystick. Dipisah dari main.ts.

import { sfx, type AmbienceZone } from '../audio/index';
import type { AABB } from '../world/KosWorld';
import type { GameState } from '../types';
import { computeSprintEnergyAfter, SPRINT_ENERGY_FLOOR } from '../game/core/sleepRules';

type AmbienceSurface = 'tile' | 'road' | 'grass';

/** Bagian JuraganKosGame yang dibaca & ditulis update pemain per frame. */
export interface PlayerAudioEnergyHost {
  readonly controls: {
    movementLocked: boolean;
    playerPos: { x: number; y: number; z: number };
    charFacingYaw: number;
    isSitting: boolean;
    isSprinting: boolean;
    canSprint: boolean;
    sprintLocked: boolean;
    /** Tombol keyboard aktif (opsional; dipakai mendeteksi Shift saat stamina kurang). */
    readonly keys?: ReadonlySet<string>;
    update(
      dt: number,
      elapsed: number,
      colliders: AABB[],
      state: GameState,
      isTrafficBlocking?: (x: number, z: number) => boolean,
      onTrafficWarning?: () => void
    ): void;
  };
  readonly world: {
    isPlayerMovementLocked(): boolean;
    fillAllColliders(out: AABB[]): AABB[];
    setPlayerWalking(walking: boolean): void;
    getPassingVehicleSound(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null;
  };
  readonly state: GameState;
  readonly elapsed: number;
  readonly timeSpeed: 1 | 2 | 3;
  readonly combinedColliders: AABB[];
  readonly overrideColliders?: AABB[] | null;
  readonly activeZone?: AmbienceZone;
  readonly forceMovementLocked?: boolean;
  readonly introWalkActive: boolean;
  readonly isStarted: boolean;
  readonly isModalOpen: boolean;
  readonly isDialogueVisible: boolean;
  readonly isPhoneVisible: boolean;
  readonly elEnergyFill: HTMLElement | null;
  readonly elJoyBase: HTMLElement | null;
  readonly elJoyKnob: HTMLElement | null;
  readonly elTouchSprint: HTMLElement | null;
  lastEnergyPct: number;
  lastSprintVisual: boolean;
  lastSprintLockedVisual: boolean;
  checkRoadCrossing(x: number, z: number): boolean;
  handleRoadCrossingHonk(): void;
  /** Suara kendaraan lewat khusus zona aktif (mis. kendaraan pasar); fallback ke kendaraan kos. */
  getPassingVehicleSound?(px: number, pz: number): { kind: 'motor' | 'car'; proximity: number } | null;
  updateAutoCloseDoors(): void;
  checkTenantRoomPrivacy(dt: number): void;
  /** Feedback singkat saat stamina tidak cukup untuk lari. */
  staminaLowFeedback?: () => void;
}

export function updatePlayerAudioAndEnergyState(
  host: PlayerAudioEnergyHost,
  dt: number,
  prevPx: number,
  prevPz: number
): boolean {
  host.controls.movementLocked = Boolean(host.forceMovementLocked) || host.world.isPlayerMovementLocked();
  host.controls.update(
    dt,
    host.elapsed,
    host.overrideColliders ?? host.world.fillAllColliders(host.combinedColliders),
    host.state,
    host.checkRoadCrossing,
    host.handleRoadCrossingHonk
  );
  if (host.introWalkActive) {
    // Auto-walk Juragan smoothly from the outside sidewalk through the gate into the yard!
    const targetZ = 3.72;
    if (host.controls.playerPos.z > targetZ) {
      host.controls.playerPos.z = Math.max(targetZ, host.controls.playerPos.z - dt * 1.95);
      host.controls.charFacingYaw = Math.PI;
      host.world.setPlayerWalking(true);
    } else {
      host.world.setPlayerWalking(false);
    }
  }
  const moveStep = Math.hypot(host.controls.playerPos.x - prevPx, host.controls.playerPos.z - prevPz);
  const isWalkingNow = host.isStarted && !host.controls.isSitting && moveStep > 0.004;
  const pzNow = host.controls.playerPos.z;
  const pxNow = host.controls.playerPos.x;
  const isIndoorsNow = pzNow < -3.55 || (pxNow > 16.0 && pxNow < 21.3 && pzNow > 0.7 && pzNow < 4.4);
  const surfaceNow: AmbienceSurface = isIndoorsNow || pzNow < -1.1 ? 'tile' : pzNow >= 5.9 ? 'road' : 'grass';
  const moveSpeedRatio = dt > 0.001 ? (moveStep / dt) / 3.8 : 1;
  sfx.updateAmbience(
    dt,
    host.state.timeOfDay,
    host.state.weather ?? 'sunny',
    isWalkingNow,
    isIndoorsNow,
    surfaceNow,
    moveSpeedRatio,
    host.timeSpeed,
    host.activeZone ?? 'kos'
  );
  const uiOverlayOpen = !host.isStarted || host.isModalOpen || host.isDialogueVisible || host.isPhoneVisible;
  sfx.setDucking(uiOverlayOpen);
  const trafficAudioActive = host.isStarted && !isIndoorsNow && pzNow >= 2.2;
  const passingVeh = trafficAudioActive
    ? host.getPassingVehicleSound
      ? host.getPassingVehicleSound(pxNow, pzNow)
      : host.world.getPassingVehicleSound(pxNow, pzNow)
    : null;
  sfx.updateTrafficAudio(dt, trafficAudioActive, passingVeh);
  host.updateAutoCloseDoors();
  host.checkTenantRoomPrivacy(dt);
  host.controls.canSprint = (host.state.energy ?? 100) > SPRINT_ENERGY_FLOOR;
  const isSprintingNow = host.isStarted && isWalkingNow && host.controls.isSprinting;
  if (isSprintingNow) {
    // Pengurangan stamina santai saat lari (~1.35%/dtk; berhenti otomatis di 8%)
    host.state.energy = computeSprintEnergyAfter(host.state.energy ?? 100, dt);
    const pct = Math.round(host.state.energy);
    if (host.elEnergyFill && pct !== host.lastEnergyPct) {
      host.lastEnergyPct = pct;
      host.elEnergyFill.style.width = `${pct}%`;
    }
  } else if (host.controls.isSitting && (host.state.energy ?? 100) < 100) {
    host.state.energy = Math.min(100, (host.state.energy ?? 100) + dt * 5.5);
    const pct = Math.round(host.state.energy);
    if (host.elEnergyFill && pct !== host.lastEnergyPct) {
      host.lastEnergyPct = pct;
      host.elEnergyFill.style.width = `${pct}%`;
    }
  }
  if (isSprintingNow !== host.lastSprintVisual) {
    const prevSprint = host.lastSprintVisual;
    host.lastSprintVisual = isSprintingNow;
    host.elJoyBase?.classList.toggle('sprinting', isSprintingNow);
    host.elJoyKnob?.classList.toggle('sprinting', isSprintingNow);
    // Sprint berhenti otomatis karena stamina habis → beri feedback singkat.
    if (prevSprint && !isSprintingNow && host.isStarted && host.controls.sprintLocked) {
      host.staminaLowFeedback?.();
    }
  }
  // Menahan Shift saat stamina di bawah batas lari → beri feedback (cooldown di pemanggil).
  const shiftHeld = Boolean(
    host.controls.keys?.has('ShiftLeft') || host.controls.keys?.has('ShiftRight')
  );
  if (shiftHeld && isWalkingNow && !host.controls.canSprint) {
    host.staminaLowFeedback?.();
  }
  const locked = host.controls.sprintLocked;
  if (host.elTouchSprint && locked !== host.lastSprintLockedVisual) {
    host.lastSprintLockedVisual = locked;
    host.elTouchSprint.classList.toggle('active', locked);
    host.elTouchSprint.textContent = locked ? '🏃 Lari: ON' : '🏃 Lari';
  }
  return isSprintingNow;
}
