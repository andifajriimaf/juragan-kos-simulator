import type { CameraMode } from './camera';

/** The slice of PlayerControls that DOM input handlers read and write. */
export interface InputHost {
  readonly enabled: boolean;
  readonly cameraMode: CameraMode;
  wasDragging: boolean;
  isoZoom: number;
  isoYaw: number;
  isoPitch: number;
  yaw: number;
  pitch: number;
  cancelAutoCamera(): void;
  setJoystick(x: number, y: number): void;
  clearWalkTarget(): void;
}
