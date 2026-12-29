import type * as THREE from 'three';
import { PlayerAppearance } from '../types';
import { sfx } from '../audio';
import type { AnimatedFbxCharacter } from '../world/QuaterniusCharacterLoader';
import { escapeHtml as escHtml } from '../ui/html';
import { renderUiState } from './uiStates.ts';

let cachedIbuSnapshot: string | null = null;
let cachedBapakSnapshot: string | null = null;
let snapshotPromise: Promise<void> | null = null;

type CreatorRole = 'ibu_daster' | 'bapak';

const ROLE_DISPLAY_NAME: Record<CreatorRole, string> = {
  ibu_daster: 'Wanita',
  bapak: 'Pria',
};

function isLegacyDefaultPlayerName(name: string): boolean {
  return (
    !name ||
    name === 'Juragan' ||
    name === 'Bapak Kos' ||
    name === 'Ibu Kos' ||
    name === 'Pemilik Pria' ||
    name === 'Pemilik Wanita'
  );
}

async function createRoleRig(isIbu: boolean): Promise<AnimatedFbxCharacter> {
  const { quaterniusChars } = await import('../world/QuaterniusCharacterLoader');
  return quaterniusChars.createAsync({
    gender: isIbu ? 'female' : 'male',
    outfitStyle: isIbu ? 'batik' : 'polo',
    accessory: isIbu ? 'none' : 'peci',
    skinColor: 0xe6b58a,
    hairColor: 0x1c1917,
    shirtColor: isIbu ? 0x991b1b : 0xf8fafc,
    pantsColor: isIbu ? 0x1e3a8a : 0x166534,
    isIbuKos: isIbu,
    isBapakKos: !isIbu,
  });
}

function frameCameraToRig(THREE: typeof import('./creatorThree'), camera: THREE.PerspectiveCamera, group: THREE.Object3D, heightPad = 1.22): void {
  group.updateMatrixWorld(true);
  const box = new THREE.Box3().setFromObject(group);
  const size = box.getSize(new THREE.Vector3());
  const center = box.getCenter(new THREE.Vector3());
  const vFovRad = THREE.MathUtils.degToRad(camera.fov);
  const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * camera.aspect);
  const fitHeightDist = (size.y * heightPad) / (2 * Math.tan(vFovRad / 2));
  const fitWidthDist = (size.x * 1.28) / (2 * Math.tan(hFovRad / 2));
  const dist = Math.max(fitHeightDist, fitWidthDist, 3.6);
  camera.position.set(center.x + 0.14, center.y + size.y * 0.03, center.z + dist);
  camera.lookAt(center.x, center.y, center.z);
}

async function ensureRoleSnapshots(): Promise<void> {
  if (cachedIbuSnapshot && cachedBapakSnapshot) return;
  if (snapshotPromise) return snapshotPromise;
  snapshotPromise = (async () => {
    try {
      const THREE = await import('./creatorThree');
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
      renderer.setSize(280, 320, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, 280 / 320, 0.1, 20);

      scene.add(new THREE.HemisphereLight(0xfff7e6, 0x64748b, 1.25));
      const key = new THREE.DirectionalLight(0xfff1d6, 1.8);
      key.position.set(1.6, 2.8, 2.6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xfbbf24, 0.9);
      rim.position.set(-1.6, 2.0, -1.5);
      scene.add(rim);

      const snap = async (isIbu: boolean) => {
        const rig = await createRoleRig(isIbu);
        rig.setWalking(false);
        rig.group.position.set(0, 0, 0);
        rig.group.rotation.y = 0.16;
        rig.update(0.016);
        scene.add(rig.group);
        frameCameraToRig(THREE, camera, rig.group, 1.06);
        renderer.render(scene, camera);
        const url = canvas.toDataURL('image/png');
        scene.remove(rig.group);
        return url;
      };

      cachedIbuSnapshot = await snap(true);
      cachedBapakSnapshot = await snap(false);
      renderer.dispose();
      renderer.forceContextLoss();
    } catch {
      // Fallback to static images if WebGL snapshot fails
    }
  })();
  return snapshotPromise;
}

export const IBU_KOS_APPEARANCE: PlayerAppearance = {
  name: 'Wanita',
  gender: 'female',
  useIbuKosModel: true,
  bodyBuild: 76,
  heightRatio: 44,
  accessory: 'none',
  skinColor: 0xf1c29b,
  hairStyle: 'long',
  hairColor: 0x1c1917,
  outfitStyle: 'batik',
  shirtColor: 0x991b1b, // Daster batik merah marun-biru
  pantsColor: 0x1e3a8a,
};

