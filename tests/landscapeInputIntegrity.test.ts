import test, { type TestContext } from 'node:test';
import assert from 'node:assert/strict';
import { createInitialState } from '../src/game/save/saveState.ts';
import { isPlayerActivityActive } from '../src/ui/playerActivity.ts';
import { closeLeftLotFishingOverlay, openLeftLotFishingModal } from '../src/ui/modals/leftLotFishingModal.ts';
import * as THREE from 'three';
import { bindTouchInput } from '../src/controls/touchInput.ts';
import type { InputHost } from '../src/controls/inputHost.ts';
import { bindTouchButtons, bindWorldClick, bindKeyboardShortcuts, type WorldInputBindingsHost } from '../src/ui/worldInputBindings.ts';

const delay = (ms: number) => new Promise<void>(resolve => setTimeout(resolve, ms));

class ElementStub extends EventTarget {
  style: Record<string, string> = {};
  private classes = new Set<string>();
  classList = {
    add: (name: string) => this.classes.add(name),
    remove: (name: string) => this.classes.delete(name),
    contains: (name: string) => this.classes.has(name),
    toggle: (name: string, force: boolean) => force ? this.classes.add(name) : this.classes.delete(name),
  };
}

function replaceGlobal(t: TestContext, name: string, value: unknown): void {
  const old = Object.getOwnPropertyDescriptor(globalThis, name);
  Object.defineProperty(globalThis, name, { configurable: true, value });
  t.after(() => {
    if (old) Object.defineProperty(globalThis, name, old);
    else Reflect.deleteProperty(globalThis, name);
  });
}

type Finger = { identifier: number; clientX: number; clientY: number };
const finger = (identifier: number, clientX: number, clientY = 200): Finger => ({ identifier, clientX, clientY });
function touch(el: EventTarget, type: string, changed: Finger[], targets: Finger[], all = targets): void {
  const e = new Event(type, { cancelable: true });
  Object.defineProperties(e, {
    changedTouches: { value: changed },
    targetTouches: { value: targets },
    touches: { value: all },
  });
  el.dispatchEvent(e);
}

function touchFixture(t: TestContext, fixed = false) {
  const el = new ElementStub();
  const base = new ElementStub();
  const abort = new AbortController();
  replaceGlobal(t, 'document', { body: new ElementStub(), getElementById: (id: string) => id === 'joystick-base' ? base : null });
  replaceGlobal(t, 'window', { innerWidth: 844, innerHeight: 390 });
  replaceGlobal(t, 'localStorage', { getItem: (key: string) => fixed && key === 'juragan_kos_joystick_mode_v1' ? 'fixed' : null });
  let joy = [0, 0];
  const host: InputHost = {
    enabled: true, cameraMode: 'isometric', photoMode: false, wasDragging: false,
    isoZoom: 1, isoYaw: 0, isoPitch: 0.5, yaw: 0, pitch: 0,
    setJoystick(x, y) { joy = [x, y]; },
    cancelAutoCamera() {}, clearWalkTarget() {}, clearZoomTarget() {},
    photoOrbit() {}, photoZoom() {}, photoPanPixels() {},
  };
  const handle = bindTouchInput(host, el as unknown as HTMLElement, abort.signal);
  t.after(() => abort.abort());
  return { el, base, host, handle, abort, joy: () => joy };
}

test('landscape: jari di HUD bukan pasangan pinch canvas', (t) => {
  const { el, host, joy } = touchFixture(t);
  const hud = finger(1, 100);
  const a = finger(2, 180);
  const b = finger(2, 220);
  touch(el, 'touchstart', [a], [a], [hud, a]);
  touch(el, 'touchmove', [b], [b], [hud, b]);
  assert.ok(joy()[0] > 0);
  assert.equal(host.isoZoom, 1);
});

test('landscape: dua jempol tidak menghapus drag sampai semua jari canvas lepas', async (t) => {
  const { el, host, joy } = touchFixture(t);
  const a = finger(1, 100), b = finger(1, 140), c = finger(2, 700), d = finger(2, 720);
  touch(el, 'touchstart', [a], [a]);
  touch(el, 'touchmove', [b], [b]);
  touch(el, 'touchstart', [c], [b, c]);
  const retained = host.wasDragging;
  touch(el, 'touchmove', [d], [b, d]);
  touch(el, 'touchend', [b], [d]);
  assert.deepEqual(joy(), [0, 0]);
  await delay(110);
  assert.ok(retained, 'jempol kedua tidak menghapus proteksi drag');
  assert.ok(host.wasDragging, 'timer jempol pertama tidak mematikan drag kedua');
  touch(el, 'touchend', [d], []);
  await delay(110);
  assert.equal(host.wasDragging, false);
});

