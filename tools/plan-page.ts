// The plan as a page: the plot as a drawing, then the places, the people, the secrets and what is still to do.
// `npm run dev` serves it at /plan/, drawn afresh from the files each time. It is never part of a published game.

import { type Plugin } from 'vite';
import { type Content } from 'display-engine/content';
import { CampaignKind, WordKind } from '../src/sim/kinds.ts';
import { GAME, GAMES } from '../content.config.ts';
import { loadGame } from './load.ts';
import { loadPlan, noPlan } from './plan-kinds.ts';
import { readPlan, type Plan, type Sized, type State } from './plan.ts';

const sentence = (s: string): string => s.charAt(0).toUpperCase() + s.slice(1);
const esc = (s: string): string => s.replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

// --- Drawing ---------------------------------------------------------------------------------------------------------

interface Box { id: string; act: string; after: readonly string[]; html: string; height: number }
const WIDE = 232, GAP = 28, DROP = 44, EDGE = 16, SIDE = 208;

/**
 * Boxes in bands, one for each act, with what comes first above what follows from it. A line that passes rows on its way
 * has a place of its own in each of them, so that it never runs behind a box it has nothing to do with.
 */
function drawing(bands: readonly { id: string; head: string }[], boxes: readonly Box[], lines: readonly { from: string; to: string; kind: string }[]): string {
  const byId = new Map(boxes.map((b) => [b.id, b])), depth = new Map<string, number>();
  const deep = (b: Box, path: readonly string[] = []): number => {
    const known = depth.get(b.id);
    if (known !== undefined || path.includes(b.id)) return known ?? 0;
    const n = Math.max(0, ...b.after.map((a) => byId.get(a)).filter((a) => a !== undefined && a.act === b.act).map((a) => deep(a!, [...path, b.id]) + 1));
    depth.set(b.id, n);
    return n;
  };
  interface Slot { box?: Box; x: number; above: Slot[] }
  const slotOf = new Map<string, Slot>(), rowOf = new Map<string, number>(), rows: Slot[][] = [];
  const shown = bands.filter((band) => band.id !== '' || boxes.some((b) => b.act === '')).map((band) => {
    const own = boxes.filter((b) => b.act === band.id), first = rows.length;
    for (const b of own) {
      const slot: Slot = { box: b, x: 0, above: [] }, row = first + deep(b);
      while (rows.length <= row) rows.push([]);
      rows[row]!.push(slot); slotOf.set(b.id, slot); rowOf.set(b.id, row);
    }
    return { ...band, rows: rows.slice(first) };
  });
  const routes = lines.flatMap(({ from, to, kind }) => {
    const a = slotOf.get(from), b = slotOf.get(to);
    if (a === undefined || b === undefined || a === b) return [];
    const [up, down] = rowOf.get(from)! <= rowOf.get(to)! ? [from, to] : [to, from], way = [slotOf.get(up)!];
    for (let r = rowOf.get(up)! + 1; r < rowOf.get(down)!; r++) { const bend: Slot = { x: 0, above: [way.at(-1)!] }; rows[r]!.push(bend); way.push(bend); }
    const last = slotOf.get(down)!;
    if (rowOf.get(up) !== rowOf.get(down)) last.above.push(way.at(-1)!);
    way.push(last);
    return [{ way, kind }];
  });
  const mid = (s: Slot): number => s.x + (s.box === undefined ? 0 : WIDE / 2);
  for (const row of rows) {
    const pull = (s: Slot): number => (s.above.length === 0 ? 0 : s.above.reduce((n, a) => n + mid(a), 0) / s.above.length);
    row.sort((a, b) => pull(a) - pull(b));
    // Each as near under what it hangs from as its neighbours allow, with the row as a whole neither to one side nor the other.
    let x = -Infinity, off = 0;
    for (const s of row) { const w = s.box === undefined ? 0 : WIDE, want = pull(s) - w / 2; s.x = Math.max(x, want); off += s.x - want; x = s.x + w + GAP; }
    for (const s of row) s.x -= Math.round(off / row.length);
  }
  const all = rows.flat(), left = Math.min(...all.map((s) => s.x));
  for (const s of all) s.x += SIDE - left;
  const wide = Math.max(640, ...all.map((s) => s.x + (s.box === undefined ? 0 : WIDE) + EDGE));
  const top = new Map<Slot, number>(), foot = new Map<Slot, number>(), heads: string[] = [], cards: string[] = [];
  let y = 0;
  for (const band of shown) {
    const from = y;
    y += EDGE;
    for (const row of band.rows) {
      const tall = Math.max(0, ...row.map((s) => s.box?.height ?? 0));
      for (const s of row) {
        top.set(s, y); foot.set(s, y + (s.box?.height ?? tall));
        if (s.box !== undefined) cards.push(`<div class="spot" style="left:${s.x}px;top:${y}px;width:${WIDE}px;height:${s.box.height}px">${s.box.html}</div>`);
      }
      y += tall + DROP;
    }
    y = Math.max(y - (band.rows.length > 0 ? DROP - EDGE : 0), from + (band.id === '' ? 0 : 150));
    heads.push(`<section class="band" style="top:${from}px;height:${y - from}px">${band.head}</section>`);
    y += 16;
  }
  const paths = routes.map(({ way, kind }) => {
    const [a, b] = [way[0]!, way.at(-1)!];
    // Side by side, a line goes from edge to edge, round the outside of whatever is between.
    if (top.get(a) === top.get(b)) { const [l, r] = a.x < b.x ? [a, b] : [b, a], y1 = top.get(l)! - 14; return `<path class="${kind}" d="M${mid(l) + 12} ${top.get(l)}V${y1}H${mid(r) - 12}V${top.get(r)}"/>`; }
    return `<path class="${kind}" d="M${mid(a)} ${foot.get(a)}${way.slice(1).map((s, i) => { const was = way[i]!, x1 = mid(was), x2 = mid(s), y2 = top.get(s)!, y1 = y2 - DROP + 6; return x1 === x2 ? `V${s === b ? y2 : foot.get(s)}` : `V${y1}C${x1} ${y2 - 12} ${x2} ${y1 + 6} ${x2} ${y2 - 4}V${s === b ? y2 : foot.get(s)}`; }).join('')}"/>`;
  });
  return `<div class="scroll"><div class="canvas" style="min-width:${wide}px;height:${y}px">${heads.join('')}<svg width="${wide}" height="${y}" aria-hidden="true">${paths.join('')}</svg>${cards.join('')}</div></div>`;
}