export const IBU_KOS_CASUAL_APPEARANCE: PlayerAppearance = {
  name: 'Wanita',
  gender: 'female',
  useIbuKosModel: false,
  bodyBuild: 52,
  heightRatio: 48,
  accessory: 'none',
  skinColor: 0xf1c29b,
  hairStyle: 'long',
  hairColor: 0x1c1917,
  outfitStyle: 'polo',
  shirtColor: 0xbe185d,
  pantsColor: 0x1e293b,
};

export const BAPAK_KOS_APPEARANCE: PlayerAppearance = {
  name: 'Pria',
  gender: 'male',
  useIbuKosModel: false,
  bodyBuild: 70,
  heightRatio: 52,
  accessory: 'peci',
  skinColor: 0xe6b58a,
  hairStyle: 'short',
  hairColor: 0x27272a,
  outfitStyle: 'polo',
  shirtColor: 0xf8fafc, // Kaos putih santai
  pantsColor: 0x166534, // Sarung kotak-kotak hijau-merah
};

export const DEFAULT_APPEARANCE: PlayerAppearance = { ...BAPAK_KOS_APPEARANCE };

export class CharacterCreatorUI {
  private overlay: HTMLElement;
  private controlsHost: HTMLElement;
  private titleEl: HTMLElement;
  private confirmBtn: HTMLButtonElement;
  private backBtn: HTMLButtonElement | null;

  private selectedRole: CreatorRole = 'ibu_daster';
  private customName = ROLE_DISPLAY_NAME.ibu_daster;
  private customKosName = 'Kos Berkah';
  private onComplete: ((a: PlayerAppearance, kosName: string) => void) | null = null;
  private onCancel: (() => void) | null = null;
  private isOpen = false;
  private liveRenderer: THREE.WebGLRenderer | null = null;
  private liveScene: THREE.Scene | null = null;
  private liveCamera: THREE.PerspectiveCamera | null = null;
  private liveCanvas: HTMLCanvasElement | null = null;
  private liveIbuRig: AnimatedFbxCharacter | null = null;
  private liveBapakRig: AnimatedFbxCharacter | null = null;
  private liveActiveRig: AnimatedFbxCharacter | null = null;
  private liveRafId = 0;
  private liveLastTime = 0;
  private liveToken = 0;

  constructor() {
    this.overlay = document.getElementById('creator-overlay')!;
    this.controlsHost = document.getElementById('creator-controls')!;
    this.titleEl = document.getElementById('creator-title')!;
    this.confirmBtn = document.getElementById('btn-creator-confirm') as HTMLButtonElement;
    this.backBtn = document.getElementById('btn-creator-back') as HTMLButtonElement | null;

    this.backBtn?.addEventListener('click', () => {
      sfx.playClick();
      this.close();
      this.onCancel?.();
    });

    this.confirmBtn.addEventListener('click', () => {
      sfx.playCash();
      const base = this.selectedRole === 'ibu_daster' ? IBU_KOS_APPEARANCE : BAPAK_KOS_APPEARANCE;
      const fallbackName = ROLE_DISPLAY_NAME[this.selectedRole];
      const result: PlayerAppearance = {
        ...base,
        name: this.customName.trim() || fallbackName,
      };
      const kosName = this.customKosName.trim().slice(0, 18) || 'Kos Berkah';
      this.close();
      this.onComplete?.(result, kosName);
    });
  }

  public open(
    initial: PlayerAppearance,
    isEdit: boolean,
    onComplete: (a: PlayerAppearance, kosName: string) => void,
    initialKosName = 'Kos Berkah',
    onCancel?: () => void
  ) {
    this.selectedRole = initial.gender === 'female' ? 'ibu_daster' : 'bapak';
    this.customName = !isLegacyDefaultPlayerName(initial.name)
      ? initial.name
      : ROLE_DISPLAY_NAME[this.selectedRole];
    this.customKosName = initialKosName || 'Kos Berkah';
    this.onComplete = onComplete;
    this.onCancel = onCancel ?? null;
    this.titleEl.textContent = isEdit ? 'Ganti Karakter' : 'Pilih Karakter';
    this.confirmBtn.textContent = isEdit
      ? 'Simpan Karakter'
      : `Mulai sebagai ${ROLE_DISPLAY_NAME[this.selectedRole]}`;
    this.overlay.classList.remove('hidden');
    this.isOpen = true;
    this.renderPicker(isEdit);
    if (!cachedIbuSnapshot || !cachedBapakSnapshot) {
      ensureRoleSnapshots().then(() => {
        if (!this.isOpen) return;
        const wrapIbu = document.getElementById('picker-wrap-ibu');
        const wrapBapak = document.getElementById('picker-wrap-bapak');
        if (wrapIbu && cachedIbuSnapshot && this.selectedRole !== 'ibu_daster') {
          wrapIbu.innerHTML = `<img id="picker-img-ibu" src="${cachedIbuSnapshot}" alt="${ROLE_DISPLAY_NAME.ibu_daster}" />`;
        }
        if (wrapBapak && cachedBapakSnapshot && this.selectedRole !== 'bapak') {
          wrapBapak.innerHTML = `<img id="picker-img-bapak" src="${cachedBapakSnapshot}" alt="${ROLE_DISPLAY_NAME.bapak}" />`;
        }
      });
    }
    this.startLiveSelectedPreview();
  }