test('landscape: timer gesture sebelumnya tidak menghapus drag baru', async (t) => {
  const { el, host } = touchFixture(t);
  const a = finger(1, 100), b = finger(1, 150), c = finger(2, 700), d = finger(2, 730);
  touch(el, 'touchstart', [a], [a]);
  touch(el, 'touchmove', [b], [b]);
  touch(el, 'touchend', [b], []);
  touch(el, 'touchstart', [c], [c]);
  touch(el, 'touchmove', [d], [d]);
  await delay(110);
  assert.ok(host.wasDragging);
});

test('landscape: pinch selesai mengembalikan proteksi klik', async (t) => {
  const { el, host } = touchFixture(t);
  const a = finger(1, 550), b = finger(2, 700), c = finger(2, 760);
  touch(el, 'touchstart', [a, b], [a, b]);
  touch(el, 'touchmove', [c], [a, c]);
  assert.ok(host.isoZoom < 1);
  touch(el, 'touchend', [a, c], []);
  await delay(110);
  assert.equal(host.wasDragging, false);
});

test('landscape: joystick tetap tidak berjalan dari jitter tap 1px', (t) => {
  const { el, host, joy } = touchFixture(t, true);
  const a = finger(1, 250, 150), b = finger(1, 251, 150), c = finger(1, 270, 150);
  touch(el, 'touchstart', [a], [a]);
  touch(el, 'touchmove', [b], [b]);
  assert.deepEqual(joy(), [0, 0]);
  assert.equal(host.wasDragging, false);
  touch(el, 'touchmove', [c], [c]);
  assert.ok(joy()[0] > 0);
});

test('landscape: dispose menghentikan joystick dan menyembunyikan ring', (t) => {
  const { el, base, abort, joy } = touchFixture(t);
  const a = finger(1, 100), b = finger(1, 140);
  touch(el, 'touchstart', [a], [a]);
  touch(el, 'touchmove', [b], [b]);
  assert.ok(base.classList.contains('active'));
  abort.abort();
  assert.deepEqual(joy(), [0, 0]);
  assert.equal(base.classList.contains('active'), false);
});

test('landscape: touchcancel menghentikan jalan walau jari HUD masih menempel', async (t) => {
  const { el, base, host, joy } = touchFixture(t);
  const a = finger(1, 100), b = finger(1, 140), hud = finger(2, 50);
  touch(el, 'touchstart', [a], [a], [a, hud]);
  touch(el, 'touchmove', [b], [b], [b, hud]);
  touch(el, 'touchcancel', [b], [], [hud]);
  assert.deepEqual(joy(), [0, 0]);
  assert.equal(base.classList.contains('active'), false);
  await delay(110);
  assert.equal(host.wasDragging, false);
});

test('landscape: tiga jari tidak membuat zoom meloncat saat kembali ke dua jari', (t) => {
  const { el, host } = touchFixture(t);
  const a = finger(1, 550), b = finger(2, 700), c = finger(3, 800);
  touch(el, 'touchstart', [a, b], [a, b]);
  touch(el, 'touchstart', [c], [a, b, c]);
  touch(el, 'touchend', [b], [a, c]);
  touch(el, 'touchmove', [c], [a, c]);
  assert.equal(host.isoZoom, 1);
});

function worldFixture(t: TestContext) {
  const canvas = new ElementStub(), interact = new ElementStub(), place = new ElementStub(), cancel = new ElementStub(), pause = new ElementStub();
  const win = new EventTarget();
  const abort = new AbortController();
  const events: string[] = [];
  pause.classList.add('hidden');
  replaceGlobal(t, 'window', win);
  const host: { -readonly [K in keyof WorldInputBindingsHost]: WorldInputBindingsHost[K] } = {
    started: true, modalOpen: false, dialogueVisible: false, pakRtIntroLocked: false,
    hudTourActive: false, photoModeActive: false, phoneVisible: false, wasDragging: false, playerActivityActive: false,
    currentTarget: { id: 'door', kind: 'door' as const, label: 'Pintu' },
    elTouchInteract: interact as unknown as HTMLElement,
    btnPlaceCarriedPlant: place as unknown as HTMLElement,
    btnCancelCarriedPlant: cancel as unknown as HTMLElement,
    elPauseOverlay: pause as unknown as HTMLElement, canvasEl: canvas as unknown as HTMLCanvasElement,
    camera: new THREE.PerspectiveCamera(), raycaster: new THREE.Raycaster(),
    rayNdc: new THREE.Vector2(), rayWorldPos: new THREE.Vector3(), interactables: [],
    isCameraModeIsometric: false, playerPos: new THREE.Vector3(), uiAbortSignal: abort.signal,
    toggleCameraMode: () => 'isometric' as const, isInteractableSkipped: () => false,
    performInteraction: () => events.push('interact'), placeCarriedPlant: () => events.push('place'),
    cancelCarryingPlant: () => events.push('cancel'), exitPhotoMode() {}, closePauseMenu() {}, closeModal() {},
    openPauseMenu() {}, openShopModal: () => events.push('shop'), closePhone: () => events.push('closePhone'),
    openPhone: () => events.push('phone'), openRoomsModal: () => events.push('rooms'), toast() {},
  };
  bindWorldClick(host);
  bindTouchButtons(host);
  bindKeyboardShortcuts(host);
  t.after(() => abort.abort());
  const clickAll = () => [canvas, interact, place, cancel].forEach(el => el.dispatchEvent(new Event('click')));
  const key = (code: string, typing = false, repeat = false) => {
    const e = new Event('keydown', { cancelable: true });
    Object.defineProperties(e, { code: { value: code }, repeat: { value: repeat }, ...(typing ? { target: { value: { tagName: 'INPUT' } } } : {}) });
    win.dispatchEvent(e);
  };
  return { host, events, pause, abort, clickAll, key };
}

