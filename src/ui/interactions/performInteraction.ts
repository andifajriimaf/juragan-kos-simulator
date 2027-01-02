import type { InteractableInfo, LeftLotExpansionPlotId } from '../../types.ts';
/** Titik mendarat saat pindah zona (mis. lewat Gang Pasar ↔ Danau). */
export type ZoneSpawnPoint = 'default' | 'lake_top' | 'market_gang_west';
import { sfx } from '../../audio/index.ts';
import { performBathDoorInteraction, performRoomDoorInteraction, type RoomDoorHost } from './roomDoor.ts';
import {
  performAdjacentLotInteraction,
  performBannerInteraction,
  performFutureLotInteraction,
  type LotAndBannerHost,
} from './lotAndBanner.ts';
import {
  performBedSleepInteraction,
  performNightGuestInteraction,
  performProspectiveInteraction,
  performTenantInteraction,
  type TenantsAndGuestsHost,
} from './tenantsAndGuests.ts';
import {
  performBenchInteraction,
  performElevatorInteraction,
  performOjolCourierInteraction,
  type OutdoorHost,
} from './outdoor.ts';
import { performLakeBenchInteraction } from './lakeBench.ts';
import {
  performLaundryCustomerInteraction,
  performLaundryDoorInteraction,
  performLaundrySignInteraction,
  performLaundryIroningInteraction,
  performLaundryMachineInteraction,
  performLaundryStainBoardInteraction,
  performSideBusinessInteraction,
  performWarungTendaInteraction,
  type BusinessInteractionHost,
} from './business.ts';
import {
  performPetCatInteraction,
  performPetDogInteraction,
  performPlacedPlantInteraction,
  performRivalSomadInteraction,
  performStaffNpcInteraction,
  performStreetNpcInteraction,
  type PlantsPetsAndNpcsHost,
} from './plantsPetsAndNpcs.ts';
import {
  performTrashInteraction,
  performWeedInteraction,
  performYardChoreInteraction,
  type YardTrashHost,
} from './yardTrash.ts';
import { performDispenserInteraction, type KioskHost } from './kiosk.ts';
import { performNoticeBoardInteraction, type TerraceNoticeHost } from './terraceNotice.ts';
import {
  performOwnerRoomDeskInteraction,
  performOwnerRoomSwitchInteraction,
  type OwnerRoomDeskHost,
  type OwnerRoomSwitchHost,
} from './ownerRoom.ts';
import {
  performAcInteraction,
  performFurnitureSlotInteraction,
  performLampInteraction,
  performWifiInteraction,
  type RoomFacilitiesHost,
} from './roomFacilities.ts';
import { performMarketShopNoticeInteraction } from './marketNotice.ts';

export interface PerformInteractionHost {
  roomDoorHost(): RoomDoorHost;
  yardTrashHost(): YardTrashHost;
  lotAndBannerHost(): LotAndBannerHost;
  kioskHost(): KioskHost;
  noticeBoardHost(): TerraceNoticeHost;
  roomFacilitiesHost(): RoomFacilitiesHost;
  tenantsAndGuestsHost(): TenantsAndGuestsHost;
  outdoorHost(): OutdoorHost;
  businessInteractionHost(): BusinessInteractionHost;
  plantsPetsAndNpcsHost(): PlantsPetsAndNpcsHost;
  useOwnerFurniture(): void;
  ownerRoomDeskHost(): OwnerRoomDeskHost;
  ownerRoomSwitchHost(): OwnerRoomSwitchHost;
  enterOwnerRoom(): void;
  exitOwnerRoom(): void;
  transitionToZone(zone: 'kos' | 'left_lot' | 'market', spawn?: ZoneSpawnPoint): void;
  refillGardenCan(): void;
  openLeftLotGarden(plotIndex: number): void;
  openLeftLotFishing(): void;
  openLeftLotShippingBin(): void;
  openLeftLotExpansion(plotId: LeftLotExpansionPlotId): void;
  toast(msg: string, kind?: 'ok' | 'warn' | 'danger'): void;
}

/**
 * Dispatcher terpusat untuk semua interaksi objek 3D di dunia game.
 * Pure refactor dari JuraganKosGame.performInteraction() dengan pola Host-Interface.
 */
