import type { GameState } from '../../types';

// Plant/purchase actions explicitly invalidate the gate; an ordinary render
// does not re-normalize all garden inventories and plots on every rainy frame.
export class GardenRainSync {
  private lastState: GameState | undefined;
  private lastGarden: GameState['leftLotGarden'];
  private lastWeather: GameState['weather'];
  private lastDay = -1;

  shouldSync(state: GameState, force = false): boolean {
    const changed = force || this.lastState !== state || this.lastGarden !== state.leftLotGarden ||
      this.lastWeather !== state.weather || this.lastDay !== state.day;
    this.lastState = state;
    this.lastGarden = state.leftLotGarden;
    this.lastWeather = state.weather;
    this.lastDay = state.day;
    return changed && state.weather === 'rain';
  }
}
