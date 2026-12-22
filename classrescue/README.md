# ClassRescue
Timetable repair engine (React + TypeScript + Tailwind).

    npm install
    npm run dev     # local
    npm test        # solver and parser self-checks
    npm run build

## Deploy to Vercel
Push this folder to GitHub and import it at vercel.com (framework: Vite), or run `npx vercel --prod`.

## Optional AI parsing
In Vercel project settings add `GEMINI_API_KEY` (and optionally `GEMINI_MODEL`), then redeploy.
Without a key the built-in rules parser is used. The AI is asked only when the rules cannot read a message,
its output is validated against the known teachers, rooms and periods, and it never chooses the fix.

## Structure
- `src/parser.ts` text to constraints
- `src/solver.ts` deterministic solver, clash audit, self-checks
- `src/components/` UI
- `api/parse.ts` optional AI parser

## Assumptions
- Only listed free periods (or coordinator overrides) count as free; a vacated room is not assumed free.
- Theory classes prefer classrooms; a free lab may be used as a fallback. Labs never use classrooms.
- Subject expertise is not in the data, so the coordinator should confirm substitutes.
- Rescheduling to another period is offered only for unfixable classes and needs approval.
