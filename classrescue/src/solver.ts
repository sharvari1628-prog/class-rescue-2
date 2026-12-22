/** Deterministic constraint solver. No language parsing in this file, no randomness. */
import { FREE, sampleState } from './data';
import { PERIODS, ROOMS, TEACHERS, isLabRoom, isLabSubject, periodLabel, roomLabel } from './types';
import type { Block, Kind, Lecture, Override, Period, State } from './types';

export const isBlocked = (s: State, kind: Kind, name: string, p: Period) =>
  s.blocks.some(b => b.kind === kind && b.name === name && b.periods.includes(p));
export const isOverride = (s: State, kind: Kind, name: string, p: Period) =>
  s.overrides.some(o => o.kind === kind && o.name === name && o.period === p);
export const isListedFree = (kind: Kind, name: string, p: Period) => !!FREE[kind][name]?.includes(p);
const holder = (lectures: Lecture[], kind: Kind, name: string, p: Period, exceptId: string) =>
  lectures.find(l => l.id !== exceptId && l.period === p && (kind === 'faculty' ? l.teacher : l.room) === name);

/** Why a resource can NOT be newly assigned in a period (null = it can). */
function whyNot(s: State, lectures: Lecture[], kind: Kind, name: string, p: Period, lectureId: string): string | null {
  if (isBlocked(s, kind, name, p)) return 'reported unavailable';
  const h = holder(lectures, kind, name, p, lectureId);
  if (h) return `already with ${h.cls} (${h.subject})`;
  if (!isListedFree(kind, name, p) && !isOverride(s, kind, name, p)) return 'not listed as free';
  return null;
}

/** Zero-clash audit. `prev` lets it check that every newly assigned resource was allowed. */
export function audit(next: State, prev?: State): string[] {
  const errors: string[] = [];
  const seen = new Map<string, Lecture>();
  for (const l of next.lectures) {
    for (const [label, key] of [['Teacher', l.teacher], ['Class', l.cls], ['Room', l.room]]) {
      const k = `${label}|${key}|${l.period}`;
      const other = seen.get(k);
      if (other) errors.push(`${label} ${key} is double-booked at ${periodLabel(l.period)} (${other.cls} and ${l.cls})`);
      seen.set(k, l);
    }
    if (isLabSubject(l.subject) && !isLabRoom(l.room))
      errors.push(`${l.cls} ${l.subject} needs a lab, not ${roomLabel(l.room)}`);
    if (l.status === 'unfixable') continue;
    if (isBlocked(next, 'faculty', l.teacher, l.period)) errors.push(`${l.teacher} is unavailable at ${periodLabel(l.period)}`);
    if (isBlocked(next, 'room', l.room, l.period)) errors.push(`${roomLabel(l.room)} is unavailable at ${periodLabel(l.period)}`);
    const before = prev?.lectures.find(x => x.id === l.id);
    if (!before) continue;
    const moved = before.period !== l.period;
    for (const [kind, name, old] of [['faculty', l.teacher, before.teacher], ['room', l.room, before.room]] as const) {
      if ((moved || name !== old) && !isListedFree(kind, name, l.period) && !isOverride(next, kind, name, l.period))
        errors.push(`${name} is not free at ${periodLabel(l.period)}`);
    }
  }
  return errors;
}

export interface Change {
  lectureId: string;
  outcome: 'reassigned' | 'repaired-again' | 'unfixable' | 'rescheduled';
  before: Lecture;
  after: Lecture;
  problem: string;
  reasons: string[];
  rejected: string[];
}
export interface Suggestion { lectureId: string; text: string; after: Lecture }
export interface Proposal {
  next: State;
  changes: Change[];
  stillValid: Lecture[];
  suggestions: Suggestion[];
  violations: string[];
}

interface Candidate { value: string; cost: number; reason: string }

