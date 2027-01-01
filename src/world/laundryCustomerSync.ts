import { deliveryBag, type Exchange } from './laundryHandover.ts';
import * as THREE from 'three';
import type { GameState } from '../types';
import { quaterniusChars, type AnimatedFbxCharacter } from './QuaterniusCharacterLoader';
import { pickDynamicTenantGlb } from './tenantModels';
import { makeBadgeSprite, makeCanvasTexture, tagInteractable } from './kosUtils';
import { removeAndDispose } from './disposeObject.ts';

export interface LaundryCustomerVisualEntry {
  root: THREE.Group;
  rig: AnimatedFbxCharacter | null;
  basket: THREE.Group;
  exchange: Exchange;
  badge: THREE.Sprite;
  lastBadgeKey: string;
  targetX: number;
  targetZ: number;
  waypoints: [number, number][];
  wpIdx: number;
  clothesCount: number;
}

export interface DepartingLaundryCustomerEntry {
  root: THREE.Group;
  rig: AnimatedFbxCharacter | null;
  parcel?: THREE.Group;
  receiveTime?: number;
  waypoints: [number, number][];
  wpIdx: number;
}

export interface LaundryCustomerSyncHost {
  readonly laundryCustomersGroup: THREE.Group;
  readonly laundryCustomerVisuals: Map<string, LaundryCustomerVisualEntry>;
  readonly departingLaundryCustomers: DepartingLaundryCustomerEntry[];
  readonly interactables: THREE.Object3D[];
  readonly isRaining: boolean;
  removeInteractable(obj: THREE.Object3D): void;
  createLaundryBasketMesh(clean: boolean, clothesCount?: number): THREE.Group;
  setSpriteBadge(sprite: THREE.Sprite, text: string, bg: string): void;
}

const SLOT_XS: readonly number[] = [-0.65, 0.15, 0.95];