  public close() {
    this.isOpen = false;
    this.stopLiveSelectedPreview();
    this.overlay.classList.add('hidden');
  }

  private stopLiveSelectedPreview() {
    this.liveToken++;
    if (this.liveRafId) {
      cancelAnimationFrame(this.liveRafId);
      this.liveRafId = 0;
    }
    if (this.liveScene && this.liveActiveRig) {
      this.liveScene.remove(this.liveActiveRig.group);
    }
    this.liveActiveRig = null;
    this.liveIbuRig = null;
    this.liveBapakRig = null;
    if (this.liveCanvas && this.liveCanvas.parentElement) {
      this.liveCanvas.parentElement.removeChild(this.liveCanvas);
    }
    if (this.liveRenderer) {
      this.liveRenderer.dispose();
      this.liveRenderer.forceContextLoss();
      this.liveRenderer = null;
    }
    this.liveScene = null;
    this.liveCamera = null;
    this.liveCanvas = null;
  }

  private async startLiveSelectedPreview() {
    const token = ++this.liveToken;
    try {
      const THREE = await import('./creatorThree');
      if (!this.isOpen || token !== this.liveToken) return;
      if (!this.liveRenderer) {
        const canvas = document.createElement('canvas');
        canvas.style.width = '100%';
        canvas.style.height = '100%';
        canvas.style.objectFit = 'contain';
        canvas.style.display = 'block';
        const isMobile =
          window.matchMedia?.('(pointer: coarse)').matches ||
          /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
        const isAndroid = /Android/i.test(navigator.userAgent);
        const renderer = new THREE.WebGLRenderer({
          canvas,
          alpha: true,
          antialias: !isAndroid,
          powerPreference: isMobile ? 'low-power' : 'high-performance',
        });
        renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, isAndroid ? 1.0 : 1.5));
        renderer.setSize(240, 280, false);
        renderer.outputColorSpace = THREE.SRGBColorSpace;
        renderer.toneMapping = THREE.ACESFilmicToneMapping;
        renderer.toneMappingExposure = 1.15;

        const scene = new THREE.Scene();
        const camera = new THREE.PerspectiveCamera(28, 240 / 280, 0.1, 20);
        scene.add(new THREE.HemisphereLight(0xfff7e6, 0x64748b, 1.25));
        const key = new THREE.DirectionalLight(0xfff1d6, 1.8);
        key.position.set(1.6, 2.8, 2.6);
        scene.add(key);
        const rim = new THREE.DirectionalLight(0xfbbf24, 0.9);
        rim.position.set(-1.6, 2.0, -1.5);
        scene.add(rim);

        this.liveCanvas = canvas;
        this.liveRenderer = renderer;
        this.liveScene = scene;
        this.liveCamera = camera;
      }

      const isIbu = this.selectedRole === 'ibu_daster';
      let rig = isIbu ? this.liveIbuRig : this.liveBapakRig;
      if (!rig) {
        rig = await createRoleRig(isIbu);
        if (!this.isOpen || token !== this.liveToken) return;
        if (isIbu) this.liveIbuRig = rig;
        else this.liveBapakRig = rig;
      }

      if (!this.liveScene || !this.liveCamera || !this.liveCanvas || !this.liveRenderer) return;
      if (this.liveActiveRig && this.liveActiveRig !== rig) {
        this.liveScene.remove(this.liveActiveRig.group);
      }
      this.liveActiveRig = rig;
      rig.setWalking(false);
      rig.group.position.set(0, 0, 0);
      rig.group.rotation.y = 0.16;
      if (!rig.group.parent) this.liveScene.add(rig.group);
      rig.update(0.016);
      frameCameraToRig(THREE, this.liveCamera, rig.group, 1.06);
      // Play cheerful waving animation whenever selected!
      rig.playGesture?.('wave', 2.4);

      const targetWrap = document.getElementById(isIbu ? 'picker-wrap-ibu' : 'picker-wrap-bapak');
      if (targetWrap && this.liveCanvas.parentElement !== targetWrap) {
        targetWrap.innerHTML = '';
        targetWrap.appendChild(this.liveCanvas);
      }

