import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { targetCells, cellMenuItems } from '../commands';

const actions = (cells: vscode.NotebookCell[]) => cellMenuItems(cells).flatMap(i => (i.action ? [i.action] : []));

suite('commands', () => {
  suiteTeardown(cleanupSamples);
  teardown(() => vscode.commands.executeCommand('workbench.action.closeAllEditors'));

  test('targetCells', async () => {
    const { nb } = await openSample();
    await vscode.window.showNotebookDocument(nb, { selections: [new vscode.NotebookRange(0, 2)] });
    const idx = (cells: vscode.NotebookCell[]) => cells.map(c => c.index);
    assert.deepStrictEqual(idx(targetCells(undefined)), [0, 1]);
    assert.deepStrictEqual(idx(targetCells('junk')), [0, 1]);
    assert.deepStrictEqual(idx(targetCells(nb.cellAt(1))), [0, 1]);
    assert.deepStrictEqual(idx(targetCells(nb.cellAt(2))), [2]);
  });
  test('cellMenuItems for a grouped cell', async () => {
    const { nb } = await openSample({}, [['group:a'], ['group:b'], undefined]);
    assert.deepStrictEqual(actions([nb.cellAt(0)]), [
      { kind: 'rename', group: 'a' },
      { kind: 'color', group: 'a' },
      { kind: 'remove' },
      { kind: 'join', group: 'b' },
      { kind: 'new' },
    ]);
  });
  test('cellMenuItems for an ungrouped cell', async () => {
    const { nb } = await openSample({}, [['group:a'], ['group:b'], undefined]);
    assert.deepStrictEqual(actions([nb.cellAt(2)]), [
      { kind: 'join', group: 'a' },
      { kind: 'join', group: 'b' },
      { kind: 'new' },
    ]);
  });
  test('cellMenuItems for mixed groups', async () => {
    const { nb } = await openSample({}, [['group:a'], ['group:b'], undefined]);
    assert.deepStrictEqual(actions([nb.cellAt(0), nb.cellAt(1)]), [
      { kind: 'remove' },
      { kind: 'join', group: 'a' },
      { kind: 'join', group: 'b' },
      { kind: 'new' },
    ]);
  });
  test('each menu lists a command at most once', () => {
    // Right-click flattens every notebook/cell/title group, so a second entry shows up as a duplicate there.
    const menus: Record<string, { command: string }[]> = require('../../package.json').contributes.menus;
    for (const [menu, entries] of Object.entries(menus)) {
      const ids = entries.map(e => e.command);
      assert.deepStrictEqual(ids, [...new Set(ids)], menu);
    }
  });
  test('every contributed command is registered', async () => {
    const pkg = require('../../package.json');
    await vscode.extensions.all.find(e => e.packageJSON.name === pkg.name)!.activate();
    const registered = await vscode.commands.getCommands(true);
    for (const { command } of pkg.contributes.commands as { command: string }[]) assert.ok(registered.includes(command), command);
  });
});
