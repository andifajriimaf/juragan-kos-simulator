import * as THREE from 'three';
import { PlayerAppearance } from '../types';
import { sfx } from '../audio';
import { quaterniusChars } from '../world/QuaterniusCharacterLoader';
import { escapeHtml as escHtml } from '../ui/html';

let cachedIbuSnapshot: string | null = null;
let cachedBapakSnapshot: string | null = null;
let snapshotPromise: Promise<void> | null = null;

async function ensureRoleSnapshots(): Promise<void> {
  if (cachedIbuSnapshot && cachedBapakSnapshot) return;
  if (snapshotPromise) return snapshotPromise;
  snapshotPromise = (async () => {
    try {
      const canvas = document.createElement('canvas');
      const renderer = new THREE.WebGLRenderer({ canvas, alpha: true, antialias: true });
      renderer.setPixelRatio(2);
      renderer.setSize(280, 320, false);
      renderer.outputColorSpace = THREE.SRGBColorSpace;
      renderer.toneMapping = THREE.ACESFilmicToneMapping;
      renderer.toneMappingExposure = 1.15;

      const scene = new THREE.Scene();
      const camera = new THREE.PerspectiveCamera(28, 280 / 320, 0.1, 20);
      camera.position.set(0.12, 1.02, 3.15);
      camera.lookAt(0, 0.88, 0);

      scene.add(new THREE.HemisphereLight(0xfff7e6, 0x64748b, 1.25));
      const key = new THREE.DirectionalLight(0xfff1d6, 1.8);
      key.position.set(1.6, 2.8, 2.6);
      scene.add(key);
      const rim = new THREE.DirectionalLight(0xfbbf24, 0.9);
      rim.position.set(-1.6, 2.0, -1.5);
      scene.add(rim);

      const snap = async (isIbu: boolean) => {
        const rig = await quaterniusChars.createAsync({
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
        rig.setWalking(false);
        rig.group.position.set(0, 0, 0);
        rig.group.rotation.y = 0.16;
        rig.update(0.016);
        scene.add(rig.group);
        rig.group.updateMatrixWorld(true);
        // Auto-frame camera to the model's exact bounding box so head (konde/peci) & feet never get clipped
        const box = new THREE.Box3().setFromObject(rig.group);
        const size = box.getSize(new THREE.Vector3());
        const center = box.getCenter(new THREE.Vector3());
        const vFovRad = THREE.MathUtils.degToRad(camera.fov);
        const hFovRad = 2 * Math.atan(Math.tan(vFovRad / 2) * camera.aspect);
        const fitHeightDist = (size.y * 1.16) / (2 * Math.tan(vFovRad / 2));
        const fitWidthDist = (size.x * 1.24) / (2 * Math.tan(hFovRad / 2));
        const dist = Math.max(fitHeightDist, fitWidthDist, 3.6);
        camera.position.set(center.x + 0.14, center.y + size.y * 0.03, center.z + dist);
        camera.lookAt(center.x, center.y, center.z);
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
  name: 'Ibu Kos',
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
  name: 'Ibu Kos',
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
  name: 'Bapak Kos',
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

  private selectedRole: 'ibu_daster' | 'bapak' = 'ibu_daster';
  private customName = 'Ibu Kos';
  private customKosName = 'Kos Berkah';
  private onComplete: ((a: PlayerAppearance, kosName: string) => void) | null = null;
  private onCancel: (() => void) | null = null;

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
      const fallbackName = this.selectedRole === 'bapak' ? 'Bapak Kos' : 'Ibu Kos';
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
    this.customName =
      initial.name && initial.name !== 'Juragan'
        ? initial.name
        : this.selectedRole === 'bapak'
          ? 'Bapak Kos'
          : 'Ibu Kos';
    this.customKosName = initialKosName || 'Kos Berkah';
    this.onComplete = onComplete;
    this.onCancel = onCancel ?? null;
    this.titleEl.textContent = isEdit ? 'Ganti Juragan Kos' : 'Pilih Juragan Kos';
    this.confirmBtn.textContent = isEdit
      ? 'Simpan Pilihan Juragan'
      : `Mulai Jadi ${this.selectedRole === 'bapak' ? 'Bapak Kos' : 'Ibu Kos'}`;
    this.overlay.classList.remove('hidden');
    this.renderPicker(isEdit);
    if (!cachedIbuSnapshot || !cachedBapakSnapshot) {
      ensureRoleSnapshots().then(() => {
        const wrapIbu = document.getElementById('picker-wrap-ibu');
        const wrapBapak = document.getElementById('picker-wrap-bapak');
        if (wrapIbu && cachedIbuSnapshot) {
          wrapIbu.innerHTML = `<img id="picker-img-ibu" src="${cachedIbuSnapshot}" alt="Ibu Kos" />`;
        }
        if (wrapBapak && cachedBapakSnapshot) {
          wrapBapak.innerHTML = `<img id="picker-img-bapak" src="${cachedBapakSnapshot}" alt="Bapak Kos" />`;
        }
      });
    }
  }

  public close() {
    this.overlay.classList.add('hidden');
  }

  private renderPicker(isEdit: boolean) {
    const loadingPlaceholder = `<div style="display:flex;align-items:center;justify-content:center;width:100%;height:100%;font-size:12px;font-weight:700;color:#9a3412;background:linear-gradient(135deg,#ffedd5,#fef3c7);">Memuat 3D...</div>`;
    this.controlsHost.innerHTML = `
      <p class="picker-sub">Pilih mau jadi <b>Ibu Kos</b> atau <b>Bapak Kos</b>!</p>
      <div class="picker-grid" style="grid-template-columns: repeat(2, 1fr);">
        <button type="button" class="picker-card ${this.selectedRole === 'ibu_daster' ? 'active' : ''}" data-role="ibu_daster">
          <div class="picker-img-wrap" id="picker-wrap-ibu">
            ${cachedIbuSnapshot ? `<img id="picker-img-ibu" src="${cachedIbuSnapshot}" alt="Ibu Kos" />` : loadingPlaceholder}
          </div>
          <div class="picker-card-title">Ibu Kos</div>
          <div class="picker-card-desc">Model 3D Ibu Kos terbaru (animasi lengkap)!</div>
        </button>
        <button type="button" class="picker-card ${this.selectedRole === 'bapak' ? 'active' : ''}" data-role="bapak">
          <div class="picker-img-wrap" id="picker-wrap-bapak">
            ${cachedBapakSnapshot ? `<img id="picker-img-bapak" src="${cachedBapakSnapshot}" alt="Bapak Kos" />` : loadingPlaceholder}
          </div>
          <div class="picker-card-title">Bapak Kos</div>
          <div class="picker-card-desc">Model 3D Bapak Kos terbaru (animasi lengkap)!</div>
        </button>
      </div>
      <div class="picker-name-row">
        <label for="picker-name-input">Nama Juragan</label>
        <input id="picker-name-input" type="text" maxlength="18" value="${escHtml(this.customName)}" placeholder="Contoh: Bu Siti / Pak Haji" />
      </div>
      ${
        isEdit
          ? `<div class="picker-name-row" style="margin-top:8px;">
        <label for="picker-kos-input">Nama Kosanmu</label>
        <input id="picker-kos-input" type="text" maxlength="18" value="${escHtml(this.customKosName)}" placeholder="Contoh: Kos Melati / Kos Sultan" />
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
        const role = (card as HTMLElement).dataset.role as 'ibu_daster' | 'bapak';
        const prevDefault = this.selectedRole === 'bapak' ? 'Bapak Kos' : 'Ibu Kos';
        this.selectedRole = role;
        if (!this.customName.trim() || this.customName === prevDefault) {
          this.customName = role === 'bapak' ? 'Bapak Kos' : 'Ibu Kos';
        }
        this.confirmBtn.textContent = isEdit
          ? 'Simpan Pilihan Juragan'
          : `Mulai Jadi ${role === 'bapak' ? 'Bapak Kos' : 'Ibu Kos'}`;
        this.renderPicker(isEdit);
      });
    });
  }
}