function candidates(s: State, lectures: Lecture[], l: Lecture, kind: Kind, rejected: string[]): Candidate[] {
  const current = kind === 'faculty' ? l.teacher : l.room;
  if (!isBlocked(s, kind, current, l.period) && !holder(lectures, kind, current, l.period, l.id))
    return [{ value: current, cost: 0, reason: '' }]; // keep what is not broken

  const pool: readonly string[] = kind === 'faculty' ? TEACHERS : ROOMS;
  const out: Candidate[] = [];
  pool.forEach((name, order) => {
    if (name === current) return;
    const label = kind === 'faculty' ? name : roomLabel(name);
    if (kind === 'room' && isLabSubject(l.subject) && !isLabRoom(name)) {
      rejected.push(`${label}: ordinary classroom, this is a lab session`);
      return;
    }
    const no = whyNot(s, lectures, kind, name, l.period, l.id);
    if (no) { rejected.push(`${label}: ${no}`); return; }
    const override = !isListedFree(kind, name, l.period);
    const freeText = override
      ? `marked free by your override for ${periodLabel(l.period)}`
      : `listed free at ${periodLabel(l.period)}`;
    const load = lectures.filter(x => x.id !== l.id && (kind === 'faculty' ? x.teacher : x.room) === name).length;
    const typeMismatch = kind === 'room' && !isLabSubject(l.subject) && isLabRoom(name);
    const typeText = kind !== 'room' ? '' : isLabSubject(l.subject) ? ', lab-to-lab match' : typeMismatch ? ', a lab used for theory because it ranks after classrooms' : ', classroom-to-classroom match';
    const loadText = kind === 'faculty' ? `, ${load === 0 ? 'no other lecture today' : `${load} other lecture(s) today`}` : '';
    out.push({
      value: name,
      cost: (override ? 1000 : 0) + (typeMismatch ? 100 : 0) + load * 10 + order / 10,
      reason: `${label} is ${freeText}${typeText}${loadText}.`,
    });
  });
  return out.sort((a, b) => a.cost - b.cost);
}

interface Option { teacher: Candidate; room: Candidate }

/** Exhaustive search over all broken lectures of one period: most lectures fixed, then lowest cost. */
function solvePeriod(s: State, lectures: Lecture[], broken: Lecture[]) {
  let best: { fixed: number; cost: number; picks: (Option | null)[] } = { fixed: -1, cost: Infinity, picks: [] };
  const search = (i: number, work: Lecture[], picks: (Option | null)[], fixed: number, cost: number) => {
    if (i === broken.length) {
      if (fixed > best.fixed || (fixed === best.fixed && cost < best.cost)) best = { fixed, cost, picks };
      return;
    }
    const l = broken[i];
    const teachers = candidates(s, work, l, 'faculty', []);
    const rooms = candidates(s, work, l, 'room', []);
    for (const teacher of teachers)
      for (const room of rooms) {
        const updated = work.map(x => (x.id === l.id ? { ...x, teacher: teacher.value, room: room.value } : x));
        search(i + 1, updated, [...picks, { teacher, room }], fixed + 1, cost + teacher.cost + room.cost);
      }
    search(i + 1, work, [...picks, null], fixed, cost);
  };
  search(0, lectures, [], 0, 0);
  return best.picks;
}

const isBroken = (s: State, l: Lecture) =>
  isBlocked(s, 'faculty', l.teacher, l.period) || isBlocked(s, 'room', l.room, l.period);

const problemText = (s: State, l: Lecture) =>
  [isBlocked(s, 'faculty', l.teacher, l.period) && `${l.teacher} is unavailable`,
   isBlocked(s, 'room', l.room, l.period) && `${roomLabel(l.room)} is unavailable`].filter(Boolean).join(' and ');

/** Optional move of an unfixable lecture to another period. Never applied without the coordinator's approval. */
function reschedule(s: State, lectures: Lecture[], l: Lecture): Suggestion | null {
  const from = PERIODS.indexOf(l.period);
  for (const p of [...PERIODS.slice(from + 1), ...PERIODS.slice(0, from)]) {
    if (lectures.some(x => x.id !== l.id && x.cls === l.cls && x.period === p)) continue;
    const usable = (kind: Kind, name: string) => whyNot(s, lectures, kind, name, p, l.id) === null;
    const teacher = [l.teacher, ...TEACHERS].find(t => usable('faculty', t));
    const fits = ROOMS.filter(r => (isLabSubject(l.subject) ? isLabRoom(r) : true));
    const room = [...(fits.includes(l.room as never) ? [l.room] : []), ...fits].find(r => usable('room', r));
    // Only suggest keeping the original teacher when possible.
    if (!teacher || !room) continue;
    return {
      lectureId: l.id,
      after: { ...l, period: p, teacher, room, status: 'repaired' },
      text: `Move ${l.cls} ${l.subject} to ${periodLabel(p)} in ${roomLabel(room)} with ${teacher}. The class has no lecture then, and both teacher and room are free.`,
    };
  }
  return null;
}