const LINE = 17;
/** How many lines some words take in a box. A little generous, so that nothing is cut off. */
const linesOf = (text: string, chars: number): number => { let n = 1, at = 0; for (const w of text.split(' ')) { if (at > 0 && at + w.length + 1 > chars) { n++; at = w.length; } else at += w.length + (at > 0 ? 1 : 0); } return n; };

const WORDS: Record<State, string> = { built: 'Built', 'to build': 'To build', idea: 'Only an idea' };
const kindOf = (s: State): string => s.replace(' ', '-');

function sizes(a: Plan['acts'][number]): string {
  const one = (s: Sized, what: string): string => `<span class="size">${s.is.toLocaleString('en')}${s.plan > 0 ? ` of ${s.plan.toLocaleString('en')}` : ''} ${what}${s.plan > 0 ? `<i class="${s.is > s.plan * 1.2 ? 'over' : ''}"><b style="width:${Math.min(100, Math.round((100 * s.is) / s.plan))}%"></b></i>` : ''}</span>`;
  return `${one(a.words, 'words')}${one(a.battles, 'battles')}${one(a.places, 'places')}`;
}
const bandsOf = (p: Plan, loose: string): { id: string; head: string }[] => [...p.acts.map((a) => ({ id: a.id, head: `<h3>${esc(a.title)}</h3><div class="sizes">${sizes(a)}</div>` })), { id: '', head: `<h3>${loose}</h3>` }];

