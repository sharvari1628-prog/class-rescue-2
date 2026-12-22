import { describe, parse, type Draft, type ParseResult } from './parser';

/**
 * Rules decide first for anything they understand or recognise as ambiguous about a known target.
 * The AI route is only asked when the rules cannot identify the disruption at all.
 */
export async function understand(text: string, pending?: Draft): Promise<{ result: ParseResult; via: 'rules' | 'ai' }> {
  const local = parse(text, pending);
  const gaveUp = local.type === 'clarify' && !local.draft.targets.length && !local.draft.periods;
  if (local.type === 'ok' || pending || !gaveUp || location.protocol === 'file:') return { result: local, via: 'rules' };
  try {
    const r = await fetch('/api/parse', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ text }) });
    if (!r.ok) return { result: local, via: 'rules' };
    const data = await r.json();
    if (data.clarify) return { result: { ...local, question: data.clarify } as ParseResult, via: 'ai' };
    return {
      via: 'ai',
      result: { type: 'ok', blocks: data.targets.map((t: any) => ({ ...t, periods: data.periods })), summary: describe(data.targets, data.periods) },
    };
  } catch {
    return { result: local, via: 'rules' };
  }
}
