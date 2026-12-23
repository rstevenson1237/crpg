// `npm run lint:game`: every game in games/, or the ones named.
import { GAMES } from '../content.config.ts';
import { loadGame } from './load.ts';
import { lint } from './lint.ts';

let bad = false;
for (const id of process.argv.length > 2 ? process.argv.slice(2) : GAMES) {
  let found;
  try { found = lint(loadGame(id)); } catch (e) { console.error(e instanceof Error ? e.message : e); bad = true; continue; }
  for (const f of found) console.log(`${id}  ${f.level.padEnd(7)}  ${f.where}: ${f.message}`);
  const errors = found.filter((f) => f.level === 'error').length;
  console.log(`${id}: ${errors} error(s), ${found.length - errors} warning(s)`);
  bad ||= errors > 0;
}
process.exitCode = bad ? 1 : 0;
