// Use input state instead of distance per frame. At 30 Hz even normal
// walking covers 0.153 m, so a distance threshold speeds up the slowest phones.
export class ActorShadowClock {
  private remaining = 0;
  private wasMoving = false;

  tick(dt: number, mobile: boolean, sprinting: boolean, moving: boolean): boolean {
    if (!moving) {
      // Land on the last pose once, including on the pier and in the market.
      const settle = this.wasMoving;
      this.wasMoving = false;
      this.remaining = 0;
      return settle;
    }
    this.wasMoving = true;
    const interval = mobile ? (sprinting ? 0.14 : 0.25) : (sprinting ? 0.05 : 0.12);
    this.remaining = Math.min(this.remaining, interval) - dt;
    if (this.remaining > 1e-8) return false; // tolerate fractional rAF steps
    this.remaining = interval;
    return true;
  }
}