/** Apply a new disruption (or none, to retry after an override) on top of the CURRENT state. */
export function propose(current: State, newBlocks: Block[]): Proposal {
  const s: State = { ...current, blocks: [...current.blocks, ...newBlocks], step: current.step + 1 };
  let lectures = current.lectures.map(l => ({ ...l }));
  const changes: Change[] = [];

  for (const p of PERIODS) {
    const broken = lectures.filter(l => l.period === p && isBroken(s, l));
    if (!broken.length) continue;
    const picks = solvePeriod(s, lectures, broken);
    broken.forEach((l, i) => {
      const pick = picks[i];
      const before = current.lectures.find(x => x.id === l.id)!;
      const rejected: string[] = [];
      candidates(s, lectures, l, 'faculty', rejected);
      candidates(s, lectures, l, 'room', rejected);
      const problem = problemText(s, l);
      let after: Lecture;
      if (pick) {
        after = { ...l, teacher: pick.teacher.value, room: pick.room.value, status: 'repaired', repairedAtStep: s.step };
      } else {
        after = { ...l, status: 'unfixable' };
      }
      lectures = lectures.map(x => (x.id === l.id ? after : x));
      changes.push({
        lectureId: l.id, before, after, problem, rejected,
        outcome: !pick ? 'unfixable' : before.status === 'repaired' ? 'repaired-again' : 'reassigned',
        reasons: pick
          ? [pick.teacher.reason, pick.room.reason].filter(Boolean)
          : [`No valid ${isBlocked(s, 'room', l.room, p) ? (isLabSubject(l.subject) ? 'lab' : 'room') : 'teacher'} is free at ${periodLabel(p)}.`],
      });
    });
  }
  // An unfixable lecture whose resources are free again (e.g. override) returns to the timetable.
  lectures = lectures.map(l => (l.status === 'unfixable' && !isBroken(s, l) ? { ...l, status: 'scheduled' } : l));

  const next = { ...s, lectures };
  const suggestions = lectures
    .filter(l => l.status === 'unfixable')
    .map(l => reschedule(next, lectures, l))
    .filter((x): x is Suggestion => x !== null);
  const changed = new Set(changes.map(c => c.lectureId));
  return {
    next, changes, suggestions,
    stillValid: lectures.filter(l => l.status === 'repaired' && !changed.has(l.id)),
    violations: audit(next, current),
  };
}

/** Apply an approved reschedule suggestion. */
export function proposeReschedule(current: State, sug: Suggestion): Proposal {
  const step = current.step + 1;
  const before = current.lectures.find(l => l.id === sug.lectureId)!;
  const after = { ...sug.after, repairedAtStep: step };
  const next = { ...current, step, lectures: current.lectures.map(l => (l.id === sug.lectureId ? after : l)) };
  return {
    next, suggestions: [],
    changes: [{ lectureId: sug.lectureId, before, after, outcome: 'rescheduled', problem: 'Approved reschedule', reasons: [sug.text], rejected: [] }],
    stillValid: next.lectures.filter(l => l.status === 'repaired' && l.id !== sug.lectureId),
    violations: audit(next, current),
  };
}

export function notice(changes: Change[]): string {
  if (!changes.length) return '';
  const lines = changes.map(({ before: b, after: a, outcome }) => {
    const head = `• ${a.cls} ${a.subject} (${periodLabel(b.period)})`;
    if (outcome === 'unfixable') return `${head}: cannot be held as planned. No replacement available; update to follow.`;
    const parts: string[] = [];
    if (a.period !== b.period) parts.push(`moved to ${periodLabel(a.period)}`);
    if (a.teacher !== b.teacher) parts.push(`new teacher: ${a.teacher}`);
    if (a.room !== b.room) parts.push(`new room: ${roomLabel(a.room)}`);
    return `${head}: ${parts.join(', ')} (${a.teacher}, ${roomLabel(a.room)})`;
  });
  return ['📢 Timetable update for today', ...lines].join('\n');
}

