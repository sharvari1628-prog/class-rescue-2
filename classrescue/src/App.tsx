import { useMemo, useState } from 'react';
import { understand } from './aiParser';
import { CopyNotice, ProposalView } from './components/ProposalView';
import { ManualCheck } from './components/ManualCheck';
import { Resources } from './components/Resources';
import { RoomStrip } from './components/RoomStrip';
import { Timetable } from './components/Timetable';
import { sampleState } from './data';
import { parse, parserChecks, type Draft, type ParseResult } from './parser';
import { audit, isOverride, notice, propose, proposeReschedule, selfChecks, type Proposal } from './solver';
import type { Kind, Period, State } from './types';

const CHIPS = ['Patil sir is on leave after 11', 'Lab 2 PCs are down today', 'someone is absent', 'Deshmukh ma\'am is absent today'];

interface Entry { title: string; lines: string[]; notice: string; prev: State }
interface Pending { proposal: Proposal; title: string }
type Question = Extract<ParseResult, { type: 'clarify' }>;

export default function App() {
  const [state, setState] = useState(sampleState);
  const [history, setHistory] = useState<Entry[]>([]);
  const [pending, setPending] = useState<Pending | null>(null);
  const [question, setQuestion] = useState<Question | null>(null);
  const [confirm, setConfirm] = useState<Extract<ParseResult, { type: 'ok' }> | null>(null);
  const [text, setText] = useState('');
  const [via, setVia] = useState<'rules' | 'ai' | null>(null);
  const [busy, setBusy] = useState(false);
  const checks = useMemo(() => [...selfChecks(), ...parserChecks()], []);
  const clashes = audit(state).length;
  const unfixable = state.lectures.filter(l => l.status === 'unfixable');

  const run = (r: Extract<ParseResult, { type: 'ok' }>) => {
    setPending({ proposal: propose(state, r.blocks), title: r.summary });
    setConfirm(null);
  };

  const handle = (r: ParseResult, wasClarifying: boolean) => {
    setPending(null); setConfirm(null);
    if (r.type === 'clarify') return setQuestion(r);
    setQuestion(null);
    if (wasClarifying) setConfirm(r); else run(r);
  };

  const submit = async (input: string) => {
    if (!input.trim() || busy) return;
    setBusy(true); setText(input);
    const draft: Draft | undefined = question?.draft;
    // A full new sentence replaces an open question; a short reply answers it.
    const fresh = parse(input);
    const useDraft = draft && !(fresh.type === 'ok');
    const { result, via } = await understand(input, useDraft ? draft : undefined);
    setVia(via); handle(result, !!useDraft); setBusy(false);
  };

  const answer = (option: string) => {
    if (!question) return;
    handle(parse(option, question.draft), true);
  };

  const commit = (next: State, title: string, lines: string[], note: string) => {
    setHistory(h => [...h, { title, lines, notice: note, prev: state }]);
    setState(next); setPending(null); setText('');
  };

  const apply = () => {
    if (!pending || pending.proposal.violations.length) return;
    const { next, changes } = pending.proposal;
    commit(next, pending.title, changes.length
      ? changes.map(c => c.outcome === 'unfixable' ? `${c.after.cls} ${c.after.subject}: unfixable` : `${c.after.cls} ${c.after.subject}: ${c.before.teacher}/${c.before.room} → ${c.after.teacher}/${c.after.room}${c.before.period !== c.after.period ? ` at ${c.after.period}` : ''}`)
      : ['No class affected'], notice(changes));
  };

  const clearTransient = () => { setPending(null); setQuestion(null); setConfirm(null); setText(''); setVia(null); };
  const undo = () => { const last = history.at(-1); if (last) { setState(last.prev); setHistory(history.slice(0, -1)); clearTransient(); } };
  const reset = () => { setState(sampleState()); setHistory([]); clearTransient(); };

  const toggle = (kind: Kind, name: string, period: Period) => {
    setPending(null);
    setState(s => ({ ...s, overrides: isOverride(s, kind, name, period)
      ? s.overrides.filter(o => !(o.kind === kind && o.name === name && o.period === period))
      : [...s.overrides, { kind, name, period }] }));
  };


  return (
    <div className="min-h-screen text-ink">
      <header className="bg-ink pb-20 text-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-4">
          <div>
            <h1 className="text-2xl font-extrabold tracking-tight">ClassRescue</h1>
            <p className="text-sm text-slate-300">Timetable desk, JSPM's RSCOE</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <span data-testid="audit" className={`rounded-full px-3 py-1.5 text-sm font-bold ${clashes ? 'bg-fuchsia-200 text-fuchsia-900' : 'bg-emerald-300 text-ink'}`}>
              Clash Audit: {clashes} clashes {clashes ? 'found' : 'verified'}
            </span>
            {unfixable.length > 0 && <span className="rounded-full bg-rose-300 px-3 py-1.5 text-sm font-bold text-ink">{unfixable.length} unfixable</span>}
            <button className="btn text-ink" onClick={undo} disabled={!history.length}>Undo Last Disruption</button>
            <button className="btn text-ink" onClick={reset}>Reset to Sample Data</button>
          </div>
        </div>
      </header>

      <main className="mx-auto -mt-16 grid max-w-7xl gap-4 px-4 pb-10 lg:grid-cols-[minmax(0,1fr)_320px]">
        <div className="min-w-0 space-y-4">
          <section className="panel p-4 shadow-xl shadow-ink/10">
            <label htmlFor="report" className="mb-2 block text-lg font-bold">What went wrong today?</label>
            <form onSubmit={e => { e.preventDefault(); submit(text); }} className="flex flex-wrap gap-2">
              <input id="report" aria-label="Describe the disruption" value={text} onChange={e => setText(e.target.value)} placeholder="Patil sir won't be there post 11"
                className="min-w-0 flex-1 basis-60 rounded-xl border-2 border-slate-200 px-4 py-3 text-base focus:border-signal" />
              <button disabled={busy || !text.trim()} className="rounded-xl bg-signal px-6 py-3 font-bold text-white disabled:opacity-50">{busy ? 'Reading…' : 'Find a fix'}</button>
            </form>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-sm text-slate-500">Try</span>
              {CHIPS.map(c => <button key={c} onClick={() => submit(c)} className="rounded-full bg-board px-3 py-1.5 text-sm font-medium hover:bg-indigo-100">{c}</button>)}
              {via && <span className="ml-auto text-xs text-slate-400">Read by {via === 'ai' ? 'AI parser' : 'built-in rules'}</span>}
            </div>
            {question && (
              <div role="alert" className="mt-4 rounded-xl border-l-4 border-signal bg-indigo-50 p-4 text-sm">
                <p className="text-base font-bold">{question.question}</p>
                <div className="mt-3 flex flex-wrap gap-2">
                  {question.options.map(o => <button key={o} onClick={() => answer(o)} className="btn">{o}</button>)}
                  <button onClick={() => setQuestion(null)} className="px-2 text-sm underline">Cancel</button>
                </div>
              </div>
            )}
            {confirm && (
              <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border-l-4 border-signal bg-indigo-50 p-4">
                <span><b>Please confirm:</b> {confirm.summary}</span>
                <span className="flex gap-2">
                  <button className="btn" onClick={() => setConfirm(null)}>Cancel</button>
                  <button className="rounded-lg bg-signal px-4 py-2 text-sm font-bold text-white" onClick={() => run(confirm)}>Confirm</button>
                </span>
              </div>
            )}
          </section>

          {pending
            ? <ProposalView key={pending.title + state.step} title={pending.title} current={state} proposal={pending.proposal} onApply={apply} onDiscard={() => setPending(null)}
                onReschedule={s => setPending({ title: `Reschedule (${pending.title})`, proposal: (() => {
                  // Apply the disruption first, then layer the approved move on top, as one step.
                  const moved = proposeReschedule(pending.proposal.next, s);
                  return { ...moved, next: { ...moved.next, step: pending.proposal.next.step },
                    changes: [...pending.proposal.changes.filter(c => c.lectureId !== s.lectureId), { ...moved.changes[0], before: state.lectures.find(l => l.id === s.lectureId)! }],
                    stillValid: moved.stillValid.filter(l => !pending.proposal.changes.some(c => c.lectureId === l.id)),
                    suggestions: pending.proposal.suggestions.filter(x => x.lectureId !== s.lectureId) };
                })() })} />
            : (
              <>
                <div className="panel">
                  <h2 className="px-5 pt-4 text-lg font-bold">{history.length ? "Today's timetable, updated" : "Today's timetable"}</h2>
                  <div className="p-3"><Timetable lectures={state.lectures} /></div>
                  <RoomStrip state={state} />
                </div>
                {unfixable.length > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border-2 border-rose-400 bg-rose-50 p-4 text-sm">
                    <span><b className="text-rose-800">No solution yet</b> for {unfixable.map(l => `${l.cls} ${l.subject} (${l.period})`).join(', ')}.</span>
                    <button className="btn" onClick={() => setPending({ title: 'Retry unfixable classes', proposal: propose(state, []) })}>Re-run solver</button>
                  </div>
                )}
                {history.at(-1)?.notice && <CopyNotice key={history.length} text={history.at(-1)!.notice} />}
              </>
            )}
          <ManualCheck state={state} onApply={next => {
            const changes = next.lectures.flatMap(after => {
              const before = state.lectures.find(l => l.id === after.id)!;
              return before.teacher === after.teacher && before.room === after.room ? []
                : [{ lectureId: after.id, before, after, outcome: 'reassigned' as const, problem: '', reasons: [], rejected: [] }];
            });
            commit(next, 'Manual change', changes.map(c => `${c.after.cls} ${c.after.subject}: ${c.after.teacher}/${c.after.room}`), notice(changes));
          }} />
        </div>

        <aside className="space-y-4 lg:pt-0">
          <section className="panel p-4 shadow-xl shadow-ink/10">
            <h2 className="mb-3 text-sm font-bold">Disruption history</h2>
            {!history.length && <p className="text-sm text-slate-500">Each change you apply is listed here, so you can trace and undo it.</p>}
            <ol className="space-y-4">
              {history.map((h, i) => (
                <li key={i} className="relative pl-9 text-sm">
                  {i < history.length - 1 && <span className="absolute left-3 top-6 -bottom-4 w-0.5 bg-slate-200" />}
                  <span className="absolute left-0 top-0 flex size-6 items-center justify-center rounded-full bg-signal text-xs font-bold text-white">{i + 1}</span>
                  <b>{h.title}</b>{h.lines.map(l => <div key={l} className="text-slate-500">{l}</div>)}
                </li>
              ))}
            </ol>
          </section>
          <Resources state={state} onToggle={toggle} />
          <details className="rounded-2xl bg-ink p-4 text-slate-100">
            <summary className="cursor-pointer text-sm font-semibold">Debug: self-checks {checks.filter(c => c.ok).length}/{checks.length}</summary>
            <ul className="mt-2 space-y-1 font-mono text-[11px]">{checks.map(c => <li key={c.name} className={c.ok ? 'text-emerald-300' : 'text-rose-300'}>{c.ok ? '✓' : '✗'} {c.name}</li>)}</ul>
            <pre className="mt-2 max-h-48 overflow-auto text-[10px] text-slate-400">{JSON.stringify({ blocks: state.blocks, overrides: state.overrides }, null, 1)}</pre>
          </details>
        </aside>
      </main>
    </div>
  );
}
