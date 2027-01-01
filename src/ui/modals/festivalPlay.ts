import { sfx } from '../../audio/index.ts';
import { getSeasonalFestivalForDay } from '../../story/events.ts';
import { activities, awardStamp, festivalBoard } from '../../story/festivalPlay.ts';
import type { DailyEventsHost } from '../dialogue/dailyEvents.ts';

export function playFestival(host: DailyEventsHost) {
  const current = getSeasonalFestivalForDay(host.state.day);
  if (!current) return;
  const { festival, seasonCycleKey } = current;
  const activity = activities[festival.season];
  const board = festivalBoard(festival.season);
  const earned = host.state.story?.festivalStamps?.[festival.season] === seasonCycleKey;
  host.openModal(activity.stamp + ' ' + activity.title, '<section id="festival-play"></section>');
  const root = document.getElementById('festival-play');
  if (!root) return;
  function draw() {
    const { tiles, goal, done } = board.view();
    if (!root) return;
    if (done) {
      const awarded = awardStamp(host.state, seasonCycleKey);
      if (awarded) {
        host.adjustReputation(2);
        host.state.rooms.forEach(r => { if (r.tenant) host.adjustTenantSatisfaction(r.tenant, 3); });
        host.syncAndSave();
      }
      sfx.playBell();
      root.innerHTML = `<div class="fest-won"><b>${activity.stamp}</b><strong>Terima kasih, Juragan!</strong>
        <p>${awarded ? 'Cap masuk Kalender · +2 reputasi · +3 kepuasan penghuni' : 'Cap festival ini sudah dikoleksi.'}</p>
        <button class="btn-success" data-finish>Selesai</button></div>`;
      return;
    }
    root.innerHTML = `<div class="fest-note">${activity.hint}</div>
      <div aria-live="polite" class="fest-goal ${festival.season}">${festival.season === 'spring' ? goal.split('　').map(icon => '<span>' + icon + '</span>').join('') : goal}</div>
      <div class="fest-tiles ${festival.season}">${tiles.map((tile,i) =>
        `<button type="button" data-tile="${i}" aria-pressed="${tile.selected}" ${tile.locked ? 'disabled' : ''}>${tile.label}</button>`).join('')}</div>
      <div class="fest-note">${earned ? 'Main ulang tanpa bonus' : 'Hadiah cap · +2 reputasi · +3 kepuasan'} · Tanpa batas waktu</div>`;
  }
  root.onclick = event => {
    const btn = (event.target as Element).closest('button');
    if (!btn || !root.contains(btn)) return;
    if (btn.hasAttribute('data-finish')) { host.closeModal(); return; }
    if (btn.dataset.tile === undefined || board.view().done) return;
    board.tap(Number(btn.dataset.tile));
    sfx.playClick();
    draw();
  };
  draw();
}
