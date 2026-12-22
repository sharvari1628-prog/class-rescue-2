export const PERIODS = ['10-11', '11-12', '12-1'] as const;
export const CLASSES = ['SY-A', 'SY-B'] as const;
export const TEACHERS = ['Patil', 'Kulkarni', 'Joshi', 'Deshmukh'] as const;
export const ROOMS = ['301', '302', '303', 'Lab 1', 'Lab 2'] as const;

export type Period = (typeof PERIODS)[number];
export type ClassName = (typeof CLASSES)[number];
export type Kind = 'faculty' | 'room';

export interface Lecture {
  id: string;
  period: Period;
  cls: ClassName;
  subject: string;
  teacher: string;
  room: string;
  status: 'scheduled' | 'repaired' | 'unfixable';
  repairedAtStep?: number;
}

/** A resource the coordinator has reported as unavailable. */
export interface Block { kind: Kind; name: string; periods: Period[] }
/** Coordinator override: treat resource as free in this period. */
export interface Override { kind: Kind; name: string; period: Period }

export interface State { lectures: Lecture[]; blocks: Block[]; overrides: Override[]; step: number }

export const isLabSubject = (subject: string) => /\blab\b/i.test(subject);
export const isLabRoom = (room: string) => room.startsWith('Lab');
export const roomLabel = (room: string) => (isLabRoom(room) ? room : `Room ${room}`);
export const periodLabel = (p: Period) => p.replace('-', '–');