export function syncLaundryCustomersVisuals(
  host: LaundryCustomerSyncHost,
  state: GameState,
  laundry: NonNullable<GameState['laundry']>,
  held: NonNullable<GameState['laundry']>['held']
): void {
  const activeIds = new Set(laundry.customers.map((c) => c.id));
  for (const [cid, vis] of host.laundryCustomerVisuals.entries()) {
    if (!activeIds.has(cid)) {
      host.removeInteractable(vis.root);
      vis.badge.visible = true;
      vis.badge.position.set(0, 2.15, 0);
      const laundryClosed = !laundry.acceptingOrders && !vis.exchange.waiting;
      vis.rig?.setHoldingPhone?.(false, true);
      let parcel: THREE.Group | undefined;
      if (laundryClosed) {
        const closedTex = makeCanvasTexture(380, 74, (ctx, w, h) => {
          ctx.fillStyle = 'rgba(15, 23, 42, 0.92)';
          ctx.beginPath();
          ctx.roundRect(4, 4, w - 8, h - 14, 18);
          ctx.fill();
          ctx.strokeStyle = '#f59e0b';
          ctx.lineWidth = 3;
          ctx.stroke();
          ctx.fillStyle = '#fef3c7';
          ctx.font = 'bold 24px sans-serif';
          ctx.textAlign = 'center';
          ctx.textBaseline = 'middle';
          ctx.fillText('Yah tutup, besok lagi deh', w / 2, (h - 8) / 2);
        });
        if (!vis.badge.material.map?.userData.shared) vis.badge.material.map?.dispose();
        vis.badge.material.map = closedTex;
        vis.badge.material.needsUpdate = true;
        vis.badge.scale.set(2.35, 0.48, 1);
        vis.badge.position.y = 2.28;
        vis.rig?.setCarrying(vis.basket.visible);
      } else {
        removeAndDispose(vis.root, vis.basket);
        const cleanPkg = host.createLaundryBasketMesh(true, vis.clothesCount);
        parcel = cleanPkg;
        cleanPkg.position.set(0, 1.06, 0.66);
        vis.rig?.playGesture?.('nod', 0.48);
        vis.root.add(cleanPkg);
        host.setSpriteBadge(vis.badge, '✓', '#16a34a');
        vis.rig?.setCarrying(true);
      }
      vis.rig?.setWalking(!parcel);
      const isLux = Boolean(state.upgrades.laundry_mewah);
      const exitSideX = host.departingLaundryCustomers.length % 2 === 0 ? -9.5 : 9.5;
      host.departingLaundryCustomers.push({
        root: vis.root,
        rig: vis.rig, parcel, receiveTime: parcel ? 0.62 : 0,
        waypoints: isLux
          ? [
              [-1.65, 2.55],
              [-1.65, 4.45],
              [-1.65, 6.65],
              [exitSideX, 6.65],
            ]
          : [
              [0, 3.85],
              [3.9, 4.4],
              [3.9, 8.2],
            ],
        wpIdx: 0,
      });
      host.laundryCustomerVisuals.delete(cid);
    }
  }

  const isLux = Boolean(state.upgrades.laundry_mewah);
  const nextDropoff = laundry.customers.findIndex(customer => customer.status === 'waiting_dropoff');

  laundry.customers.forEach((cust, idx) => {
    const queueZ = (isLux ? 1.65 : 2.65) + Math.floor(idx / 3) * 0.89;
    const sx = isLux ? SLOT_XS[idx % SLOT_XS.length] : [-0.9, 0, 0.9][idx % 3];
    let vis = host.laundryCustomerVisuals.get(cust.id);
    if (!vis) {
      const root = new THREE.Group();
      const fromLeft = idx % 2 === 0;
      if (isLux) {
        root.position.set(fromLeft ? -8.2 : 8.2, 0.14, 6.65);
        root.rotation.y = fromLeft ? Math.PI * 0.5 : -Math.PI * 0.5;
      } else {
        root.position.set(3.9, 0.14, 7.6);
        root.rotation.y = Math.PI;
      }
      const basket = deliveryBag(idx);
      basket.visible = cust.status === 'waiting_dropoff';
      basket.position.set(0, 0.86, 0.34);
      root.add(basket);
      const badge = makeBadgeSprite(`${cust.clothesCount}PCS`, '#f97316');
      root.add(badge);
      const hit = new THREE.Mesh(
        new THREE.BoxGeometry(0.75, 1.75, 0.75),
        new THREE.MeshBasicMaterial({ visible: false })
      );
      hit.position.y = 0.9;
      root.add(hit);
      host.laundryCustomersGroup.add(root);
      vis = {
        root,
        rig: null,
        basket,
        exchange: { bag: basket, phase: idx * 3.1, giving: 0, phone: false, waiting: !basket.visible },
        badge,
        lastBadgeKey: `${cust.clothesCount}PCS|#f97316`,
        targetX: sx,
        targetZ: queueZ,
        waypoints: isLux
          ? [
              [-1.65, 6.65],
              [-1.65, 4.35],
              [-1.65, 2.55],
              [sx, queueZ],
            ]
          : [
              [3.9, 4.4],
              [sx, 3.7],
              [sx, queueZ],
            ],
        wpIdx: 0,
        clothesCount: cust.clothesCount,
      };
      host.laundryCustomerVisuals.set(cust.id, vis);
      host.interactables.push(root);

      const custGlb = pickDynamicTenantGlb(cust.name, cust.isFemale);
      void quaterniusChars
        .createKosNpc({
          gender: cust.isFemale ? 'female' : 'male',
          shirtColor: cust.shirtColor,
          pantsColor: cust.pantsColor,
          skinColor: cust.skinColor,
          hairColor: cust.hairColor,
          outfitStyle: 'polo',
          customGlbUrl: custGlb.url,
          customGlbHeight: custGlb.height,
        })
        .then((rig) => {
          if (!vis || host.laundryCustomerVisuals.get(cust.id) !== vis) {
            rig.dispose?.();
            return;
          }
          rig.setWalking(true);
          rig.setCarrying(!vis.exchange.waiting);
          rig.setUmbrella(host.isRaining, 0x0ea5e9);
          root.add(rig.group);
          vis.rig = rig;
        });
    }
    vis.targetX = sx;
    vis.targetZ = queueZ;
    if (vis.waypoints.length > 0) {
      const last = vis.waypoints[vis.waypoints.length - 1];
      last[0] = sx;
      last[1] = queueZ;
    }
    vis.clothesCount = cust.clothesCount;
    if (!vis.exchange.waiting && cust.status === 'waiting_pickup') {
      vis.exchange.giving = 0.38;
      vis.rig?.playGesture?.('nod', 0.48);
    }
    vis.exchange.waiting = cust.status === 'waiting_pickup';
    if (!vis.exchange.waiting) {
      vis.basket.visible = true;
      vis.basket.scale.setScalar(1);
    }
    vis.rig?.setCarrying(cust.status === 'waiting_dropoff');
    const readyToHandBack = Boolean(held && held.clean && held.ironed !== false && held.customerId === cust.id);
    const bText = readyToHandBack
      ? 'BAYAR'
      : cust.status === 'waiting_dropoff'
        ? `${cust.clothesCount}PCS`
        : 'TUNGGU';
    const bColor = readyToHandBack
      ? '#16a34a'
      : cust.status === 'waiting_dropoff'
        ? '#f97316'
        : '#64748b';
    const bKey = `${bText}|${bColor}`;
    if (vis.lastBadgeKey !== bKey) {
      vis.lastBadgeKey = bKey;
      host.setSpriteBadge(vis.badge, bText, bColor);
    }
    // Give priority to the payment target, otherwise show the first waiting customer.
    vis.badge.visible = held ? readyToHandBack : idx === nextDropoff;
    vis.badge.position.set(0, isLux ? 1.9 : 1.76, -0.26);
    vis.badge.scale.set(0.68, 0.34, 1);
    tagInteractable(vis.root, {
      id: `laundry_customer_${cust.id}`,
      kind: 'laundry_customer',
      laundryIndex: idx,
      label: readyToHandBack
        ? `Serahkan cucian bersih ke ${cust.name} (+Rp ${(cust.clothesCount * 5_000).toLocaleString('id-ID')})`
        : cust.status === 'waiting_dropoff'
          ? `Terima ${cust.clothesCount} pakaian dari ${cust.name}`
          : `${cust.name} menunggu cucian (${cust.clothesCount} pakaian)`,
    });
  });
}
