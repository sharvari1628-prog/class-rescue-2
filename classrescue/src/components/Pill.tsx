const TONES = {
  Affected: 'bg-amber-500 text-white',
  Reassigned: 'bg-emerald-600 text-white',
  Repaired: 'bg-sky-600 text-white',
  'Clash Blocked': 'bg-fuchsia-700 text-white',
  Unfixable: 'bg-rose-600 text-white',
};
export const Pill = ({ kind }: { kind: keyof typeof TONES }) =>
  <span className={`inline-block rounded-full px-2 py-0.5 text-[11px] font-semibold ${TONES[kind]}`}>{kind}</span>;