function plot(p: Plan): string {
  if (p.plots.length === 0) return '<p class="empty">No plot points yet. Add a <code>plot</code> to the plan, with only a title to begin with.</p>';
  const boxes = p.plots.map((x): Box => {
    const wrong = p.findings.filter((f) => f.level === 'mistake' && f.where === `plot "${x.id}"`);
    const notes = [...(x.optional ? ['Optional'] : []), ...(x.state === 'built' ? [] : [WORDS[x.state]])].join(', ');
    return { id: x.id, act: x.act, after: x.after,
      height: 20 + linesOf(x.title, 27) * 19 + (notes === '' ? 0 : LINE) + x.ways.reduce((n, w) => n + linesOf(w.name, 30) * LINE, x.ways.length > 0 ? 8 : 0) + wrong.reduce((n, f) => n + 6 + linesOf(f.message, 32) * LINE, 0),
      html: `<article class="box ${kindOf(x.state)}${x.optional ? ' optional' : ''}${wrong.length > 0 ? ' wrong' : ''}" title="${esc([x.id, x.about, ...x.missing.map((m) => `Waits for ${m}`)].filter((s) => s !== '').join('\n'))}"><h4>${esc(x.title)}</h4>${notes === '' ? '' : `<p class="note">${notes}</p>`}${x.ways.length === 0 ? '' : `<ul>${x.ways.map((w) => `<li class="${kindOf(w.state)}" title="${esc([WORDS[w.state], w.about].filter((s) => s !== '').join('. '))}">${esc(w.name)}</li>`).join('')}</ul>`}${wrong.map((f) => `<p class="why">${esc(sentence(f.message))}</p>`).join('')}</article>` };
  });
  return `<p class="lead">Read it downward: each point hangs from what must happen before it. The lines inside a box are the ways to bring it about.</p>${key()}${drawing(bandsOf(p, 'In no act yet'), boxes, p.plots.flatMap((x) => x.after.map((from) => ({ from, to: x.id, kind: 'line' }))))}`;
}
const key = (): string => '<p class="key"><span class="box built">Built</span><span class="box built optional">Optional</span><span class="box to-build">To build</span><span class="box idea">Only an idea</span><span class="box wrong">Does not fit</span></p>';

function places(p: Plan, start: string): string {
  // Out from where the game begins, a door at a time.
  const from = new Map<string, string[]>(), queue = [start], seen = new Set(queue);
  for (let i = 0; i < queue.length; i++) for (const l of p.places.find((x) => x.id === queue[i])?.leads ?? []) if (!seen.has(l.to)) { seen.add(l.to); from.set(l.to, [queue[i]!]); queue.push(l.to); }
  const boxes = p.places.map((x): Box => {
    const facts = [`${x.words.toLocaleString('en')} words`, `${x.people.length} to talk to`, `${x.secrets} clue${x.secrets === 1 ? '' : 's'}`].join(', ');
    return { id: x.id, act: x.act, after: from.get(x.id) ?? [], height: 20 + linesOf(x.name, 27) * 19 + (x.about === '' ? 0 : linesOf(x.about, 34) * LINE) + LINE,
      html: `<article class="box ${x.built ? 'built' : 'to-build'}" title="${esc(x.id)}"><h4>${esc(x.name)}</h4>${x.about === '' ? '' : `<p>${esc(x.about)}</p>`}<p class="note">${x.built ? facts : WORDS['to build']}</p></article>` };
  });
  const drawn = new Set<string>(), lines = p.places.flatMap((x) => x.leads.flatMap((l) => {
    const pair = [x.id, l.to].sort().join(' ');
    if (drawn.has(pair)) return [];
    drawn.add(pair);
    return [{ from: x.id, to: l.to, kind: l.built ? 'line' : 'line planned' }];
  }));
  return `<p class="lead">Every place, and the doors and roads between them. A dashed line is planned, and not in the game yet.</p>${drawing(bandsOf(p, p.acts.length === 0 ? 'Every place' : 'Not in the plan'), boxes, lines)}`;
}

function people(p: Plan, content: Content): string {
  const name = (w: string): string => esc(content.get(WordKind, w).name), all = content.ids(WordKind).length;
  const cell = (a: Plan['people'][number]['acts'][number]): string => (a.speaks ? `<td class="yes">${a.planned ? 'Speaks' : 'Speaks, not planned'}</td>` : a.planned ? '<td class="no">Nothing yet</td>' : '<td></td>');
  return `<p class="lead">Who wants what, and in which acts they have something to say.</p><div class="scroll"><table><thead><tr><th>Person</th><th>Wants</th><th>Hides</th><th>Voice</th>${p.acts.map((a) => `<th>${esc(a.title)}</th>`).join('')}<th>Has no answer about</th></tr></thead><tbody>${p.people.map((x) => `<tr class="${x.built ? '' : 'to-build'}"><th>${esc(x.name)}${x.built ? '' : '<small>To build</small>'}${x.planned ? '' : '<small>Not in the plan</small>'}</th><td>${esc(x.wants)}</td><td>${esc(x.hides)}</td><td>${esc(x.voice)}</td>${x.acts.map(cell).join('')}<td class="quiet">${x.silentOn.length === 0 ? '' : x.silentOn.length > 6 ? `${x.silentOn.length} of ${all} words` : x.silentOn.map(name).join(', ')}</td></tr>`).join('')}</tbody></table></div>`;
}

