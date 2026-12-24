// `npm run new-game -- <folder> "<Title>"`: starts a game, and its plan, as copies of games/starter and plans/starter.
import { cpSync, existsSync, readdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { ROOT, loadGame } from './load.ts';
import { lint } from './lint.ts';

export function newGame(id: string, title: string): void {
  if (!/^[a-z][a-z0-9-]*$/.test(id)) throw new Error(`"${id}" cannot be a folder name here: use small letters, digits and hyphens`);
  const to = `${ROOT}games/${id}`;
  if (existsSync(to)) throw new Error(`games/${id} exists already`);
  if (/["\\\n]/.test(title)) throw new Error('a title cannot hold quotes or backslashes');
  cpSync(`${ROOT}games/starter`, to, { recursive: true });
  const plan = `${ROOT}plans/${id}`;
  if (!existsSync(plan)) {
    cpSync(`${ROOT}plans/starter`, plan, { recursive: true });
    writeFileSync(`${plan}/plan.kdl`, readFileSync(`${plan}/plan.kdl`, 'utf8').replace('the smallest whole game', () => title));
  }
  const visit = (dir: string): void => {
    for (const f of readdirSync(dir)) {
      const path = `${dir}/${f}`;
      if (statSync(path).isDirectory()) { visit(path); continue; }
      writeFileSync(path, readFileSync(path, 'utf8').replace('campaign "starter" title="The Miller\'s Problem"', () => `campaign "${id}" title="${title}"`).replace(`text "game-title" "The Miller's Problem"`, () => `text "game-title" "${title}"`).replace(/^\/\/ The smallest whole game[\s\S]*?\n\n/, () => `// ${title}. docs/MAKING-A-GAME.md explains every line.\n\n`));
    }
  };
  visit(to);
}

if (process.argv[1]?.endsWith('new-game.ts')) {
  const [id, title] = process.argv.slice(2);
  if (id === undefined || title === undefined) { console.error('usage: npm run new-game -- <folder> "<Title>"'); process.exit(1); }
  try { newGame(id, title); } catch (e) { console.error((e as Error).message); process.exit(1); }
  const found = lint(loadGame(id)).filter((f) => f.level === 'error');
  if (found.length > 0) { console.error(found); process.exit(1); }
  console.log(`games/${id} is ready. Play it:\n  GAME=${id} npm run dev\nChange any .kdl file in it while it runs, and check it with:\n  npm run lint:game -- ${id}\nIts plan is in plans/${id}. Compare the two with:\n  npm run plan -- ${id}`);
}
