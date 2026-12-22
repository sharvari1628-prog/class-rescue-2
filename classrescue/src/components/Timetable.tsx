import { CLASSES, PERIODS, periodLabel, roomLabel, type ClassName, type Lecture, type Period } from '../types';
import { Pill } from './Pill';

interface Props { lectures: Lecture[]; compareTo?: Lecture[]; affected?: Set<string> }

function Cell({ lecture, before, movedTo, affected }: { lecture?: Lecture; before?: Lecture; movedTo?: Period; affected?: boolean }) {
  if (!lecture)
    return (
      <div className="flex h-full min-h-28 items-center justify-center rounded-xl border border-dashed border-slate-300 p-2 text-center text-xs text-slate-400">
        {movedTo ? `Moved to ${periodLabel(movedTo)}` : 'No lecture'}
      </div>
    );

  const diff = !!before && (before.teacher !== lecture.teacher || before.room !== lecture.room || before.period !== lecture.period);
  const bad = lecture.status === 'unfixable';
  const tone = bad ? 'border-rose-500 bg-rose-50' : affected ? 'border-amber-500 bg-amber-50'
    : diff ? 'changed border-emerald-600 bg-emerald-50'
    : lecture.status === 'repaired' ? 'border-sky-600 bg-sky-50' : 'border-ink bg-white';
  const value = (now: string, old: string | undefined, fmt: (x: string) => string) =>
    old && old !== now
      ? <><s className="text-slate-400">{fmt(old)}</s> <mark className="rounded bg-emerald-200 px-1 font-bold">{fmt(now)}</mark></>
      : <span>{fmt(now)}</span>;

  return (
    <div className={`flex h-full min-h-28 flex-col gap-1 rounded-xl border border-l-4 p-3 ${tone}`}>
      <div className="text-base font-bold leading-tight">{lecture.subject}</div>
      <div className="text-sm font-medium">{value(lecture.teacher, before?.teacher, x => x)}</div>
      <div className="text-sm text-slate-600">{value(lecture.room, before?.room, roomLabel)}</div>
      <div className="mt-auto flex flex-wrap gap-1 pt-1">
        {affected && <Pill kind="Affected" />}
        {bad ? <Pill kind="Unfixable" /> : diff ? <Pill kind="Reassigned" /> : lecture.status === 'repaired' && <Pill kind="Repaired" />}
      </div>
    </div>
  );
}

/** Time runs left to right, one row per class. */
export function Timetable({ lectures, compareTo, affected }: Props) {
  const at = (list: Lecture[] | undefined, cls: ClassName, p: Period) => list?.find(l => l.cls === cls && l.period === p);
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[520px] table-fixed border-separate border-spacing-2 text-left">
        <thead>
          <tr>
            <th className="w-14"><span className="sr-only">Class</span></th>
            {PERIODS.map(p => <th key={p} className="border-b-2 border-ink pb-1 text-sm font-bold tabular-nums">{periodLabel(p)}</th>)}
          </tr>
        </thead>
        <tbody>
          {CLASSES.map(cls => (
            <tr key={cls} className="h-32">
              <th className="text-sm font-extrabold">{cls}</th>
              {PERIODS.map(p => {
                const l = at(lectures, cls, p);
                const before = l && compareTo?.find(x => x.id === l.id);
                const gone = !l ? at(compareTo, cls, p) : undefined;
                return (
                  <td key={p} className="h-32">
                    <Cell lecture={l} before={before} affected={!!l && affected?.has(l.id)}
                      movedTo={gone && lectures.find(x => x.id === gone.id)?.period} />
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
