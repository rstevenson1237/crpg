// Compiles a game from its folder, for the tools and tests.
import { loadContent, type Content } from 'display-engine/content';
import { compileGame } from 'display-engine/content/node';
import { configFor, GAME } from '../content.config.ts';

export const ROOT = new URL('..', import.meta.url).pathname;

export function loadGame(id = GAME): Content {
  const { content, errors } = compileGame(ROOT, configFor(id));
  if (content === undefined) throw new Error(`games/${id} does not compile:\n${errors.map((e) => `  ${e.file}:${e.line}:${e.column} ${e.message}`).join('\n')}`);
  return loadContent(content);
}
