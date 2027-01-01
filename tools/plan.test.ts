// What the story checker can see, on games broken on purpose, and every plan against its game.
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { loadContent, type Content } from 'display-engine/content';
import { GAMES } from '../content.config.ts';
import { loadGame, ROOT } from './load.ts';
import { lintStory, possible } from './story.ts';
import { loadPlan, PLANS, PlotKind } from './plan-kinds.ts';
import { readPlan, tell } from './plan.ts';
import { planPage } from './plan-page.ts';

/** A copy of a game or a plan with something changed. `edit` gets its records as plain data, by kind and id. */
function changed(content: Content, edit: (records: any) => void): Content {
  const data = structuredClone(content.data) as any;
  edit(data.kinds);
  return loadContent(data);
}
const thing = (records: any, map: string, id: string): any => records.map[map].things.find((t: any) => t.id === id);
const node = (records: any, talk: string, id: string): any => records.talk[talk].nodes.find((n: any) => n.id === id);
const said = (content: Content): string[] => lintStory(content).map((f) => `${f.where}: ${f.message}`);

describe('the story checker', () => {
  for (const id of GAMES) it(`finds nothing impossible in ${id}`, () => { expect(said(loadGame(id))).toEqual([]); });

  it('sees a key that is behind its own lock, and says what is waiting for it', () => {
    const out = said(changed(loadGame('wayfarer'), (r) => { thing(r, 'vale', 'barrow').lock = 'item:barrow-key'; }));
    expect(out).toContain('map "barrow": the party can never get here');
    expect(out).toContain('map "vale", thing "barrow", lock: it waits for "item:barrow-key", which can never be so');
  });
  it('sees an ending and a quest that nothing brings about', () => {
    const out = said(changed(loadGame('wayfarer'), (r) => { node(r, 'warden', 'hello').steps = []; }));
    expect(out).toEqual(['ending "delivered": the game can never get to it', 'quest "letter": it can never get to "done"']);
  });
  it('sees an ending page that rules itself out', () => {
    const out = said(changed(loadGame('wayfarer'), (r) => { r.ending.delivered.pages[1].when = 'quest:letter=start quest:letter=done'; }));
    expect(out[0]).toContain('page 2: it can never be read');
  });
  it('sees a gate on the map that never opens, and everything behind it', () => {
    const out = said(changed(loadGame('ninth-bell'), (r) => { r.scene['pull-lever'].steps = r.scene['pull-lever'].steps.filter((s: any) => s.a !== 'gate-up'); }));
    expect(out).toContain('ending "named": the game can never get to it');
    expect(out).toContain('map "undercroft", thing "warden": the party can never use it');
  });
  it('knows what cannot happen without a battle won, and what still can', () => {
    const { facts } = possible(loadGame('ninth-bell'), ['won:undercroft-hall']);
    expect([facts.has('been:undercroft'), facts.has('gate-up'), facts.has('ending:named')]).toEqual([true, false, false]);
  });
});

