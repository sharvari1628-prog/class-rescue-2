import type { Kind, Lecture, Period, State } from './types';

const lec = (id: string, period: Period, cls: Lecture['cls'], subject: string, teacher: string, room: string): Lecture =>
  ({ id, period, cls, subject, teacher, room, status: 'scheduled' });

/** A teacher or room is free ONLY in the periods listed here. */
export const FREE: Record<Kind, Record<string, Period[]>> = {
  faculty: { Joshi: ['10-11', '11-12'], Deshmukh: ['11-12', '12-1'], Kulkarni: ['12-1'] },
  room: { '303': ['10-11', '11-12', '12-1'], 'Lab 1': ['12-1'] },
};

export const sampleState = (): State => ({
  lectures: [
    lec('a10', '10-11', 'SY-A', 'DSA', 'Patil', '301'),
    lec('a11', '11-12', 'SY-A', 'DBMS Lab', 'Kulkarni', 'Lab 2'),
    lec('b11', '11-12', 'SY-B', 'DSA', 'Patil', '302'),
    lec('b12', '12-1', 'SY-B', 'Maths', 'Joshi', '302'),
  ],
  blocks: [], overrides: [], step: 0,
});
