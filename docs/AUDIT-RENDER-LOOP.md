# Audit Render Loop & Alokasi (Three.js)

Audit fokus: alokasi objek di dalam loop render, tipe longgar, lifecycle GPU/DOM, dan
pemisahan tanggung jawab. Semua perubahan **tidak mengubah perilaku maupun visual 3D**:
koordinat, jarak, bias skor interaksi, dan urutan pemeriksaan tetap sama persis.

## Temuan & status

| # | Temuan | Lokasi | Status |
|---|--------|--------|--------|
| 1 | `const nearbyTargets: THREE.Object3D[] = []` dibuat ulang tiap frame pada raycast third-person (~60×/detik) | `src/main.ts` `updateRaycast()` | **Diperbaiki** — scratch `_rayTargets` dipakai ulang |
| 2 | `this.state.rooms.some(...)` (closure baru) dipanggil tiap frame untuk cek spanduk | `src/main.ts` `updateRaycast()` | **Diperbaiki** — `isBannerUnlocked()` dengan loop biasa |
| 3 | `isInteractionSkipped()` membuat objek probe `{ player, isSitting, worldPos, dist, carryingPlant, ojolReadyForPickup }` untuk **setiap kandidat interaktable, setiap frame** | `src/main.ts` `isInteractableSkipped()` | **Diperbaiki** — probe scratch `_skipProbe` + `_skipWorldPos` |
| 4 | `new THREE.Vector3()` ×2 untuk basis gerak isometrik setiap frame saat berjalan/menggeser joystick | `src/controls/PlayerControls.ts` `update()` | **Diperbaiki** — scratch `_camForward` / `_camRight` |
| 5 | Tipe `any` / `as any` di `src/` | seluruh `src/` | **Bersih** — hasil pencarian `: any`, `<any>`, `as any` = 0 |
| 6 | `KosWorld` belum punya `dispose()` sendiri | `src/world/KosWorld.ts` | **Tercatat** — utilitas `disposeObject3D()` sudah ada dan dipakai saat objek 3D dilepas/diganti; `dispose()` level dunia hanya dibutuhkan kalau scene dibongkar, sedangkan game ini berjalan sampai tab ditutup (teardown seluruh scene justru akan merusak resume PWA di iOS) |

## Kode hasil refaktor (lengkap, siap tempel)

### `src/main.ts` — scratch buffer raycast + probe interaksi

```ts
  private readonly _rayNdc = new THREE.Vector2(0, 0);
  private readonly _rayWorldPos = new THREE.Vector3();
  private readonly _highlightPos = new THREE.Vector3();
  private readonly _rayHits: THREE.Intersection[] = [];
  // Scratch buffer for the third-person "nearby interactables" filter: reused every
  // frame so the raycast pass never allocates a new array (~60x/sec on desktop).
  private readonly _rayTargets: THREE.Object3D[] = [];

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

  /** Spanduk "TERIMA KOS" terbuka setelah pernah menerima penghuni / ada kamar terisi. */
  private isBannerUnlocked(): boolean {
    if (this.state.tenantsServed > 0) return true;
    // Plain loop (tanpa closure) karena cek ini dipanggil tiap frame dari updateRaycast.
    for (const room of this.state.rooms) {
      if (room.tenant !== null) return true;
    }
    return false;
  }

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

Di dalam `updateRaycast()`:

```ts
    if (!isIso) {
      this._rayNdc.set(0, 0);
      this.raycaster.setFromCamera(this._rayNdc, this.camera);
      this.raycaster.far = 7.2;
      this._rayHits.length = 0;
      // Pre-filter to visible interactables within 8.5m so SkinnedMesh raycasting doesn't skin 20+ distant NPCs 10x/sec!
      const nearbyTargets = this._rayTargets;
      nearbyTargets.length = 0;
      for (const obj of this.world.interactables) {
        if (!obj.visible) continue;
        obj.getWorldPosition(this._rayWorldPos);
        if (this._rayWorldPos.distanceToSquared(this.controls.playerPos) <= 72.25) {
          nearbyTargets.push(obj);
        }
      }
      const hits =
        nearbyTargets.length > 0
          ? this.raycaster.intersectObjects(nearbyTargets, true, this._rayHits)
          : this._rayHits;
      // ...loop hit tetap sama
    }

    // ...
    const bannerUnlocked = this.isBannerUnlocked();
```

### `src/controls/PlayerControls.ts` — basis gerak isometrik tanpa alokasi

```ts
  private smoothCamPos = new THREE.Vector3(7.5, 9.5, 12.2);
  private smoothLookTarget = new THREE.Vector3(0, 1.0, 2.0);
  // Scratch vectors for the isometric movement basis (zero allocation per frame).
  private readonly _camForward = new THREE.Vector3();
  private readonly _camRight = new THREE.Vector3();
```

```ts
        } else if (this.cameraMode === 'isometric') {
          // Move aligned to current rotated isometric camera yaw (works inside Laundry 360° POV too!)
          // Scratch vector dipakai ulang: update() jalan tiap frame, jadi jangan alokasi tiap tick.
          const camForward = this._camForward.set(-Math.sin(this.isoYaw), 0, -Math.cos(this.isoYaw)).normalize();
          const camRight = this._camRight.set(-camForward.z, 0, camForward.x);
          vx = (camForward.x * forward + camRight.x * strafe) * activeSpeed * dt;
          vz = (camForward.z * forward + camRight.z * strafe) * activeSpeed * dt;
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
