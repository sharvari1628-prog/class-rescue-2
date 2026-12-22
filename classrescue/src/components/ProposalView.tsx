import { useState } from 'react';
import { notice, type Proposal, type Suggestion } from '../solver';
import { periodLabel, roomLabel, type State } from '../types';
import { Pill } from './Pill';
import { Timetable } from './Timetable';

export function CopyNotice({ text }: { text: string }) {
  const [copied, setCopied] = useState<'no' | 'yes' | 'failed'>('no');
  const copy = async () => {
    try { await navigator.clipboard.writeText(text); setCopied('yes'); }
    catch { setCopied('failed'); }
  };
  return (
    <div className="panel p-4">
      <div className="mb-3 flex items-center justify-between">
        <h3 className="text-sm font-bold">Notice for the class group</h3>
        <button onClick={copy} className="rounded-lg bg-signal px-4 py-2 text-sm font-semibold text-white">{copied === 'yes' ? 'Copied ✓' : 'Copy notice'}</button>
      </div>
      <pre className="whitespace-pre-wrap max-w-lg rounded-2xl rounded-tl-sm bg-[#dcf4e3] p-3 font-sans text-sm leading-relaxed">{text}</pre>
      {copied === 'failed' && <p className="text-xs text-rose-700">Copy was blocked. Select the text above and copy it.</p>}
    </div>
  );
}

interface Props {
  current: State; proposal: Proposal; title: string;
  onApply: () => void; onDiscard: () => void; onReschedule: (s: Suggestion) => void;
}

export function ProposalView({ current, proposal, title, onApply, onDiscard, onReschedule }: Props) {
  const [showBefore, setShowBefore] = useState(false);
  const { changes, next, violations, stillValid, suggestions } = proposal;
  const affected = new Set(changes.filter(c => c.outcome !== 'rescheduled').map(c => c.lectureId));
  const unfixable = next.lectures.filter(l => l.status === 'unfixable');
  const broken = changes.filter(c => c.before.status === 'repaired' && c.outcome !== 'rescheduled');

  return (
    <section className="space-y-3" aria-live="polite">
      <div className="sticky top-2 z-10 flex flex-wrap items-center justify-between gap-3 rounded-2xl bg-ink p-4 text-white shadow-lg">
        <div>
          <h2 className="text-lg font-bold">{title}</h2>
          <p className="text-sm text-slate-300">
            {changes.length} {changes.length === 1 ? 'class' : 'classes'} affected, {unfixable.length} without a solution. Nothing changes until you apply.
          </p>
        </div>
        <div className="flex gap-2">
          <button onClick={onDiscard} className="rounded-lg border border-white/30 px-3 py-2 text-sm font-semibold">Discard</button>
          <button onClick={onApply} disabled={violations.length > 0} className="rounded-lg bg-emerald-400 px-4 py-2 text-sm font-bold text-ink disabled:bg-slate-500">Apply to timetable</button>
        </div>
      </div>

      {violations.length > 0 && (
        <div className="rounded-xl border border-fuchsia-300 bg-fuchsia-50 p-3 text-sm"><Pill kind="Clash Blocked" /> {violations.join('; ')}</div>
      )}
      {broken.map(c => (
        <div key={c.lectureId} className="rounded-xl border border-amber-400 bg-amber-50 p-3 text-sm">
          ⚠ <b>Earlier fix broken:</b> the step {c.before.repairedAtStep} fix for {c.before.cls} {c.before.subject} ({c.before.teacher}, {roomLabel(c.before.room)}) no longer works.
          {c.outcome === 'unfixable' ? ' It could not be repaired.' : ' It has been re-repaired below.'}
        </div>
      ))}
      {unfixable.length > 0 && (
        <div className="rounded-xl border-2 border-rose-400 bg-rose-50 p-3 text-sm">
          <b className="text-rose-800">No solution</b> for {unfixable.map(l => `${l.cls} ${l.subject} (${periodLabel(l.period)})`).join(', ')}.
          {suggestions.map(s => (
            <div key={s.lectureId} className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-lg bg-white p-2">
              <span><b>Optional, needs your approval:</b> {s.text}</span>
              <button onClick={() => onReschedule(s)} className="rounded-md border border-slate-800 px-3 py-1 text-xs font-semibold">Preview reschedule</button>
            </div>
          ))}
        </div>
      )}

      <div className="panel p-3">
        <div className="flex flex-wrap items-center justify-between gap-2 px-2">
          <h3 className="text-sm font-bold">{showBefore ? 'Current timetable' : 'Updated timetable'}</h3>
          <div role="group" aria-label="Compare" className="flex rounded-lg bg-board p-1 text-sm font-semibold">
            {[true, false].map(v => (
              <button key={String(v)} aria-pressed={showBefore === v} onClick={() => setShowBefore(v)}
                className={`rounded-md px-3 py-1 ${showBefore === v ? 'bg-white shadow-sm' : 'text-slate-500'}`}>{v ? 'Before' : 'After'}</button>
            ))}
          </div>
        </div>
        {showBefore
          ? <Timetable lectures={current.lectures} affected={affected} />
          : <Timetable lectures={next.lectures} compareTo={current.lectures} />}
      </div>

      <div className="panel p-4">
        <h3 className="mb-2 text-sm font-bold">Affected classes ({changes.length})</h3>
        {!changes.length && <p className="text-sm text-slate-600">No class is affected. Applying this records the unavailability so the solver will not use it later.</p>}
        <ul className="space-y-2">
          {changes.map(c => (
            <li key={c.lectureId} className="rounded-xl bg-board p-3 text-sm">
              <div className="flex flex-wrap items-center gap-2">
                <Pill kind={c.outcome === 'unfixable' ? 'Unfixable' : c.outcome === 'repaired-again' ? 'Repaired' : 'Reassigned'} />
                <b>{c.before.cls} {c.before.subject}, {periodLabel(c.before.period)}</b>
                <span className="text-slate-500">{c.problem}</span>
              </div>
              {c.outcome !== 'unfixable' && <div className="mt-1">→ <b>{c.after.teacher}</b>, <b>{roomLabel(c.after.room)}</b>, {periodLabel(c.after.period)}</div>}
              {c.reasons.map(r => <div key={r} className="text-slate-600">{r}</div>)}
              {c.outcome !== 'unfixable' && c.before.teacher !== c.after.teacher && <div className="text-xs text-slate-500">Subject expertise is not in the data; confirm the teacher can take {c.after.subject}.</div>}
              {c.rejected.length > 0 && <details className="text-xs text-slate-500"><summary className="cursor-pointer">Why not the others?</summary><ul className="ml-4 list-disc">{c.rejected.map(r => <li key={r}>{r}</li>)}</ul></details>}
            </li>
          ))}
        </ul>
        {stillValid.length > 0 && <p className="mt-2 text-xs text-sky-700">✓ Earlier fixes still valid: {stillValid.map(l => `${l.cls} ${l.subject} (${l.teacher}, ${roomLabel(l.room)})`).join('; ')}</p>}
      </div>

      {changes.length > 0 && <CopyNotice text={notice(changes)} />}
    </section>
  );
}
