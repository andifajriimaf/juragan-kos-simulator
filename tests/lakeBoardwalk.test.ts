import { test } from 'node:test';
import assert from 'node:assert/strict';
import { PIER_EAST, PIER_DECK_NORTH, PIER_DECK_SOUTH, fishingWaterX } from '../src/game/sideZone/pierLayout.ts';
import { DOCK_DECK_Y, getDockWalkableY, isPlayerOnFishingPier } from '../src/game/sideZone/gardenAnimState.ts';
import { isInteractionSkipped } from '../src/game/core/interactionRules.ts';
import { interactionUnavailableReason } from '../src/game/core/interactionUnavailable.ts';
import { createInitialState } from '../src/game/save/saveState.ts';
import { enableGardenField } from '../src/game/sideZone/gardenRules.ts';

test('full boardwalk is available from the start without turning the shore into a shortcut', () => {
  const state = createInitialState();
  const garden = enableGardenField(state);
  const info = {id:'left_lot_fishing_spot', kind:'left_lot_fishing_spot' as const, label:'Mancing'};
  const north = PIER_DECK_NORTH, south = PIER_DECK_SOUTH;
  for (const level of [1,2,3,4,5]) {
    garden.fieldLevel = level;
    for (const z of [north-.1,north+.4,-2.2,south-.4,south+.1]) {
      const open = z >= north && z <= south;
      const probe = {player:{x:8,y:.34,z},carryingPlant:false,ojolReadyForPickup:false,isSitting:false};
      if(open) assert.equal(getDockWalkableY(8,z),DOCK_DECK_Y);
      else assert.ok(getDockWalkableY(8,z)>0 && getDockWalkableY(8,z)<DOCK_DECK_Y);
      assert.equal(isPlayerOnFishingPier(8,z),open);
      assert.equal(isInteractionSkipped(info,state,probe),!open);
      assert.equal(interactionUnavailableReason(info,state,probe) === null,open);
    }
    assert.equal(getDockWalkableY(5.8,-5),0);
    assert.equal(isPlayerOnFishingPier(PIER_EAST+.1,-2.2),false);
    assert.ok(fishingWaterX(true)>PIER_EAST && fishingWaterX(false)>PIER_EAST);
  }
});
