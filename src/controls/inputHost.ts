import type { CameraMode } from './camera';

/** The slice of PlayerControls that DOM input handlers read and write. */
export interface InputHost {
  readonly enabled: boolean;
  readonly cameraMode: CameraMode;
  readonly photoMode: boolean;
  wasDragging: boolean;
  isoZoom: number;
  isoYaw: number;
  isoPitch: number;
  yaw: number;
  pitch: number;
  cancelAutoCamera(): void;
  setJoystick(x: number, y: number): void;
  clearWalkTarget(): void;
  /** Zoom manual mengalahkan peluncuran preset jarak kamera yang sedang berjalan. */
  clearZoomTarget(): void;
  /** Mode Foto: putar, zoom, dan geser kamera bebas. */
  photoOrbit(dYaw: number, dPitch: number): void;
  photoZoom(factor: number): void;
  photoPanPixels(dxPx: number, dyPx: number): void;
}
