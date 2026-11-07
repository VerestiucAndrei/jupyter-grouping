import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { statusBarItemFor } from '../statusBar';

suite('statusBar', () => {
  suiteTeardown(cleanupSamples);

  test('grouped cell gets a clickable label', async () => {
    const { nb } = await openSample({}, [['group:prep'], undefined, undefined]);
    const item = statusBarItemFor(nb.cellAt(0));
    const cmd = item?.command as vscode.Command;
    assert.strictEqual(item?.text, '● prep');
    assert.strictEqual(item?.accessibilityInformation?.label, 'Cell group prep');
    assert.strictEqual(cmd.command, 'jupyterGrouping.assignGroup');
    assert.deepStrictEqual(cmd.arguments, [nb.cellAt(0)]);
  });
  test('ungrouped cell gets no label', async () => {
    const { nb } = await openSample();
    assert.strictEqual(statusBarItemFor(nb.cellAt(1)), undefined);
  });
});
