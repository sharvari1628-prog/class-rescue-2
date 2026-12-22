import { isBlocked, isListedFree, isOverride } from '../solver';
import { PERIODS, ROOMS, TEACHERS, periodLabel, roomLabel, type Kind, type Period, type State } from '../types';

export function Resources({ state, onToggle }: { state: State; onToggle: (kind: Kind, name: string, p: Period) => void }) {
  const rows: [Kind, string][] = [...TEACHERS.map(n => ['faculty', n] as [Kind, string]), ...ROOMS.map(n => ['room', n] as [Kind, string])];
  return (
    <details className="panel p-4">
      <summary className="cursor-pointer text-sm font-bold">Availability and coordinator overrides</summary>
      <p className="my-2 text-xs text-slate-500">Click a “busy” slot to override it as free. Click again to remove the override.</p>
      <table className="w-full text-center text-xs">
        <thead><tr><th className="text-left">Resource</th>{PERIODS.map(p => <th key={p}>{periodLabel(p)}</th>)}</tr></thead>
        <tbody>
          {rows.map(([kind, name]) => (
            <tr key={name} className="border-t border-slate-100">
              <th className="py-1 text-left font-medium">{kind === 'room' ? roomLabel(name) : name}</th>
              {PERIODS.map(p => {
                const teaching = state.lectures.find(l => l.period === p && l.status !== 'unfixable' && (kind === 'faculty' ? l.teacher : l.room) === name);
                const blocked = isBlocked(state, kind, name, p);
                const over = isOverride(state, kind, name, p);
                const free = isListedFree(kind, name, p);
                const label = blocked ? 'unavailable' : teaching ? teaching.cls : over ? 'override' : free ? 'free' : 'busy';
                const tone = blocked ? 'bg-rose-100 text-rose-800' : teaching ? 'bg-slate-200' : over ? 'bg-violet-200 text-violet-900' : free ? 'bg-emerald-100 text-emerald-800' : 'bg-slate-50 text-slate-500';
                return (
                  <td key={p} className="p-0.5">
                    <button className={`w-full rounded px-1 py-1 ${tone} disabled:cursor-default`} disabled={blocked || !!teaching || free}
                      aria-label={`${name} ${p}: ${label}`} onClick={() => onToggle(kind, name, p)}>{label}</button>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </details>
  );
}
