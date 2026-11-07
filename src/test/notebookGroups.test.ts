import * as assert from 'assert';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { hashSlot } from '../palette';
import {
  getCellGroup,
  getColorMap,
  listGroups,
  slotForCell,
  slotForGroup,
  assignGroup,
  renameGroup,
  setGroupColor,
  affectsGroups,
} from '../notebookGroups';

suite('notebookGroups', () => {
  suiteTeardown(cleanupSamples);

  test('assignGroup tags cells and records a color', async () => {
    const { nb } = await openSample();
    const [c0, c1, c2] = nb.getCells();
    assert.strictEqual(await assignGroup([c0, c2], 'prep'), true);
    assert.strictEqual(getCellGroup(c0), 'prep');
    assert.strictEqual(getCellGroup(c1), undefined);
    assert.deepStrictEqual(c2.metadata.metadata.tags, ['keep-me', 'group:prep']);
    assert.deepStrictEqual(getColorMap(nb), { prep: 1 });
  });
  test('new groups take the next free slot', async () => {
    const { nb } = await openSample();
    const [c0, c1] = nb.getCells();
    await assignGroup([c0], 'a');
    await assignGroup([c1], 'b');
    assert.deepStrictEqual(getColorMap(nb), { a: 1, b: 2 });
    assert.deepStrictEqual(listGroups(nb), ['a', 'b']);
  });
  test('saved file holds standard Jupyter tags', async () => {
    const { nb, file } = await openSample();
    await assignGroup([nb.cellAt(0)], 'prep');
    await nb.save();
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(json.cells[0].metadata.tags, ['group:prep']);
    assert.deepStrictEqual(json.metadata.jupyter_grouping, { colors: { prep: 1 } });
  });
  test('removing the last member prunes tags and colors', async () => {
    const { nb } = await openSample();
    const c0 = nb.cellAt(0);
    await assignGroup([c0], 'prep');
    await assignGroup([c0], undefined);
    assert.strictEqual(c0.metadata.metadata.tags, undefined);
    assert.deepStrictEqual(getColorMap(nb), {});
    assert.strictEqual(nb.metadata.metadata.jupyter_grouping, undefined);
  });
  test('rename onto existing group merges', async () => {
    const { nb } = await openSample();
    const [c0, c1] = nb.getCells();
    await assignGroup([c0], 'a');
    await assignGroup([c1], 'b');
    await renameGroup(nb, 'a', 'b');
    assert.strictEqual(getCellGroup(c0), 'b');
    assert.deepStrictEqual(getColorMap(nb), { b: 2 });
  });
  test('setGroupColor', async () => {
    const { nb } = await openSample();
    const c0 = nb.cellAt(0);
    await assignGroup([c0], 'a');
    await setGroupColor(nb, 'a', 5);
    assert.deepStrictEqual(getColorMap(nb), { a: 5 });
    assert.strictEqual(slotForCell(c0), 5);
  });
  test('external group tag uses hash slot', async () => {
    const { nb } = await openSample({}, [['group:external'], undefined, undefined]);
    assert.strictEqual(slotForCell(nb.cellAt(0)), hashSlot('external'));
    assert.strictEqual(slotForCell(nb.cellAt(1)), undefined);
  });
  test('adding cells to an uncolored group keeps its color', async () => {
    const { nb } = await openSample({}, [['group:ext'], undefined, undefined]);
    const [c0, c1] = nb.getCells();
    const shown = slotForCell(c0);
    await assignGroup([c1], 'ext');
    assert.strictEqual(slotForCell(c0), shown);
    assert.strictEqual(slotForCell(c1), shown);
  });
  test('new group avoids colors shown by uncolored groups', async () => {
    const ext = Array.from({ length: 50 }, (_, i) => `ext${i}`).find(n => hashSlot(n) === 1)!;
    const { nb } = await openSample({}, [[`group:${ext}`], undefined, undefined]);
    await assignGroup([nb.cellAt(1)], 'prep');
    assert.strictEqual(getColorMap(nb).prep, 2);
  });
  test('rename onto an uncolored group keeps its color', async () => {
    const { nb } = await openSample({}, [['group:ext'], undefined, undefined]);
    const [c0, c1] = nb.getCells();
    const shown = slotForCell(c0);
    await assignGroup([c1], 'a');
    await renameGroup(nb, 'a', 'ext');
    assert.strictEqual(slotForCell(c1), shown);
  });
  test('slotForGroup uses the recorded color, else the hash', async () => {
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: 7 } } });
    assert.strictEqual(slotForGroup(nb, 'a'), 7);
    // Must not read Object.prototype.constructor.
    assert.strictEqual(slotForGroup(nb, 'constructor'), hashSlot('constructor'));
  });
  test('affectsGroups ignores output and execution updates', async () => {
    const { nb } = await openSample();
    const event = (over: Partial<vscode.NotebookDocumentChangeEvent>): vscode.NotebookDocumentChangeEvent =>
      ({ notebook: nb, metadata: undefined, contentChanges: [], cellChanges: [], ...over });
    const cellChange = (over: Partial<vscode.NotebookDocumentCellChange>): vscode.NotebookDocumentCellChange =>
      ({ cell: nb.cellAt(0), document: undefined, metadata: undefined, outputs: undefined, executionSummary: undefined, ...over });
    assert.strictEqual(affectsGroups(event({ cellChanges: [cellChange({ outputs: [] })] })), false);
    assert.strictEqual(affectsGroups(event({ cellChanges: [cellChange({ executionSummary: {} })] })), false);
    assert.strictEqual(affectsGroups(event({ cellChanges: [cellChange({ metadata: {} })] })), true);
    assert.strictEqual(affectsGroups(event({ metadata: {} })), true);
    const added = { range: new vscode.NotebookRange(0, 0), addedCells: [nb.cellAt(0)], removedCells: [] };
    assert.strictEqual(affectsGroups(event({ contentChanges: [added] })), true);
  });
  test('invalid color entries are ignored', async () => {
    const { nb } = await openSample({ jupyter_grouping: { colors: { x: 99, y: 'red', z: 3 } } });
    assert.deepStrictEqual(getColorMap(nb), { z: 3 });
  });
});
