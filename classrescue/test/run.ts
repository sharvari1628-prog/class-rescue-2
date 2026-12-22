import { selfChecks } from '../src/solver';
import { parserChecks } from '../src/parser';

const all = [...selfChecks(), ...parserChecks()];
all.forEach(c => console.log(`${c.ok ? '✓' : '✗'} ${c.name}`));
const failed = all.filter(c => !c.ok).length;
console.log(`${all.length - failed}/${all.length} passed`);
process.exit(failed ? 1 : 0);