function secrets(p: Plan): string {
  if (p.secrets.length === 0) return '<p class="empty">No secrets yet. Add a <code>secret</code> to the plan for anything the player has to work out.</p>';
  const place = (id: string): string => p.places.find((x) => x.id === id)?.name ?? id;
  return `<p class="lead">What the player works out, and where it shows. A secret the game needs should have three clues or more.</p><div class="cards">${p.secrets.map((s) => {
    const wrong = p.findings.filter((f) => f.level === 'mistake' && f.where === `secret "${s.id}"`);
    return `<article class="box ${kindOf(s.state)}${wrong.length > 0 ? ' wrong' : ''}"><h4>${esc(s.truth || s.id)}</h4><p class="note">${[s.needed ? 'The game needs it' : 'Can be missed', s.state === 'built' ? `${s.opens} thing${s.opens === 1 ? ' happens' : 's happen'} only once it is known` : WORDS[s.state]].join('. ')}</p><ol>${s.clues.map((c) => `<li class="${c.built ? 'built' : 'to-build'}">${esc(c.about || c.at)}<small>${esc(c.at)}${c.places.length > 0 ? `, in ${c.places.slice(0, 3).map(place).map(esc).join(', ')}` : c.built ? '' : ', not in the game'}</small></li>`).join('')}</ol>${wrong.map((f) => `<p class="why">${esc(sentence(f.message))}</p>`).join('')}</article>`;
  }).join('')}</div>`;
}

function battles(p: Plan): string {
  if (p.battles.length === 0) return '<p class="empty">No battles yet. Add a <code>battle</code> to the plan for each one, with the one idea it is about.</p>';
  const act = (id: string): string => p.acts.find((a) => a.id === id)?.title ?? 'In no act yet', order = (id: string): number => { const i = p.acts.findIndex((a) => a.id === id); return i < 0 ? 99 : i; };
  return `<p class="lead">What each battle is about and what it teaches, in the order of the acts. What it is made of is read from the game.</p><div class="scroll"><table><thead><tr><th>Battle</th><th>Act</th><th>Its idea</th><th>Teaches</th><th>Made of</th></tr></thead><tbody>${[...p.battles].sort((a, b) => order(a.act) - order(b.act)).map((x) => `<tr class="${x.built ? 'built' : 'to-build'}"><th>${esc(x.name)}<small>${[x.built ? '' : WORDS['to build'], x.planned ? '' : 'Not in the plan', x.optional ? 'Optional' : ''].filter((s) => s !== '').join(', ')}</small></th><td>${esc(act(x.act))}</td><td>${esc(x.about)}</td><td>${esc(x.teaches)}</td><td class="quiet">${esc([...x.is, ...x.uses.filter((u) => !x.is.includes(u)).map((u) => `${u} (to build)`)].join(', '))}</td></tr>`).join('')}</tbody></table></div>`;
}

function choices(p: Plan): string {
  if (p.choices.length === 0) return '<p class="empty">No choices yet. Add a <code>choice</code> to the plan for anything the player decides, and say what comes of it later.</p>';
  return `<p class="lead">What the player decides, and what comes of it later.</p><div class="cards">${p.choices.map((c) => `<article class="box"><h4>${esc(c.title)}</h4>${c.about === '' ? '' : `<p class="note">${esc(c.about)}</p>`}<ul>${c.options.map((o) => `<li class="${kindOf(o.state)}">${esc(o.name)}${o.laters.map((l) => `<small>${l.built ? 'Later' : 'To build'}: ${esc(l.about || l.at)}</small>`).join('')}</li>`).join('')}</ul></article>`).join('')}</div>`;
}

