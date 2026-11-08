import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { CARD_COMMAND, groupCard, parseCardArgs } from '../hoverCard';
import { getColorMap, listGroups } from '../notebookGroups';

// The args of every card link, decoded the way a link target is.
const links = (md: vscode.MarkdownString): unknown[][] =>
  [...md.value.matchAll(/command:jupyterGrouping\.card\?([^)\s"]+)/g)].map(m => JSON.parse(decodeURIComponent(m[1])));
const linkFor = (md: vscode.MarkdownString, match: (action: { kind: string; color?: string }) => boolean) =>
  links(md).find(args => match(args[2] as { kind: string; color?: string }))!;

async function activate(): Promise<void> {
  const pkg = require('../../package.json');
  await vscode.extensions.all.find(e => e.packageJSON.name === pkg.name)!.activate();
}

suite('hoverCard', () => {
  suiteTeardown(cleanupSamples);

  test('card content', async () => {
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#2A78D6' } } }, [['group:a'], ['group:a']], ['code', 'code']);
    const md = groupCard(nb.cellAt(0));
    assert.ok(md.value.includes('**a**'));
    assert.ok(md.value.includes('Blue'));
    assert.ok(md.value.includes('2 cells'));
    assert.strictEqual(md.value.split('✓').length - 1, 1);
    assert.strictEqual(links(md).length, 11);
    assert.deepStrictEqual(md.isTrusted, { enabledCommands: [CARD_COMMAND] });
    assert.strictEqual(md.supportHtml, true);
    assert.strictEqual(md.supportThemeIcons, true);
  });
  test('card escapes the group name', async () => {
    const { nb } = await openSample({}, [['group:<b>*x*']], ['code']);
    const md = groupCard(nb.cellAt(0));
    assert.ok(!md.value.includes('<b>'));
    assert.ok(!md.value.includes('*x*'));
  });
  test('card links survive awkward group names', async () => {
    const { nb } = await openSample({}, [['group:a)b%41']], ['code']);
    const all = links(groupCard(nb.cellAt(0)));
    assert.strictEqual(all.length, 11);
    for (const args of all) {
      assert.strictEqual(args.length, 3);
      assert.strictEqual(typeof args[0], 'number');
      assert.strictEqual(typeof args[1], 'number');
      assert.ok(parseCardArgs(args), JSON.stringify(args));
    }
  });
  test('parseCardArgs', () => {
    assert.deepStrictEqual(parseCardArgs([0, 1, { kind: 'color', color: '#2A78D6' }]), {
      nb: 0,
      cell: 1,
      action: { kind: 'color', color: '#2A78D6' },
    });
    assert.deepStrictEqual(parseCardArgs([0, 1, { kind: 'custom' }]), { nb: 0, cell: 1, action: { kind: 'custom' } });
    const junk = [[], ['0', 1, { kind: 'rename' }], [0, 1, { kind: 'color' }], [0, 1, { kind: 'drop' }], [0, 1.5, { kind: 'rename' }]];
    for (const args of junk) assert.strictEqual(parseCardArgs(args), undefined, JSON.stringify(args));
  });
  test('card links act on the notebook', async () => {
    await activate();
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#2A78D6' } } }, [['group:a'], ['group:a']], ['code', 'code']);
    const md = groupCard(nb.cellAt(0));
    await vscode.commands.executeCommand(CARD_COMMAND, ...linkFor(md, a => a.color === '#008300'));
    assert.strictEqual(getColorMap(nb).a, '#008300');
    await vscode.commands.executeCommand(CARD_COMMAND, ...linkFor(md, a => a.kind === 'ungroup'));
    assert.deepStrictEqual(listGroups(nb), []);
  });
  test('stale card clicks are ignored', async () => {
    await activate();
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#2A78D6' } } }, [['group:a']], ['code']);
    const [id, , action] = linkFor(groupCard(nb.cellAt(0)), a => a.color === '#008300');
    await vscode.commands.executeCommand(CARD_COMMAND, id, 99, action);
    await vscode.commands.executeCommand(CARD_COMMAND, 9999, 0, action);
    assert.deepStrictEqual(getColorMap(nb), { a: '#2A78D6' });
  });
});
