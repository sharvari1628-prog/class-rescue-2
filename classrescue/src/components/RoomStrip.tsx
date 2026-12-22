import { isBlocked } from '../solver';
import { PERIODS, ROOMS, periodLabel, roomLabel, type State } from '../types';

/** Which room holds which class, period by period. */
export function RoomStrip({ state }: { state: State }) {
  return (
    <div className="overflow-x-auto border-t border-slate-200 px-4 py-3">
      <h3 className="mb-2 text-sm font-bold">Rooms</h3>
      <div className="grid min-w-[480px] grid-cols-[72px_repeat(3,1fr)] gap-1 text-xs">
        {ROOMS.map(r => [
          <div key={r} className="py-1 font-semibold">{roomLabel(r)}</div>,
          ...PERIODS.map(p => {
            const l = state.lectures.find(x => x.period === p && x.room === r);
            const down = isBlocked(state, 'room', r, p);
            const tone = down ? 'bg-[repeating-linear-gradient(45deg,#fecdd3_0_6px,#ffe4e6_6px_12px)] text-rose-900'
              : l ? 'bg-ink text-white' : 'bg-board text-slate-400';
            return <div key={r + p} title={periodLabel(p)} className={`rounded-md px-2 py-1 font-medium ${tone}`}>{down ? 'Unavailable' : l ? `${l.cls} ${l.subject}` : 'Empty'}</div>;
          }),
        ])}
      </div>
    </div>
  );
}
