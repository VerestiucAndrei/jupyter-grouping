import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { targetCells } from '../commands';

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
});
