import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { CARD_COMMAND, groupCard, parseCardArgs } from '../hoverCard';
import { shownColor } from '../palette';
import { assignGroup, getColorMap, listGroups } from '../notebookGroups';

// The args of every card link, decoded twice to mirror VS Code's command-link handling.
const links = (md: vscode.MarkdownString): unknown[][] =>
  [...md.value.matchAll(/command:jupyterGrouping\.card\?([^)\s"]+)/g)].map(m =>
    JSON.parse(decodeURIComponent(decodeURIComponent(m[1]))),
  );
const linkFor = (md: vscode.MarkdownString, match: (action: { kind: string; color?: string }) => boolean) =>
  links(md).find(args => match(args[2] as { kind: string; color?: string }))!;

async function deleteFirstCell(nb: vscode.NotebookDocument): Promise<void> {
  const edit = new vscode.WorkspaceEdit();
  edit.set(nb.uri, [vscode.NotebookEdit.deleteCells(new vscode.NotebookRange(0, 1))]);
  assert.ok(await vscode.workspace.applyEdit(edit));
}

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
    await activate();
    const { nb } = await openSample({}, [['group:a)b%41%22']], ['code']);
    const md = groupCard(nb.cellAt(0));
    const all = links(md);
    assert.strictEqual(all.length, 11);
    for (const args of all) {
      assert.strictEqual(args.length, 3);
      assert.strictEqual(typeof args[0], 'number');
      assert.strictEqual(typeof args[1], 'number');
      assert.ok(parseCardArgs(args), JSON.stringify(args));
    }
    await vscode.commands.executeCommand(CARD_COMMAND, ...linkFor(md, a => a.kind === 'ungroup'));
    assert.deepStrictEqual(listGroups(nb), []);
  });
  test('card swatch style passes the VS Code 1.90 hover sanitizer', async () => {
    // The span style allow-list of VS Code 1.90 (the engine floor), copied from its markdown renderer.
    // A style that doesn't match is dropped whole, leaving blank swatches.
    const allowed = /^(color\:(#[0-9a-fA-F]+|var\(--vscode(-[a-zA-Z]+)+\));)?(background-color\:(#[0-9a-fA-F]+|var\(--vscode(-[a-zA-Z]+)+\));)?$/;
    const { nb } = await openSample({}, [['group:a']], ['code']);
    const styles = [...groupCard(nb.cellAt(0)).value.matchAll(/style="([^"]*)"/g)].map(m => m[1]);
    assert.strictEqual(styles.length, 8);
    for (const style of styles) assert.ok(allowed.test(style), style);
  });
  test('selected swatch uses contrasting check mark color', async () => {
    const { nb } = await openSample(
      { jupyter_grouping: { colors: { a: '#EDA100', b: '#008300' } } },
      [['group:a'], ['group:b']],
      ['code', 'code'],
    );
    const yellowCard = groupCard(nb.cellAt(0));
    assert.ok(yellowCard.value.includes(`<span style="color:#000000;background-color:${shownColor('#EDA100')};">&nbsp;&nbsp;✓&nbsp;&nbsp;</span>`));
    const greenCard = groupCard(nb.cellAt(1));
    assert.ok(greenCard.value.includes(`<span style="color:#FFFFFF;background-color:${shownColor('#008300')};">&nbsp;&nbsp;✓&nbsp;&nbsp;</span>`));
  });
  test('parseCardArgs', () => {
    assert.deepStrictEqual(parseCardArgs([0, 2, { kind: 'color', color: '#2A78D6' }]), {
      cell: 0,
      group: 2,
      action: { kind: 'color', color: '#2A78D6' },
    });
    assert.deepStrictEqual(parseCardArgs([0, 1, { kind: 'custom' }]), { cell: 0, group: 1, action: { kind: 'custom' } });
    const junk = [
      [],
      [0, { kind: 'rename' }],
      ['0', 0, { kind: 'rename' }],
      [0, '0', { kind: 'rename' }],
      [0, 0, { kind: 'color' }],
      [0, 0, { kind: 'drop' }],
      [0, 0, null],
      [1.5, 0, { kind: 'rename' }],
      [0, 1.5, { kind: 'rename' }],
      [0, 0, { kind: 'rename' }, 'extra'],
    ];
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
    const { nb } = await openSample(
      { jupyter_grouping: { colors: { a: '#2A78D6', b: '#7A3EB1' } } },
      [['group:a'], ['group:a'], ['group:b']],
      ['code', 'code', 'code'],
    );
    const cardA = groupCard(nb.cellAt(0));
    const greenA = linkFor(cardA, a => a.color === '#008300');
    const ungroupA = linkFor(cardA, a => a.kind === 'ungroup');
    await vscode.commands.executeCommand(CARD_COMMAND, 9999, greenA[1], greenA[2]); // a cell this session never carded
    await vscode.commands.executeCommand(CARD_COMMAND, greenA[0], 9999, greenA[2]); // a group this session never carded
    await vscode.commands.executeCommand(CARD_COMMAND, greenA[0], -1, greenA[2]); // negative group id
    assert.ok(await assignGroup([nb.cellAt(0)], 'b'));
    await vscode.commands.executeCommand(CARD_COMMAND, ...greenA); // its cell moved to b
    await vscode.commands.executeCommand(CARD_COMMAND, ...ungroupA);
    assert.deepStrictEqual(getColorMap(nb), { a: '#2A78D6', b: '#7A3EB1' });
    assert.deepStrictEqual(listGroups(nb), ['b', 'a']);
    const greenB = linkFor(groupCard(nb.cellAt(0)), a => a.color === '#008300');
    await deleteFirstCell(nb);
    await vscode.commands.executeCommand(CARD_COMMAND, ...greenB); // its cell is gone
    assert.deepStrictEqual(getColorMap(nb), { a: '#2A78D6', b: '#7A3EB1' });
  });
  test('a card acts on its own cell after cells above it are deleted', async () => {
    await activate();
    const { nb } = await openSample({}, [['group:a'], ['group:b'], ['group:c']], ['code', 'code', 'code']);
    const md = groupCard(nb.cellAt(1));
    await deleteFirstCell(nb);
    await vscode.commands.executeCommand(CARD_COMMAND, ...linkFor(md, a => a.kind === 'ungroup'));
    assert.deepStrictEqual(listGroups(nb), ['c']);
  });
});
