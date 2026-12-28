import { createTapDebounce } from '../game/core/qaResilience.ts';

/** Capture duplicate taps only on identified money/reward actions, not navigation,
 * minigames, quantity controls, or ordinary repeated interactions. */
const ACTION_SELECTOR = [
  '[data-claim-chapter]', '[data-mkt-buy-furn]', '[data-mkt-buy-plant]', '[data-mkt-buy-upg]', '[data-mkt-owner-buy]',
  '[id^="btn-buy-"]', '#btn-laundry-collect-all', '#btn-market-upgrade-bag',
  '#exp-buy-btn', '#exp-land-upgrade-btn', '[id^="of-buy-"]', '[id^="of-sell-"]', '[id^="owner-house-upgrade-"]',
].join(',');

export function bindTransactionTapGuard(root: HTMLElement, signal: AbortSignal): void {
  const allow = createTapDebounce(350);
  root.addEventListener('click', event => {
    if (!(event.target instanceof Element)) return;
    const button = event.target.closest<HTMLButtonElement>(ACTION_SELECTOR);
    if (!button || button.disabled) return;
    const key = button.id + '|' + JSON.stringify(button.dataset);
    if (allow(key)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, { capture: true, signal });
}
