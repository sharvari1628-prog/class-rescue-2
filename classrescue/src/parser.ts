/** Natural language -> structured constraints. Knows nothing about solving. */
import { PERIODS, ROOMS, TEACHERS, periodLabel, roomLabel } from './types';
import type { Block, Kind, Period } from './types';

export interface Target { kind: Kind; name: string }
export interface Draft { targets: Target[]; periods: Period[] | null }
export type ParseResult =
  | { type: 'ok'; blocks: Block[]; summary: string }
  | { type: 'clarify'; question: string; options: string[]; draft: Draft };

const START: Record<string, number> = { '10': 10, '11': 11, '12': 12, '1': 13 };
const SLOT: [Period, number, number][] = [['10-11', 10, 11], ['11-12', 11, 12], ['12-1', 12, 13]];
const hour = (h: string, m?: string) => START[h] + (m ? Number(m) / 60 : 0);
const between = (from: number, to: number) => SLOT.filter(([, a, b]) => b > from && a < to).map(s => s[0]);
const T = String.raw`(10|11|12|1)(?:[:.](\d\d))?\s*(?:a\.?m\.?|p\.?m\.?|o'?clock)?(?![\w])`;

export function parseTargets(text: string): Target[] {
  const t = text.toLowerCase();
  const found: Target[] = TEACHERS.filter(n => new RegExp(`\\b${n.toLowerCase()}\\b`).test(t)).map(name => ({ kind: 'faculty', name }));
  for (const name of ROOMS) {
    const re = name.startsWith('Lab') ? new RegExp(`\\blab\\s*-?\\s*${name.slice(-1)}(?!\\d)`) : new RegExp(`(?<![\\d:.])${name}(?![\\d])`);
    if (re.test(t)) found.push({ kind: 'room', name });
  }
  return found;
}

/** null = no time given. */
export function parseTime(text: string): Period[] | null | 'conflict' {
  let t = text.toLowerCase()
    .replace(/\blab\s*-?\s*[12]\b/g, ' ').replace(/\b30[123]\b/g, ' ')
    .replace(/\bnoon\b/g, '12');
  const found: Period[][] = [];
  const take = (re: RegExp, fn: (m: RegExpExecArray) => Period[]) => {
    let m: RegExpExecArray | null;
    while ((m = re.exec(t))) {
      found.push(fn(m));
      t = t.slice(0, m.index) + ' '.repeat(m[0].length) + t.slice(m.index + m[0].length);
      re.lastIndex = 0;
    }
  };
  take(/\b(?:whole|entire|full|all)[\s-]*day\b|\ball\s+periods\b/g, () => [...PERIODS]);
  take(new RegExp(`(?:\\bfrom\\s+|\\bbetween\\s+)?\\b${T}\\s*(?:-|–|to|till|until|and)\\s*${T}`, 'g'), m => between(hour(m[1], m[2]), hour(m[3], m[4])));
  take(new RegExp(`\\b(?:after|post|from|since)\\s+${T}`, 'g'), m => between(hour(m[1], m[2]), 24));
  take(new RegExp(`\\b${T}\\s*(?:onwards?|onward|and after)`, 'g'), m => between(hour(m[1], m[2]), 24));
  take(new RegExp(`\\b(?:before|till|until|up ?to)\\s+${T}`, 'g'), m => between(0, hour(m[1], m[2])));
  take(new RegExp(`(?:\\bat\\s+|\\bfor\\s+the\\s+|\\b)${T}(?:\\s+(?:period|lecture|slot|class))?`, 'g'), m => between(hour(m[1], m[2]), hour(m[1], m[2]) + 0.01));
  take(/\b(first|second|third|last|1st|2nd|3rd)\s+(?:period|lecture|slot)\b/g, m =>
    [PERIODS[{ first: 0, '1st': 0, second: 1, '2nd': 1, third: 2, '3rd': 2, last: 2 }[m[1]]!]]);
  if (!found.length) return /\btoday\b/.test(t) ? [...PERIODS] : null;
  const distinct = new Set(found.map(f => f.join()));
  if (distinct.size > 1 || !found[0].length) return 'conflict';
  return found[0];
}