describe('plans', () => {
  for (const id of PLANS) it(`${id} fits its game`, () => { expect(readPlan(loadGame(id), loadPlan(id)!).findings.filter((f) => f.level === 'mistake')).toEqual([]); }, 60_000);

  const game = loadGame('ninth-bell'), plan = loadPlan('ninth-bell')!;
  const told = (edit: (records: any) => void): string[] => readPlan(game, changed(plan, edit)).findings.map((f) => `${f.level}, ${f.where}: ${f.message}`);

  it('lists what is planned and not in the game yet', () => {
    expect(told((r) => {
      r.plot.sequel = { title: 'Back over the marsh', act: 'marsh', doneWhen: 'won:tide-king' };
      r.plot.idea = { title: 'Something with a boat', act: 'marsh' };
      r.person.ferryman = { wants: 'A quiet crossing.' };
      r.person.guard.acts.push('chapel');
      r.place.lighthouse = { act: 'marsh' };
    })).toEqual([
      'to build, plot "idea": nothing says when it has happened: give it a done-when once you know',
      'to build, plot "sequel": nothing in the game makes "won:tide-king" so',
      'to build, person "ferryman": there is no character with this id',
      'to build, person "guard": they say nothing in act "chapel"',
      'to build, place "lighthouse": there is no map with this id',
    ]);
  });
  it('shows an idea that has no act yet', () => {
    const out = tell(readPlan(game, changed(plan, (r) => { r.plot.idea = { title: 'Something with a boat' }; })));
    expect(out.slice(out.indexOf('In no act yet'))[1]).toBe('  [?] Something with a boat');
  });
  it('sees a plot point that can come too early, one that can be skipped, and a circle', () => {
    expect(told((r) => { r.plot['door-answered'].after.push('oda-joins'); })).toEqual(['mistake, plot "door-answered": it can happen before "oda-joins", which the plan puts first']);
    expect(told((r) => { delete r.plot['oda-joins'].optional; })[0]).toContain('plot "oda-joins": the game can be finished without it');
    expect(told((r) => { r.plot['ninth-rung'].after = ['warden-met']; }).join()).toContain('it comes after itself');
  });
  it('wants three clues to what the player must work out, and none that lead nowhere', () => {
    const out = told((r) => { r.secret['the-ringer'].clues.splice(1); r.secret['the-gate'].clues[0].at = 'talk:fisher/gates'; });
    expect(out).toEqual(['to build, secret "the-gate": its clue at "talk:fisher/gates" is not in the game', 'mistake, secret "the-ringer": the game needs it, and it has 1 clue. Plan at least 3']);
  });
  it('compares each battle with the idea it was given', () => {
    const fights = (r: any): void => { r.battle = { warden: { act: 'chapel', about: 'The last ringer.', uses: ['target', 'rising'] }, 'marsh-leeches': { act: 'chapel' } }; };
    const out = told(fights);
    expect(out).toContain('to build, battle "warden": it has no "rising" yet');
    expect(out).not.toContain('to build, battle "warden": it has no "target" yet');
    expect(out).toContain('to build, battle "marsh-leeches": nothing says what makes it different: give it an about');
    expect(told((r) => { fights(r); r.battle.warden.optional = true; }).join()).toContain('no ending can be reached without winning it');
  });
  it('sees a choice that changes nothing, and a consequence that comes either way', () => {
    const out = told((r) => { r.choice = { bell: { options: [{ name: 'Ring it', when: 'won:warden', laters: [{ at: 'talk:fisher/hello' }, { at: 'scene:nowhere' }] }] } }; });
    expect(out).toContain('mistake, choice "bell": it has one option, so it is no choice');
    expect(out).toContain('mistake, choice "bell": "talk:fisher/hello" can come without "Ring it"');
    expect(out).toContain('to build, choice "bell": what comes of "Ring it", at "scene:nowhere", is not in the game');
  });
  it('are explained in the guide', () => {
    const guide = readFileSync(`${ROOT}docs/PLANNING-A-GAME.md`, 'utf8');
    for (const kind of ['act', 'plot', 'person', 'place', 'secret', 'battle', 'choice']) expect(guide).toContain(`\n${kind} "`);
  });
});

describe('the plan page', () => {
  // Every record on it, and every line of the plot drawn from one box to another.
  it('draws the whole plan of a game', () => {
    const html = planPage('ninth-bell'), plan = loadPlan('ninth-bell')!;
    for (const id of plan.ids(PlotKind)) expect(html).toContain(`<h4>${plan.get(PlotKind, id).title}</h4>`);
    expect(html.match(/<path /g)!.length).toBe(plan.ids(PlotKind).reduce((n, id) => n + plan.get(PlotKind, id).after.length, 0) + 4);
    expect(html).not.toMatch(/NaN|undefined|Infinity/);
  });
  it('shows a game that has no plan', () => { expect(planPage('wayfarer')).toContain('Millbrook'); });
});
