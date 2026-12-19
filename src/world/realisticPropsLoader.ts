import * as THREE from 'three';
import { createGltfLoader } from './gltfLoader';
import { addPropContactShadow } from './buildingContactShadows';

export interface RealisticPropsHost {
  readonly scene: THREE.Scene;
  readonly isMobileGpu: boolean;
  readonly acModelGroups: THREE.Group[];
  readonly basinModelGroups: THREE.Group[];
  readonly bedModelGroups: { group: THREE.Group; isLuxury: boolean }[];
  readonly chairModelGroups: THREE.Group[];
  readonly fanModelGroups: THREE.Group[];
  readonly lightSwitchMounts: THREE.Group[];
  readonly treeModelMounts: { group: THREE.Group; scale: number }[];
  readonly snowGroup: THREE.Group;
  readonly snowCoverGroup: THREE.Group;
  snowGeo: THREE.BufferGeometry | null;
  snowSpeeds: Float32Array | null;
  readonly roadTileMat: THREE.MeshStandardMaterial | null;
  bonsaiTemplate: THREE.Group | null;
  mapleTemplate: THREE.Group | null;
  refreshCustomPlantModels(): void;
}

/** Memuat aset GLB realistis (AC, wastafel, kursi, kasur, kipas, saklar, pohon, bonsai/maple) & efek salju. */
export function loadRealisticPropsWorld(host: RealisticPropsHost): void {
  const loader = createGltfLoader();

  loadAcProp(host, loader);
  loadBasinProp(host, loader);
  loadEamesChairProp(host, loader);
  loadOakTreeProp(host, loader);
  loadBedProp(host, loader);
  loadBonsaiProp(host, loader);
  loadMapleProp(host, loader);
  loadLightSwitchProp(host, loader);
  loadStandingFanProp(host, loader);
  buildSnowfall(host, loader);
  buildSnowMounds(host, loader);
  loadSnowPineProp(host, loader);
  loadHighwayRoadProp(host, loader);
}

function loadAcProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 1. Realistic Air Conditioner (.glb) centered & scaled cleanly inside every room's AC slot
  loader.load('./models/props/ac.glb?v=3', (gltf) => {
    const tpl = gltf.scene;
    const b = new THREE.Box3().setFromObject(tpl);
    const sz = b.getSize(new THREE.Vector3());
    const ctr = b.getCenter(new THREE.Vector3());
    const maxDim = Math.max(sz.x, sz.z, 0.01);
    const sc = 1.1 / maxDim;
    const needsRotY = sz.z > sz.x;
    for (const mount of host.acModelGroups) {
      const holder = new THREE.Group();
      const clone = tpl.clone(true);
      clone.position.set(-ctr.x, -ctr.y, -ctr.z);
      clone.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      holder.add(clone);
      holder.scale.setScalar(sc);
      if (needsRotY) holder.rotation.y = Math.PI / 2;
      mount.add(holder);
    }
  });
}

function loadBasinProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 2. Realistic Porcelain Basin (.glb) mounted on every room's bathroom vanity (desktop only; mobile keeps lightweight built-in basin to save 2.4MB x 12 rooms VRAM)
  if (!host.isMobileGpu) {
    loader.load('./models/props/basin.glb?v=3', (gltf) => {
      const tpl = gltf.scene;
      const b = new THREE.Box3().setFromObject(tpl);
      const sz = b.getSize(new THREE.Vector3());
      const ctr = b.getCenter(new THREE.Vector3());
      const sc = 0.64 / Math.max(sz.x, sz.z, 0.01);
      for (const mount of host.basinModelGroups) {
        const holder = new THREE.Group();
        const clone = tpl.clone(true);
        clone.position.set(-ctr.x, -b.min.y, -ctr.z);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        holder.add(clone);
        holder.scale.setScalar(sc);
        mount.add(holder);
      }
    });
  }
}

function loadEamesChairProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 3. Realistic Eames Chair (.glb) mounted on every room's study desk
  loader.load('./models/props/chair_eames.glb?v=3', (gltf) => {
    const tpl = gltf.scene;
    for (const mount of host.chairModelGroups) {
      const clone = tpl.clone(true);
      clone.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = false;
          c.receiveShadow = true;
        }
      });
      mount.add(clone);
    }
  });
}

function loadOakTreeProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4. Clean Realistic Oak Tree Model (.glb) mounted around the kos & street (tree_2/tree_3 had broken offset/tilted exports)
  const treeUrls = ['./models/props/tree.glb?v=3'];
  treeUrls.forEach((url, variantIdx) => {
    loader.load(url, (gltf) => {
      const tpl = gltf.scene;
      const treeBox = new THREE.Box3().setFromObject(tpl);
      const treeCtr = new THREE.Vector3();
      treeBox.getCenter(treeCtr);
      const normalizedTpl = new THREE.Group();
      tpl.position.set(-treeCtr.x, -treeBox.min.y, -treeCtr.z);
      normalizedTpl.add(tpl);

      host.treeModelMounts.forEach((mount, mountIdx) => {
        if (mountIdx % treeUrls.length !== variantIdx) return;
        mount.group.clear();
        const clone = normalizedTpl.clone(true);
        const scaleVar = 0.88 + ((mountIdx * 37) % 24) * 0.01;
        clone.scale.setScalar(mount.scale * scaleVar);
        clone.rotation.y = (mountIdx * 1.7) % (Math.PI * 2);
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
          }
        });
        mount.group.add(clone);
        // Pangkal pohon GLB juga diberi bayangan kontak lembut (group.clear di atas menghapus decal awal).
        addPropContactShadow(mount.group, 0, 0, 0.95 * mount.scale);
      });
    });
  });
}

function loadBedProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4b. Realistic 3D Bed (.glb) mounted on every room's bed & luxury bed slots
  loader.load('./models/props/bed.glb?v=3', (gltf) => {
    const tpl = gltf.scene;
    for (const entry of host.bedModelGroups) {
      entry.group.clear();
      const clone = tpl.clone(true);
      // Scale neatly to room bed footprint (luxury springbed slightly wider & plusher)
      clone.scale.set(entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.12 : 1.0, entry.isLuxury ? 1.04 : 1.0);
      clone.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = false;
          c.receiveShadow = true;
          if (entry.isLuxury && c.name === 'Plane001' && c.material instanceof THREE.MeshStandardMaterial) {
            const luxMat = c.material.clone();
            luxMat.map = null;
            luxMat.color.setHex(0xe11d48);
            luxMat.needsUpdate = true;
            c.material = luxMat;
          }
        }
      });
      entry.group.add(clone);
    }
  });
}

function loadBonsaiProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4c. Ornamental Bonsai (.glb) template for free player placement from Toko Online
  loader.load('./models/props/bonsai.glb?v=3', (gltf) => {
    host.bonsaiTemplate = gltf.scene;
    host.refreshCustomPlantModels();
  });
}

function loadMapleProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4d. Ornamental Japanese Maple (.glb) template for free player placement from Toko Online
  loader.load('./models/props/japanese_maple.glb?v=3', (gltf) => {
    host.mapleTemplate = gltf.scene;
    host.refreshCustomPlantModels();
  });
}

function loadLightSwitchProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4e. Wall Light Switch (.glb) mounted beside every room's door (normalized to original 0.13m height)
  loader.load('./models/props/light_switch.glb?v=3', (gltf) => {
    const tpl = gltf.scene;
    const b = new THREE.Box3().setFromObject(tpl);
    const sz = b.getSize(new THREE.Vector3());
    const ctr = b.getCenter(new THREE.Vector3());
    const sc = 0.13 / Math.max(sz.x, sz.y, 0.01);
    for (const mount of host.lightSwitchMounts) {
      // Keep the invisible raycast hitbox mesh intact while replacing any old visual children
      for (let i = mount.children.length - 1; i >= 0; i--) {
        const ch = mount.children[i];
        if (ch instanceof THREE.Mesh && ch.material instanceof THREE.MeshBasicMaterial && !ch.material.visible) {
          continue;
        }
        mount.remove(ch);
      }
      const holder = new THREE.Group();
      const clone = tpl.clone(true);
      clone.position.set(-ctr.x, -ctr.y, -ctr.z);
      clone.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = false;
          c.receiveShadow = true;
        }
      });
      holder.add(clone);
      holder.scale.setScalar(sc);
      mount.add(holder);
    }
  });
}

function loadStandingFanProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4f. Realistic 3D Standing Fan (.glb) mounted on every room's fan slot (facing bed/center)
  loader.load('./models/props/fan_room.glb?v=3', (gltf) => {
    const tpl = gltf.scene;
    for (const fg of host.fanModelGroups) {
      fg.clear();
      const clone = tpl.clone(true);
      clone.scale.setScalar(1.0);
      clone.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = false;
          c.receiveShadow = true;
        }
      });
      fg.add(clone);
    }
  });

  // (Removed broken roof_tile.glb instanced overlay whose raw un-transformed grey mesh clipped over the terracotta roof)
}

function buildSnowfall(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4h. Winter Snow Season (Musim Salju): falling snowflakes + snow lawn blanket + Snowy Pine Trees (.glb)
  {
    const flakeCount = host.isMobileGpu ? 280 : 650;
    const positions = new Float32Array(flakeCount * 3);
    const speeds = new Float32Array(flakeCount);
    for (let i = 0; i < flakeCount; i++) {
      positions[i * 3] = (Math.random() - 0.5) * 48;
      positions[i * 3 + 1] = 1 + Math.random() * 14;
      positions[i * 3 + 2] = (Math.random() - 0.5) * 34;
      speeds[i] = 1.1 + Math.random() * 1.4;
    }
    host.snowGeo = new THREE.BufferGeometry();
    host.snowGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    host.snowSpeeds = speeds;
    // Soft radial snowflake sprite so snow looks gentle on high-DPR displays instead of harsh square dots
    const sc = document.createElement('canvas');
    sc.width = 32;
    sc.height = 32;
    const sctx = sc.getContext('2d')!;
    const sg = sctx.createRadialGradient(16, 16, 2, 16, 16, 15);
    sg.addColorStop(0, 'rgba(255,255,255,1)');
    sg.addColorStop(0.55, 'rgba(241,245,249,0.75)');
    sg.addColorStop(1, 'rgba(255,255,255,0)');
    sctx.fillStyle = sg;
    sctx.fillRect(0, 0, 32, 32);
    const snowSpriteTex = new THREE.CanvasTexture(sc);
    const snowMat = new THREE.PointsMaterial({
      color: 0xffffff,
      map: snowSpriteTex,
      size: 0.3,
      transparent: true,
      opacity: 0.92,
      alphaTest: 0.04,
      depthWrite: false,
    });
    const snowPoints = new THREE.Points(host.snowGeo, snowMat);
    host.snowGroup.add(snowPoints);
    host.snowGroup.visible = false;
    host.scene.add(host.snowGroup);
  }
}