function todo(p: Plan): string {
  const lists = ([['mistake', 'Does not fit the plan'], ['to build', 'Still to build'], ['note', 'Not in the plan']] as const).flatMap(([level, title]) => {
    const some = p.findings.filter((f) => f.level === level);
    return some.length === 0 ? [] : [`<h3>${title}</h3><ul class="todo">${some.map((f) => `<li><b>${esc(f.where)}</b> ${esc(f.message)}</li>`).join('')}</ul>`];
  });
  return lists.length === 0 ? '<p class="empty">Everything in the plan is in the game, and all of it fits.</p>' : lists.join('');
}

// --- The page --------------------------------------------------------------------------------------------------------

const STYLE = `
:root { color-scheme: light dark; --page: #f5f6f4; --card: #ffffff; --ink: #1d2723; --quiet: #5b6963; --line: #a9b5af; --band: #e9edea; --built: #2f7d5b; --build: #a86410; --wrong: #b3302f; }
@media (prefers-color-scheme: dark) { :root { --page: #141a18; --card: #1f2724; --ink: #e8eeeb; --quiet: #9fada7; --line: #54625c; --band: #1a211e; --built: #62bd94; --build: #e0a050; --wrong: #f07f78; } }
* { box-sizing: border-box; }
body { margin: 0; background: var(--page); color: var(--ink); font: 14px/1.45 system-ui, sans-serif; }
header, main { max-width: 1400px; margin: 0 auto; padding: 0 24px; }
header { padding-top: 24px; }
h1 { font-size: 24px; margin: 0; text-wrap: balance; } h3 { font-size: 16px; margin: 0; } h4 { font-size: 14px; line-height: 19px; margin: 0; } p { margin: 0; }
.sum { color: var(--quiet); margin: 4px 0 16px; }
.games { float: right; color: var(--quiet); } .games a, .games b { margin-left: 12px; } a { color: inherit; }
nav { display: flex; flex-wrap: wrap; gap: 4px; border-bottom: 1px solid var(--line); }
nav a { padding: 8px 14px; text-decoration: none; color: var(--quiet); border-bottom: 3px solid transparent; margin-bottom: -1px; }
nav a[aria-current] { color: var(--ink); font-weight: 600; border-color: var(--built); } nav a:hover { color: var(--ink); } a:focus-visible { outline: 2px solid var(--built); outline-offset: 2px; }
main { padding-bottom: 64px; } main > section { display: none; padding-top: 20px; } main > section.on { display: block; }
.lead, .empty { max-width: 70ch; margin-bottom: 14px; color: var(--quiet); }
.scroll { overflow-x: auto; } .canvas { position: relative; } .canvas svg { position: absolute; left: 0; top: 0; }
.band { position: absolute; left: 0; right: 0; background: var(--band); border-radius: 8px; padding: 14px 16px; }
.band > * { width: 168px; } .sizes { display: grid; gap: 6px; margin-top: 8px; color: var(--quiet); font-size: 12px; }
.size i { display: block; width: 120px; height: 5px; margin-top: 2px; border-radius: 3px; background: var(--line); overflow: hidden; } .size b { display: block; height: 100%; background: var(--built); } .size .over b { background: var(--build); }
path { fill: none; stroke: var(--line); stroke-width: 1.5; } path.planned { stroke-dasharray: 5 4; stroke: var(--build); }
.spot { position: absolute; } .spot .box { height: 100%; }
.box { background: var(--card); border: 1.5px solid var(--built); border-radius: 6px; padding: 8px 12px; }
.box p, .box li { font-size: 12.5px; line-height: 17px; } .box ul { list-style: none; margin: 8px 0 0; padding: 0; } .note { color: var(--quiet); }
.box.optional { border-width: 1px; border-color: var(--line); } .box.to-build { border-color: var(--build); border-style: dashed; } .box.idea { border-color: var(--line); border-style: dotted; background: transparent; }
.box.wrong { border-color: var(--wrong); border-style: solid; border-width: 2px; } .why { color: var(--wrong); margin-top: 6px; }
.box ul li { position: relative; padding-left: 16px; } .box ul li::before { content: '\\2713'; position: absolute; left: 0; color: var(--built); } .box ul li.to-build::before, .box ul li.idea::before { content: '\\25CB'; color: var(--build); }
.key { display: flex; flex-wrap: wrap; gap: 8px; margin-bottom: 14px; } .key .box { padding: 2px 10px; font-size: 12px; }
table { border-collapse: collapse; width: 100%; min-width: 900px; } th, td { text-align: left; vertical-align: top; padding: 8px 12px 8px 0; border-bottom: 1px solid var(--line); } thead th { color: var(--quiet); font-weight: 500; font-size: 12.5px; }
small { display: block; color: var(--quiet); font-weight: 400; font-size: 12px; overflow-wrap: anywhere; } td.yes { color: var(--built); } td.no, tr.to-build small { color: var(--build); } td.quiet { color: var(--quiet); }
.cards { display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 340px), 1fr)); gap: 16px; align-items: start; } .cards ol { margin: 8px 0 0; padding-left: 20px; } .cards li { margin-bottom: 6px; } .cards li.to-build { color: var(--build); }
.todo { padding-left: 20px; margin: 6px 0 20px; } .todo li { margin-bottom: 4px; }
`;
// The part of the page on show is in the address, so that a reload after an edit comes back to it.
const SCRIPT = `
const show = () => { const id = location.hash.slice(1) || 'plot'; for (const s of document.querySelectorAll('main > section')) s.classList.toggle('on', s.dataset.part === id); for (const a of document.querySelectorAll('nav a')) a.hash === '#' + id ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); };
addEventListener('hashchange', show); show();
`;

