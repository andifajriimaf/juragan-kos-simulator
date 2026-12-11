# Audit Render Loop & Alokasi (Three.js)

Audit fokus: alokasi objek di dalam loop render, tipe longgar, lifecycle GPU/DOM, dan
pemisahan tanggung jawab. Semua perubahan **tidak mengubah perilaku maupun visual 3D**:
koordinat, jarak, bias skor interaksi, dan urutan pemeriksaan tetap sama persis.

## Temuan & status

| # | Temuan | Lokasi | Status |
|---|--------|--------|--------|
| 1 | `const nearbyTargets: THREE.Object3D[] = []` dibuat ulang tiap frame pada raycast third-person (~60×/detik) | `src/ui/interactions/raycastTargetSystem.ts` | **Diperbaiki** — scratch `nearbyTargetsScratch` di level modul dipakai ulang (`length = 0` tiap frame) |
| 2 | `this.state.rooms.some(...)` (closure baru) dipanggil tiap frame untuk cek spanduk | `src/ui/interactions/raycastTargetSystem.ts` | **Diperbaiki** — loop biasa tanpa closure |
| 3 | `isInteractionSkipped()` membuat objek probe `{ player, isSitting, worldPos, dist, carryingPlant, ojolReadyForPickup }` untuk **setiap kandidat interaktable, setiap frame** | `src/main.ts` `isInteractableSkipped()` | **Diperbaiki** — probe scratch `_skipProbe` + `_skipWorldPos` |
| 4 | `new THREE.Vector3()` ×2 untuk basis gerak isometrik setiap frame saat berjalan/menggeser joystick | `src/controls/PlayerControls.ts` `update()` | **Diperbaiki** — scratch `_camForward` / `_camRight` |
| 5 | Tipe `any` / `as any` di `src/` | seluruh `src/` | **Bersih** — hasil pencarian `: any`, `<any>`, `as any` = 0 |
| 6 | `KosWorld` belum punya `dispose()` sendiri | `src/world/KosWorld.ts` | **Tercatat** — utilitas `disposeObject3D()` sudah ada dan dipakai saat objek 3D dilepas/diganti; `dispose()` level dunia hanya dibutuhkan kalau scene dibongkar, sedangkan game ini berjalan sampai tab ditutup (teardown seluruh scene justru akan merusak resume PWA di iOS) |

## Kode hasil refaktor (lengkap, siap tempel)

### `src/ui/interactions/raycastTargetSystem.ts` — raycast tanpa alokasi

```ts
export interface RaycastTargetHost {
  readonly state: GameState;
  readonly started: boolean;
  readonly modalOpen: boolean;
  readonly camera: THREE.Camera;
  readonly raycaster: THREE.Raycaster;
  readonly cameraMode: string;
  readonly playerPos: THREE.Vector3;
  readonly interactables: ReadonlyArray<THREE.Object3D>;
  readonly rayNdc: THREE.Vector2;
  readonly rayHits: THREE.Intersection[];
  readonly rayWorldPos: THREE.Vector3;
  readonly highlightPos: THREE.Vector3;
  readonly elPrompt: HTMLElement;
  readonly elPromptLabel: HTMLElement;
  readonly elTouchInteract: HTMLElement;
  currentTarget: InteractableInfo | null;
  setInteractHighlight(pos: THREE.Vector3 | null): void;
  isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean;
}

// Scratch buffer level modul: dipakai ulang tiap frame (satu instance game per halaman).
const nearbyTargetsScratch: THREE.Object3D[] = [];

// ...di dalam updateRaycastTarget(host):
    host.rayHits.length = 0;
    nearbyTargetsScratch.length = 0;
    for (const obj of host.interactables) {
      if (!obj.visible) continue;
      obj.getWorldPosition(host.rayWorldPos);
      if (host.rayWorldPos.distanceToSquared(host.playerPos) <= 72.25) {
        nearbyTargetsScratch.push(obj);
      }
    }
    const hits =
      nearbyTargetsScratch.length > 0
        ? host.raycaster.intersectObjects(nearbyTargetsScratch, true, host.rayHits)
        : host.rayHits;

  // Plain loop (tanpa closure) karena cek ini jalan tiap frame dari render loop.
  let bannerUnlocked = host.state.tenantsServed > 0;
  if (!bannerUnlocked) {
    for (const room of host.state.rooms) {
      if (room.tenant !== null) {
        bannerUnlocked = true;
        break;
      }
    }
  }
```

### `src/main.ts` — probe interaksi tanpa alokasi