export function dispatchWorldInteraction(
  host: PerformInteractionHost,
  target: InteractableInfo
): void {
  switch (target.kind) {
    case 'bath_door': {
      performBathDoorInteraction(host.roomDoorHost(), target.roomIndex!);
      break;
    }
    case 'door': {
      performRoomDoorInteraction(host.roomDoorHost(), target.roomIndex!);
      break;
    }
    case 'trash': {
      performTrashInteraction(host.yardTrashHost(), target.trashId);
      break;
    }
    case 'weed': {
      performWeedInteraction(host.yardTrashHost(), target.weedId);
      break;
    }
    case 'future_lot_sale': {
      performFutureLotInteraction(host.lotAndBannerHost());
      break;
    }
    case 'adjacent_lot_sale': {
      performAdjacentLotInteraction(host.lotAndBannerHost());
      break;
    }
    case 'banner_kos': {
      performBannerInteraction(host.lotAndBannerHost());
      break;
    }
    case 'yard_chore': {
      performYardChoreInteraction(host.yardTrashHost(), target.id);
      break;
    }
    case 'zone_portal_left': {
      host.transitionToZone('left_lot');
      break;
    }
    case 'zone_portal_market': {
      host.transitionToZone('market');
      break;
    }
    case 'zone_portal_kos': {
      host.transitionToZone('kos');
      break;
    }
    case 'zone_portal_left_top': {
      // Gang Pasar → Kebun & Danau (bagian atas/danau).
      host.transitionToZone('left_lot', 'lake_top');
      break;
    }
    case 'zone_portal_market_west': {
      // Gapura barat jalan Lahan Kiri → Gang Kecil Pasar Kampung RT 04.
      host.transitionToZone('market', 'market_gang_west');
      break;
    }
    case 'street_end_locked': {
      sfx.playAlert();
      host.toast('🔒 Map belum dibuka (Segera Hadir)', 'warn');
      break;
    }
    case 'left_lot_water_pump':
      host.refillGardenCan();
      break;
    case 'left_lot_garden_plot': {
      host.openLeftLotGarden(target.gardenPlotIndex ?? 0);
      break;
    }
    case 'left_lot_fishing_spot': {
      if (!host.outdoorHost().isSitting()) host.openLeftLotFishing();
      break;
    }
    case 'left_lot_shipping_bin': {
      host.openLeftLotShippingBin();
      break;
    }
    case 'left_lot_expansion_plot': {
      if (target.expansionPlotId) {
        host.openLeftLotExpansion(target.expansionPlotId);
      }
      break;
    }
    case 'dispenser_galon': {
      performDispenserInteraction(host.kioskHost(), target);
      break;
    }
    case 'notice_board': {
      performNoticeBoardInteraction(host.noticeBoardHost());
      break;
    }
    case 'wifi': {
      performWifiInteraction(host.roomFacilitiesHost());
      break;
    }
    case 'lamp': {
      performLampInteraction(host.roomFacilitiesHost(), target.roomIndex!);
      break;
    }
    case 'ac': {
      performAcInteraction(host.roomFacilitiesHost(), target.roomIndex!);
      break;
    }
    case 'furniture_slot': {
      performFurnitureSlotInteraction(host.roomFacilitiesHost(), target.roomIndex!, target.slotType!);
      break;
    }
    case 'prospective': {
      performProspectiveInteraction(host.tenantsAndGuestsHost());
      break;
    }
    case 'tenant': {
      performTenantInteraction(host.tenantsAndGuestsHost(), target.roomIndex!);
      break;
    }
    case 'night_guest': {
      performNightGuestInteraction(host.tenantsAndGuestsHost());
      break;
    }
    case 'bed_sleep': {
      performBedSleepInteraction(host.tenantsAndGuestsHost());
      break;
    }
    case 'owner_room_entry': {
      host.enterOwnerRoom();
      break;
    }
    case 'owner_room_exit': {
      host.exitOwnerRoom();
      break;
    }
    case 'owner_room_bed': {
      sfx.playClick();
      host.tenantsAndGuestsHost().startSleepSequence();
      break;
    }
    case 'owner_room_desk': {
      performOwnerRoomDeskInteraction(host.ownerRoomDeskHost());
      break;
    }
    case 'owner_room_activity':
      host.useOwnerFurniture();
      return;
    case 'owner_room_switch': {
      performOwnerRoomSwitchInteraction(host.ownerRoomSwitchHost());
      break;
    }
    case 'lake_bench': {
      performLakeBenchInteraction(host.outdoorHost(), target);
      break;
    }
    case 'garden_bench': {
      performBenchInteraction(host.outdoorHost(), target);
      break;
    }
    case 'elevator': {
      performElevatorInteraction(host.outdoorHost(), target);
      break;
    }
    case 'ojol_courier': {
      performOjolCourierInteraction(host.outdoorHost());
      break;
    }
    case 'side_business': {
      performSideBusinessInteraction(host.businessInteractionHost());
      break;
    }
    case 'laundry_customer': {
      performLaundryCustomerInteraction(host.businessInteractionHost(), target.laundryIndex ?? 0);
      break;
    }
    case 'laundry_machine': {
      performLaundryMachineInteraction(host.businessInteractionHost(), target.laundryIndex ?? 0);
      break;
    }
    case 'laundry_stain_board': {
      performLaundryStainBoardInteraction(host.businessInteractionHost());
      break;
    }
    case 'laundry_ironing': {
      performLaundryIroningInteraction(host.businessInteractionHost());
      break;
    }
    case 'laundry_sign': {
      performLaundrySignInteraction(host.businessInteractionHost());
      break;
    }
    case 'laundry_door': {
      performLaundryDoorInteraction(host.businessInteractionHost());
      break;
    }
    case 'warung_tenda': {
      performWarungTendaInteraction(host.businessInteractionHost());
      break;
    }
    case 'placed_plant': {
      performPlacedPlantInteraction(host.plantsPetsAndNpcsHost(), target);
      break;
    }
    case 'pet_cat': {
      performPetCatInteraction(host.plantsPetsAndNpcsHost());
      break;
    }
    case 'pet_dog': {
      performPetDogInteraction(host.plantsPetsAndNpcsHost());
      break;
    }
    case 'staff_npc': {
      performStaffNpcInteraction(host.plantsPetsAndNpcsHost());
      break;
    }
    case 'rival_somad': {
      performRivalSomadInteraction(host.plantsPetsAndNpcsHost());
      break;
    }
    case 'street_npc': {
      performStreetNpcInteraction(host.plantsPetsAndNpcsHost(), target);
      break;
    }
    case 'market_shop_notice': {
      performMarketShopNoticeInteraction(host.plantsPetsAndNpcsHost(), target);
      break;
    }
    default: {
      // Guard exhaustive: kind baru wajib ditangani. Runtime fallback tetap no-op.
      const _exhaustive: never = target.kind;
      void _exhaustive;
      if (import.meta.env.DEV) {
        console.warn('[interact] unhandled kind:', _exhaustive, target.id);
      }
      break;
    }
  }
}