export function planPage(id: string): string {
  const content = loadGame(id), plan = loadPlan(id), p = readPlan(content, plan ?? noPlan()), campaign = content.get(CampaignKind, content.ids(CampaignKind)[0]!);
  const built = (all: readonly { state: State }[]): string => `${all.filter((x) => x.state === 'built').length} of ${all.length}`, todos = p.findings.length;
  const parts = [['plot', 'Plot', plot(p)], ['places', 'Places', places(p, campaign.startMap)], ['people', 'People', people(p, content)], ['secrets', 'Secrets', secrets(p)], ['battles', 'Battles', battles(p)], ['choices', 'Choices', choices(p)], ['todo', `To do${todos > 0 ? ` (${todos})` : ''}`, todo(p)]] as const;
  return shell(`${campaign.title}: the plan`, `<header><p class="games">${GAMES.map((g) => (g === id ? `<b>${g}</b>` : `<a href="?game=${g}">${g}</a>`)).join('')}</p><h1>${esc(campaign.title)}</h1><p class="sum">${plan === undefined ? `There is no plan yet. This is what the game itself holds. Write one in <code>plans/${id}/plan.kdl</code>.` : `${built(p.plots)} plot points built, and ${built(p.secrets)} secrets.`}</p><nav aria-label="Parts of the plan">${parts.map(([part, name]) => `<a href="#${part}">${name}</a>`).join('')}</nav></header><main>${parts.map(([part, , html]) => `<section data-part="${part}">${html}</section>`).join('')}</main><script>${SCRIPT}</script>`);
}
const shell = (title: string, body: string): string => `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${esc(title)}</title><style>${STYLE}</style></head><body>${body}</body></html>`;

/** Serves the page in development, and reloads it when a plan or a game changes. */
export const planPlugin = (): Plugin => ({
  name: 'crpg-plan',
  apply: 'serve',
  configureServer(server) {
    server.watcher.add(new URL('../plans', import.meta.url).pathname);
    const changed = (file: string): void => { if (/[\\/](plans|games)[\\/].*\.kdl$/.test(file)) server.ws.send({ type: 'full-reload', path: '/plan/index.html' }); };
    for (const event of ['add', 'change', 'unlink'] as const) server.watcher.on(event, changed);
    server.middlewares.use('/plan', (req, res, next) => {
      const url = new URL(req.originalUrl ?? '', 'http://localhost'), id = url.searchParams.get('game') ?? GAME;
      if (!url.pathname.endsWith('/plan/')) { if (url.pathname.endsWith('/plan')) { res.statusCode = 302; res.setHeader('location', `${url.pathname}/${url.search}`); res.end(); } else next(); return; }
      let html: string;
      try { html = GAMES.includes(id) ? planPage(id) : shell('No such game', `<main><p class="empty">There is no game called ${esc(id)}.</p></main>`); }
      catch (e) { html = shell('The plan has a mistake', `<main><h1>The plan cannot be read</h1><pre>${esc(e instanceof Error ? e.message : String(e))}</pre></main>`); }
      server.transformIndexHtml('/plan/index.html', html).then((out) => { res.setHeader('content-type', 'text/html'); res.end(out); }, next);
    });
  },
});