```ts
  // Scratch probe for `isInteractionSkipped` (dipanggil puluhan kali per frame saat raycast):
  // objeknya dipakai ulang supaya loop tidak membuat objek baru tiap kandidat.
  private readonly _skipWorldPos: { x: number; y: number; z: number } = { x: 0, y: 0, z: 0 };
  private readonly _skipProbe: InteractionProbe = {
    player: { x: 0, y: 0, z: 0 },
    isSitting: false,
    worldPos: undefined,
    dist: undefined,
    carryingPlant: false,
    ojolReadyForPickup: false,
  };

  private isInteractableSkipped(info: InteractableInfo, worldPos?: THREE.Vector3, dist?: number): boolean {
    const probe = this._skipProbe;
    probe.player.x = this.controls.playerPos.x;
    probe.player.y = this.controls.playerPos.y;
    probe.player.z = this.controls.playerPos.z;
    probe.isSitting = this.controls.isSitting;
    if (worldPos) {
      this._skipWorldPos.x = worldPos.x;
      this._skipWorldPos.y = worldPos.y;
      this._skipWorldPos.z = worldPos.z;
      probe.worldPos = this._skipWorldPos;
    } else {
      probe.worldPos = undefined;
    }
    probe.dist = dist;
    probe.carryingPlant = Boolean(this.carriedPlantKind);
    probe.ojolReadyForPickup = this.world.isOjolReadyForPickup();
    return isInteractionSkipped(info, this.state, probe);
  }
```

Di `updateRaycast()`, seluruh isi badan method sudah dipindah ke modul di atas; `main.ts` hanya
membangun host sekali (`_raycastHost`) lalu memanggil `updateRaycastTarget(host)`:

```ts
  private _raycastHost: RaycastTargetHost | null = null;

  private updateRaycast() {
    let host = this._raycastHost;
    if (!host) {
      const self = this;
      host = {
        get state() { return self.state; },
        get started() { return self.started; },
        get modalOpen() { return self.modalOpen; },
        camera: this.camera,
        raycaster: this.raycaster,
        get cameraMode() { return self.controls.cameraMode; },
        get playerPos() { return self.controls.playerPos; },
        get interactables() { return self.world.interactables; },
        rayNdc: this._rayNdc,
        rayHits: this._rayHits,
        rayWorldPos: this._rayWorldPos,
        highlightPos: this._highlightPos,
        elPrompt: this.elPrompt,
        elPromptLabel: this.elPromptLabel,
        elTouchInteract: this.elTouchInteract,
        get currentTarget() { return self.currentTarget; },
        set currentTarget(v) { self.currentTarget = v; },
        setInteractHighlight: (pos) => this.world.setInteractHighlight(pos),
        isInteractableSkipped: (info, wp, d) => this.isInteractableSkipped(info, wp, d),
      };
      this._raycastHost = host;
    }
    updateRaycastTarget(host);
  }
```

### `src/controls/PlayerControls.ts` — basis gerak isometrik tanpa objek

```ts
        } else if (this.cameraMode === 'isometric') {
          // Move aligned to current rotated isometric camera yaw (works inside Laundry 360° POV too!)
          // Skalar murni: tidak ada Vector3 baru tiap frame saat berjalan/menggeser joystick.
          const fwdX = -Math.sin(this.isoYaw);
          const fwdZ = -Math.cos(this.isoYaw);
          const rightX = -fwdZ;
          const rightZ = fwdX;
          vx = (fwdX * forward + rightX * strafe) * activeSpeed * dt;
          vz = (fwdZ * forward + rightZ * strafe) * activeSpeed * dt;
        } else {
```

## Catatan

- **Nol perubahan perilaku.** Nilai `camForward`/`camRight` dihitung dari rumus yang sama
  (`-sin(isoYaw), 0, -cos(isoYaw)` lalu dinormalisasi), dan `isInteractionSkipped` menerima
  nilai probe yang identik — hanya sumber objeknya yang berubah (scratch vs baru).
  Karena `_skipProbe.player` sekarang menyalin 3 angka, tipe `InteractionProbe.player`
  (`{ x, y, z }`) tetap terpenuhi tanpa perlu `as any`.
- **Dampak GC.** Sebelumnya raycast third-person bisa membuat ±1 array + ±1 objek probe
  per kandidat interaktable per frame (belasan sampai puluhan objek/frame), dan basis gerak
  isometrik membuat 2 `Vector3`/frame. Sekarang jalur itu **nol alokasi** sehingga tidak ada
  GC hitch kecil yang membuat frame 30/36 FPS di HP tersendat.
- **Lifecycle GPU.** `disposeObject3D()` (geometri, material, tekstur, dengan opsi `skip`
  untuk aset bersama) sudah dipakai setiap kali objek 3D diganti/dilepas. Teardown seluruh
  scene sengaja tidak dipasang di `pagehide`, karena di iOS `pagehide` juga terpicu saat app
  di-background dan scene yang dibuang akan merusak resume PWA.
- **Tipe ketat.** Pencarian `: any`, `<any>`, dan `as any` di `src/` tidak menemukan apa pun;
  seluruh modul memakai `interface`/`type` dan discriminated union (`kind`, `status`, `phase`).