const CUE = /\b(leave|absent|sick|ill|unwell|down|broken|unavailable|not (?:available|working|coming|usable|free)|won'?t|will not|can'?t|cannot|isn'?t (?:coming|available|working)|out of (?:order|service)|maintenance|repair|occupied|booked|needed|reserved|closed|off|out|missing|fail\w*|crash\w*|no (?:power|internet)|cancel\w*|busy|gone|leaving|left)\b/i;
const NEGATED = /\b(?:not|no longer|isn'?t|never)\s+(?:on\s+leave|absent|sick|down|broken|unavailable|occupied)\b|\b(?:is|are)\s+back\b|\bavailable again\b|\bworking (?:again|now)\b/i;

export const TIME_OPTIONS = ['Whole day', 'From 11', 'From 12', 'Only 10-11', 'Only 11-12', 'Only 12-1'];
const WHO_OPTIONS = [...TEACHERS, ...ROOMS.map(roomLabel)];

export function describe(targets: Target[], periods: Period[]): string {
  const who = targets.map(t => (t.kind === 'faculty' ? t.name : roomLabel(t.name))).join(' and ');
  const when = periods.length === PERIODS.length ? 'the whole day' : periods.map(periodLabel).join(', ');
  return `${who} unavailable for ${when}`;
}

function finish(draft: Draft): ParseResult {
  if (!draft.targets.length)
    return { type: 'clarify', draft, question: 'Who or what is unavailable? Pick a teacher or room.', options: WHO_OPTIONS };
  if (!draft.periods)
    return { type: 'clarify', draft, question: `From when is ${draft.targets.map(t => t.name).join(' and ')} unavailable today?`, options: TIME_OPTIONS };
  return {
    type: 'ok',
    blocks: draft.targets.map(t => ({ ...t, periods: draft.periods! })),
    summary: describe(draft.targets, draft.periods),
  };
}

export function parse(text: string, pending?: Draft): ParseResult {
  const clean = text.trim();
  const empty: Draft = pending ?? { targets: [], periods: null };
  const ask = (question: string, options: string[] = [], draft = empty): ParseResult => ({ type: 'clarify', question, options, draft });

  if (NEGATED.test(clean)) return ask('This sounds like someone or something is available again. Use "Undo Last Disruption" for that, or tell me what is unavailable.');
  if (/\b(tomorrow|yesterday|monday|tuesday|wednesday|thursday|friday|saturday|next week)\b/i.test(clean))
    return ask('I can only change today\'s timetable. What is unavailable today?');
  if (/\s\bor\b\s|\bmaybe\b|\bmight\b|\bprobably\b/i.test(clean))
    return ask('That sounds uncertain. Who or what is definitely unavailable?', WHO_OPTIONS, { targets: [], periods: null });

  const targets = parseTargets(clean);
  const time = parseTime(clean.replace(/^only\s+/i, 'at '));
  const unknown = clean.match(/\b([A-Z][a-z]+)\s+(?:sir|ma'?am|madam|mam)\b|\b(?:prof\.?|dr\.?|mr\.?|mrs\.?|ms\.?)\s+([A-Z][a-z]+)/);
  const unknownName = unknown?.[1] ?? unknown?.[2];
  if (unknownName && !TEACHERS.some(n => n.toLowerCase() === unknownName.toLowerCase()))
    return ask(`I don't see "${unknownName}" in the faculty list. Who do you mean?`, [...TEACHERS], { targets: [], periods: time === 'conflict' ? null : time });
  if (time === 'conflict')
    return ask('I found more than one time, or a time outside 10–1. Send one disruption at a time, or pick the affected periods.', TIME_OPTIONS, { targets: targets.length ? targets : empty.targets, periods: null });

  // A reply to a clarification only has to supply the missing piece.
  if (!pending && !CUE.test(clean))
    return targets.length
      ? ask(`What happened with ${targets.map(t => t.name).join(' and ')}? Say for example "${targets[0].kind === 'faculty' ? targets[0].name + ' sir is on leave from 11' : roomLabel(targets[0].name) + ' is unavailable today'}".`, [], { targets: [], periods: null })
      : ask('I couldn\'t find a disruption there. Who or what is unavailable, and from when?', [], { targets: [], periods: null });

  return finish({ targets: targets.length ? targets : empty.targets, periods: time ?? empty.periods });
}

export function parserChecks() {
  const summary = (s: string) => { const r = parse(s); return r.type === 'ok' ? r.summary : `ASK: ${r.question}`; };
  const same = summary('Patil sir is on leave after 11');
  const rows: [string, boolean][] = [
    ['"on leave after 11" means 11–12 and 12–1', same === 'Patil unavailable for 11–12, 12–1'],
    ['"won\'t be there post 11" parses identically', summary("Patil sir won't be there post 11") === same],
    ['"Lab 2 PCs are down today" is Lab 2, whole day', summary('Lab 2 PCs are down today') === 'Lab 2 unavailable for the whole day'],
    ['"someone is absent" asks who', summary('someone is absent').startsWith('ASK: Who')],
    ['Missing time is asked, not guessed', summary('Joshi sir is absent').startsWith('ASK: From when')],
    ['Unknown teacher is not invented', summary('Sharma sir is on leave today').includes('Sharma')],
    ['"Patil or Joshi" is treated as ambiguous', summary('Patil or Joshi is absent today').startsWith('ASK')],
    ['"Room 303 is booked 11-12" covers one period', summary('Room 303 is booked 11-12') === 'Room 303 unavailable for 11–12'],
    ['"Patil is not on leave" does not create a block', summary('Patil is not on leave today').startsWith('ASK')],
  ];
  const first = parse('someone is absent');
  const second = first.type === 'clarify' ? parse('Joshi', first.draft) : first;
  const third = second.type === 'clarify' ? parse('From 12', second.draft) : second;
  rows.push(['Clarification replies build up one constraint', third.type === 'ok' && third.summary === 'Joshi unavailable for 12–1']);
  return rows.map(([name, ok]) => ({ name, ok }));
}
