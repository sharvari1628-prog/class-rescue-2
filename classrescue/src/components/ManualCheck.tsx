import { useState } from 'react';
import { audit } from '../solver';
import { ROOMS, TEACHERS, periodLabel, roomLabel, type State } from '../types';
import { Pill } from './Pill';

/** Lets the coordinator try a hand-picked change. The same audit blocks anything invalid. */
export function ManualCheck({ state, onApply }: { state: State; onApply: (next: State) => void }) {
  const [id, setId] = useState('b11');
  const lecture = state.lectures.find(l => l.id === id)!;
  const [teacher, setTeacher] = useState('Kulkarni');
  const [room, setRoom] = useState('302');
  const [errors, setErrors] = useState<string[] | null>(null);

  const attempt = () => {
    const next: State = { ...state, step: state.step + 1, lectures: state.lectures.map(l => (l.id === id ? { ...l, teacher, room, status: 'repaired', repairedAtStep: state.step + 1 } : l)) };
    const found = teacher === lecture.teacher && room === lecture.room ? ['Nothing changes: pick a different teacher or room'] : audit(next, state);
    setErrors(found);
    if (!found.length) onApply(next);
  };
  const select = 'rounded-md border border-slate-300 bg-white px-2 py-1 text-xs';

  return (
    <details className="panel p-4">
      <summary className="cursor-pointer text-sm font-bold">Manual change (checked before it is applied)</summary>
      <div className="mt-2 flex flex-wrap gap-2">
        <select aria-label="Lecture" className={select} value={id} onChange={e => { setId(e.target.value); setErrors(null); }}>
          {state.lectures.map(l => <option key={l.id} value={l.id}>{l.cls} {l.subject} {periodLabel(l.period)}</option>)}
        </select>
        <select aria-label="Teacher" className={select} value={teacher} onChange={e => setTeacher(e.target.value)}>{TEACHERS.map(t => <option key={t}>{t}</option>)}</select>
        <select aria-label="Room" className={select} value={room} onChange={e => setRoom(e.target.value)}>{ROOMS.map(r => <option key={r} value={r}>{roomLabel(r)}</option>)}</select>
        <button className="rounded-md bg-ink px-3 py-1 text-xs font-semibold text-white" onClick={attempt}>Try change</button>
      </div>
      {errors && (errors.length
        ? <div className="mt-2 rounded-lg border border-fuchsia-300 bg-fuchsia-50 p-2 text-xs"><Pill kind="Clash Blocked" /> Not applied to {lecture.cls} {lecture.subject}:
            <ul className="ml-4 list-disc">{errors.map(e => <li key={e}>{e}</li>)}</ul></div>
        : <p className="mt-2 text-xs text-emerald-700">Applied. 0 clashes.</p>)}
    </details>
  );
}