      if (!this.liveRafId) {
        this.liveLastTime = performance.now();
        const tick = (now: number) => {
          if (!this.isOpen || !this.liveRenderer || !this.liveScene || !this.liveCamera) {
            this.liveRafId = 0;
            return;
          }
          this.liveRafId = requestAnimationFrame(tick);
          const elapsedMs = now - this.liveLastTime;
          if (elapsedMs < 30) return; // Cap ~33fps so phones stay cool
          const dt = Math.min(elapsedMs / 1000, 0.08);
          this.liveLastTime = now;
          this.liveActiveRig?.update(dt);
          this.liveRenderer.render(this.liveScene, this.liveCamera);
        };
        this.liveRafId = requestAnimationFrame(tick);
      }
    } catch {
      // Fall back gracefully to static snapshot if WebGL fails
    }
  }

  private renderPicker(isEdit: boolean) {
    const loadingPlaceholder = renderUiState('loading', 'Memuat karakter...', {
      hint: 'Menyiapkan pratinjau 3D',
      extraClass: 'picker-loading',
    });
    const isWanita = this.selectedRole === 'ibu_daster';
    const isPria = this.selectedRole === 'bapak';
    this.controlsHost.innerHTML = `
      <p class="picker-sub">Pilih tampilan karakter untuk memulai perjalanan di <b>KosKita</b>.</p>
      <div class="picker-grid">
        <button type="button" class="picker-card ${isWanita ? 'active' : ''}" data-role="ibu_daster">
          ${isWanita ? '<span class="picker-card-badge">Dipilih ✓</span>' : ''}
          <div class="picker-img-wrap" id="picker-wrap-ibu">
            ${cachedIbuSnapshot ? `<img id="picker-img-ibu" src="${cachedIbuSnapshot}" alt="${ROLE_DISPLAY_NAME.ibu_daster}" />` : loadingPlaceholder}
          </div>
          <div class="picker-card-title">${ROLE_DISPLAY_NAME.ibu_daster}</div>
          <div class="picker-card-desc">Ramah, telaten, &amp; sigap merawat tiap sudut kos.</div>
        </button>
        <button type="button" class="picker-card ${isPria ? 'active' : ''}" data-role="bapak">
          ${isPria ? '<span class="picker-card-badge">Dipilih ✓</span>' : ''}
          <div class="picker-img-wrap" id="picker-wrap-bapak">
            ${cachedBapakSnapshot ? `<img id="picker-img-bapak" src="${cachedBapakSnapshot}" alt="${ROLE_DISPLAY_NAME.bapak}" />` : loadingPlaceholder}
          </div>
          <div class="picker-card-title">${ROLE_DISPLAY_NAME.bapak}</div>
          <div class="picker-card-desc">Santai, cekatan, &amp; jago mengatur urusan kos.</div>
        </button>
      </div>
      <div class="picker-name-row">
        <label for="picker-name-input">Nama Karakter</label>
        <input id="picker-name-input" type="text" maxlength="18" value="${escHtml(this.customName)}" placeholder="Contoh: Sari / Budi" />
      </div>
      ${
        isEdit
          ? `<div class="picker-name-row" style="margin-top:8px;">
        <label for="picker-kos-input">Nama Kosanmu</label>
        <input id="picker-kos-input" type="text" maxlength="18" value="${escHtml(this.customKosName)}" placeholder="Contoh: Kos Melati / Kos Berkah" />
      </div>`
          : ''
      }
    `;

    const nameInput = document.getElementById('picker-name-input') as HTMLInputElement | null;
    nameInput?.addEventListener('input', () => {
      this.customName = nameInput.value;
    });
    const kosInput = document.getElementById('picker-kos-input') as HTMLInputElement | null;
    kosInput?.addEventListener('input', () => {
      this.customKosName = kosInput.value;
    });

    this.controlsHost.querySelectorAll('.picker-card').forEach((card) => {
      card.addEventListener('click', () => {
        sfx.playClick();
        const role = (card as HTMLElement).dataset.role as CreatorRole;
        const prevDefault = ROLE_DISPLAY_NAME[this.selectedRole];
        this.selectedRole = role;
        if (isLegacyDefaultPlayerName(this.customName.trim()) || this.customName === prevDefault) {
          this.customName = ROLE_DISPLAY_NAME[role];
        }
        this.confirmBtn.textContent = isEdit
          ? 'Simpan Karakter'
          : `Mulai sebagai ${ROLE_DISPLAY_NAME[role]}`;
        this.renderPicker(isEdit);
        this.startLiveSelectedPreview();
      });
    });
  }
}