test('landscape: modal/dialog/HP/tur/pause/foto memblokir interaksi dunia & tombol HUD', (t) => {
  const { host, events, pause, clickAll, key } = worldFixture(t);
  for (const field of ['modalOpen', 'dialogueVisible', 'pakRtIntroLocked', 'hudTourActive', 'photoModeActive', 'phoneVisible', 'playerActivityActive'] as const) {
    host[field] = true;
    clickAll(); key('KeyE'); key('KeyF');
    assert.deepEqual(events, [], field);
    host[field] = false;
  }
  pause.classList.remove('hidden');
  clickAll(); key('KeyE');
  assert.deepEqual(events, []);
  pause.classList.add('hidden');
  clickAll(); key('KeyE');
  assert.deepEqual(events, ['interact', 'interact', 'place', 'cancel', 'interact']);
});

test('landscape: binding interaksi dilepas saat abort', (t) => {
  const { events, abort, clickAll, key } = worldFixture(t);
  abort.abort(); clickAll(); key('KeyE');
  assert.deepEqual(events, []);
});

test('landscape: input teks dan key repeat tidak memicu shortcut game', (t) => {
  const { events, key } = worldFixture(t);
  for (const code of ['KeyE', 'KeyF', 'KeyP', 'KeyB', 'Tab']) key(code, true);
  key('KeyP', false, true);
  assert.deepEqual(events, []);
  key('KeyP'); key('Tab');
  assert.deepEqual(events, ['phone', 'rooms']);
});

test('mancing mengunci gerak sejak panel dibuka sampai ✕, X atau Esc ditekan', t => {
  const { key, host, pause } = worldFixture(t);
  const close = new EventTarget();
  replaceGlobal(t, 'document', {
    body: { appendChild() {} },
    createElement: () => ({
      style: {}, appendChild() {}, remove() {}, querySelectorAll: () => [],
      querySelector: (selector: string) => selector === '#fi-close' ? close : null,
    }),
  });
  t.after(closeLeftLotFishingOverlay);
  const world = { isPlayerMovementLocked: () => false };
  const lot = { gardenActionActive: false };
  const active = () => isPlayerActivityActive(world, lot);
  for (const button of ['touch', 'KeyX', 'Escape']) {
    openLeftLotFishingModal({
      state: createInitialState('normal'), getWeather: () => 'sunny',
      setFishingAnimState() {}, openBagModal() {}, openShopModal() {}, toast() {}, syncAndSave() {},
    });
    assert.equal(active(), true);
    host.modalOpen = true;
    key('KeyX');
    assert.equal(active(), true);
    host.modalOpen = false;
    if (button === 'touch') close.dispatchEvent(new Event('click'));
    else key(button);
    assert.equal(active(), false);
    assert.ok(pause.classList.contains('hidden'));
  }
});

test('Rumah Juragan: sentuhan pada kucing di depan pintu tidak membuat pemain keluar', t => {
  const { host, events } = worldFixture(t);
  replaceGlobal(t, 'document', { body: new ElementStub() });
  host.isCameraModeIsometric = true;
  host.canvasEl.getBoundingClientRect = () => ({ top: 0, left: 0, width: 800, height: 360 } as DOMRect);
  const door = new THREE.Mesh(new THREE.BoxGeometry());
  door.position.z = -1;
  door.updateMatrixWorld();
  door.userData.interactable = { id: 'exit', kind: 'owner_room_exit', label: 'Keluar' };
  host.interactables.push(door);
  host.performInteraction = info => events.push(info.kind);
  const tap = () => host.canvasEl.dispatchEvent(Object.assign(new Event('click'), { clientX: 400, clientY: 180 }));
  host.pickTouchInteractableAt = () => ({ id: 'oyen', kind: 'pet_cat', label: 'Elus' });
  tap();
  host.pickTouchInteractableAt = () => null;
  tap();
  assert.deepEqual(events, ['pet_cat', 'owner_room_exit']);
});
