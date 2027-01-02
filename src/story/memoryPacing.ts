import type { GameState } from '../types.ts';
import { getIntroMemory, type IntroMemoryId } from './introNarrative.ts';

type Zone = 'kos' | 'left_lot' | 'market';

// All unlocks live in the journal. Only show a reminder while it still fits the scene.
export class MemoryPacing {
  private sessions = new WeakMap<GameState, { pending: IntroMemoryId[]; day: number; next: number }>();

  add(st: GameState, ids: IntroMemoryId[]) {
    if (!ids.length) return;
    const session = this.sessions.get(st) ?? { pending: [], day: st.day, next: 0 };
    if (session.day !== st.day) session.pending = [];
    session.day = st.day;
    session.pending.push(...ids);
    this.sessions.set(st, session);
  }

  take(st: GameState, now: number, zone: Zone) {
    const session = this.sessions.get(st);
    if (!session?.pending.length || session.day !== st.day || now < session.next) return;
    const index = session.pending.findIndex(id => {
      if (id === 'pasar') return zone === 'market';
      if (id === 'danau' || id === 'kebun') return zone === 'left_lot';
      return zone === 'kos';
    });
    if (index < 0) return;
    const [id] = session.pending.splice(index, 1);
    session.next = now + 12;
    return getIntroMemory(id, st).text;
  }
}