function buildSnowMounds(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // Small decorative snow mounds/drifts around kos fences, corners, yard edges, & expansion lots (no flat white sheets over grass!)
    const moundSpots: [number, number, number, number][] = [
      // Front fence inner/outer edges (left & right of gate, never blocking gate x=-1.6..1.6)
      [-6.6, 5.45, 0.72, 0.24],
      [-4.9, 5.55, 0.58, 0.2],
      [-2.4, 5.5, 0.52, 0.18],
      [2.5, 5.5, 0.56, 0.2],
      // Scattered natural snow mounds along left & right expansion lots
      [-17.2, 4.4, 0.95, 0.26],
      [-12.2, 4.2, 0.85, 0.24],
      [-15.0, -3.5, 1.05, 0.28],
      [25.6, 4.4, 0.9, 0.26],
      [30.8, 4.2, 0.95, 0.26],
      [28.5, -3.5, 1.05, 0.28],
      [4.8, 5.55, 0.68, 0.23],
      [6.9, 5.42, 0.62, 0.21],
      // Left & right yard perimeter edges
      [-7.15, 3.6, 0.65, 0.22],
      [-7.15, 1.3, 0.55, 0.19],
      [-7.0, -1.2, 0.48, 0.17],
      [7.35, 3.2, 0.58, 0.2],
      [7.35, 0.4, 0.52, 0.18],
      // Blok B edges & fence corners
      [10.2, 5.5, 0.66, 0.22],
      [13.8, 5.52, 0.6, 0.2],
      [18.2, 5.45, 0.72, 0.24],
      [20.4, 3.5, 0.62, 0.21],
      [20.4, 0.5, 0.58, 0.19],
      // Outer lawn & roadside snow drifts
      [-9.2, 5.2, 0.95, 0.3],
      [-9.8, 1.5, 1.05, 0.34],
      [-9.4, -3.2, 0.9, 0.28],
      [22.4, 5.0, 0.92, 0.3],
      [22.8, 0.8, 1.0, 0.32],
      [-6.2, 18.6, 1.1, 0.34],
      [0.8, 18.7, 0.95, 0.28],
      [8.5, 18.6, 1.15, 0.35],
      [16.2, 18.6, 1.0, 0.3],
    ];
    const moundGeo = new THREE.SphereGeometry(1, 10, 7, 0, Math.PI * 2, 0, Math.PI * 0.5);
    const moundMat = new THREE.MeshStandardMaterial({ color: 0xf8fafc, roughness: 0.92, metalness: 0.02 });
    const moundInst = new THREE.InstancedMesh(moundGeo, moundMat, moundSpots.length);
    const dummy = new THREE.Object3D();
    moundSpots.forEach(([mx, mz, rad, h], idx) => {
      dummy.position.set(mx, 0.01, mz);
      dummy.rotation.set(0, idx * 1.1, 0);
      dummy.scale.set(rad, h, rad * (0.82 + (idx % 3) * 0.14));
      dummy.updateMatrix();
      moundInst.setMatrixAt(idx, dummy.matrix);
    });
    moundInst.instanceMatrix.needsUpdate = true;
    moundInst.castShadow = false;
    moundInst.receiveShadow = true;
    host.snowCoverGroup.add(moundInst);
    host.snowCoverGroup.visible = false;
    host.scene.add(host.snowCoverGroup);
}

function loadSnowPineProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  loader.load('./models/props/snow_pine.glb?v=4', (gltf) => {
      const tpl = gltf.scene;
      // Placed strictly outside Blok A, Blok B, and all "TANAH DIJUAL" expansion lots
      const pineSpots: [number, number, number][] = [
        [-25.5, 3.6, 0.74],
        [-21.8, -12.2, 0.82],
        [39.2, 3.6, 0.76],
        [35.4, -12.2, 0.8],
        [-19.4, 20.8, 0.78],
        [23.5, 20.8, 0.82],
      ];
      for (const [px, pz, sc] of pineSpots) {
        const mount = new THREE.Group();
        mount.position.set(px, 0, pz);
        const clone = tpl.clone(true);
        clone.scale.setScalar(sc);
        clone.rotation.y = (px + pz) * 0.7;
        clone.traverse((c) => {
          if (c instanceof THREE.Mesh) {
            c.castShadow = true;
            c.receiveShadow = true;
            if (c.material instanceof THREE.MeshStandardMaterial) {
              c.material = c.material.clone();
              if ((c.material.name || '').toLowerCase().includes('snow_cap')) {
                c.visible = false;
              }
            }
          }
        });
        mount.add(clone);
        host.scene.add(mount);
        host.treeModelMounts.push({ group: mount, scale: sc });
      }
    });
}

function loadHighwayRoadProp(host: RealisticPropsHost, loader: ReturnType<typeof createGltfLoader>): void {
  // 4i. Highway Road 3D (.glb) tiled seamlessly along main street at FULL 7m asphalt width (z=7.72..14.72)
  loader.load('./models/props/highway_road.glb', (gltf) => {
    const tpl = gltf.scene;
    const segLen = 14.75;
    for (let i = -3; i <= 3; i++) {
      const seg = tpl.clone(true);
      seg.position.set(i * segLen, -0.015, 11.22);
      seg.traverse((c) => {
        if (c instanceof THREE.Mesh) {
          c.castShadow = false;
          c.receiveShadow = true;
          if (c.name === 'road' && host.roadTileMat) {
            c.material = host.roadTileMat;
          } else if (c.name === 'Cube' || c.name === 'Cube001') {
            // Built-in 12.8m grey slab in highway_road.glb protrudes 1.1m past the front fence into the yard;
            // hide it since environmentBuilder already provides warm sidewalks & black-white curbs.
            c.visible = false;
          }
        }
      });
      host.scene.add(seg);
    }
  });

}