// ---------- self-checks (run in the browser debug drawer and in `npm test`) ----------
export interface Check { name: string; ok: boolean }

export function selfChecks(): Check[] {
  const all = [...PERIODS];
  const faculty = (name: string, periods: Period[] = all): Block => ({ kind: 'faculty', name, periods });
  const room = (name: string, periods: Period[] = all): Block => ({ kind: 'room', name, periods });
  const get = (s: State, id: string) => s.lectures.find(l => l.id === id)!;
  const checks: Check[] = [];
  const check = (name: string, ok: boolean) => checks.push({ name, ok });

  const s0 = sampleState();
  check('Sample timetable has 0 clashes', audit(s0).length === 0);

  const p1 = propose(s0, [faculty('Patil', ['11-12', '12-1'])]);
  check('Patil on leave after 11: SY-B DSA goes to Deshmukh', get(p1.next, 'b11').teacher === 'Deshmukh');
  check('Patil on leave after 11: 10–11 class untouched', get(p1.next, 'a10').teacher === 'Patil' && p1.changes.length === 1);

  const p2 = propose(p1.next, [room('Lab 2')]);
  check('Chain, Lab 2 down: no lab free at 11–12, so DBMS Lab is unfixable', get(p2.next, 'a11').status === 'unfixable');
  check('Chain, Lab 2 down: earlier Patil fix is preserved', p2.stillValid.some(l => l.id === 'b11' && l.teacher === 'Deshmukh'));
  check('Lab session is never moved to a classroom', get(p2.next, 'a11').room === 'Lab 2');
  check('Reschedule to 12–1 in Lab 1 is offered, not applied', p2.suggestions[0]?.after.room === 'Lab 1' && get(p2.next, 'a11').period === '11-12');
  check('Approved reschedule passes the audit', proposeReschedule(p2.next, p2.suggestions[0]).violations.length === 0);

  const p3 = propose(p1.next, [faculty('Deshmukh')]);
  check('Broken earlier fix is flagged and repaired with Joshi', p3.changes[0]?.outcome === 'repaired-again' && get(p3.next, 'b11').teacher === 'Joshi');

  const p4 = propose(p3.next, [faculty('Joshi')]);
  check('No teacher left at 11–12: SY-B DSA is unfixable, nobody invented', get(p4.next, 'b11').status === 'unfixable');
  check('Same event: 12–1 Maths still goes to Kulkarni, who is free then', get(p4.next, 'b12').teacher === 'Kulkarni');

  const bad: State = { ...s0, lectures: s0.lectures.map(l => (l.id === 'b11' ? { ...l, teacher: 'Kulkarni' } : l)) };
  check('Audit blocks a double-booked teacher', audit(bad, s0).some(e => e.includes('double-booked')));
  const badRoom: State = { ...s0, lectures: s0.lectures.map(l => (l.id === 'b11' ? { ...l, room: 'Lab 2' } : l)) };
  check('Audit blocks a double-booked room', audit(badRoom, s0).some(e => e.includes('Room Lab 2')));
  const badClass: State = { ...s0, lectures: s0.lectures.map(l => (l.id === 'b12' ? { ...l, period: '11-12' as Period } : l)) };
  check('Audit blocks two lectures for one class', audit(badClass, s0).some(e => e.startsWith('Class SY-B')));

  const ov: Override = { kind: 'room', name: '301', period: '11-12' };
  const p5 = propose({ ...s0, overrides: [ov] }, [room('302'), room('303')]);
  check('Override frees Room 301 and the solver uses it', get(p5.next, 'b11').room === '301' && p5.violations.length === 0);
  const p6 = propose(s0, [room('302'), room('303')]);
  check('Without override, Room 301 is not treated as free', get(p6.next, 'b11').status === 'unfixable');

  return checks;
}
