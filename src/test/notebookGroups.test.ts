import * as assert from 'assert';
import * as fs from 'fs';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { hashColor } from '../palette';
import {
  getCellGroup,
  getColorMap,
  listGroups,
  colorForCell,
  colorForGroup,
  assignGroup,
  renameGroup,
  setGroupColor,
  affectsGroups,
  startsRun,
  ungroupAll,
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
    assert.deepStrictEqual(getColorMap(nb), { prep: '#2A78D6' });
  });
  test('new groups take the next free color', async () => {
    const { nb } = await openSample();
    const [c0, c1] = nb.getCells();
    await assignGroup([c0], 'a');
    await assignGroup([c1], 'b');
    assert.deepStrictEqual(getColorMap(nb), { a: '#2A78D6', b: '#EB6834' });
    assert.deepStrictEqual(listGroups(nb), ['a', 'b']);
  });
  test('saved file holds standard Jupyter tags', async () => {
    const { nb, file } = await openSample();
    await assignGroup([nb.cellAt(0)], 'prep');
    await nb.save();
    const json = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepStrictEqual(json.cells[0].metadata.tags, ['group:prep']);
    assert.deepStrictEqual(json.metadata.jupyter_grouping, { colors: { prep: '#2A78D6' } });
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
    assert.deepStrictEqual(getColorMap(nb), { b: '#EB6834' });
  });
  test('setGroupColor', async () => {
    const { nb } = await openSample();
    const c0 = nb.cellAt(0);
    await assignGroup([c0], 'a');
    assert.strictEqual(await setGroupColor(nb, 'a', '#12ab34'), true);
    assert.deepStrictEqual(getColorMap(nb), { a: '#12AB34' });
    assert.strictEqual(colorForCell(c0), '#12AB34');
  });
  test('setGroupColor rejects invalid colors without editing', async () => {
    const { nb } = await openSample({}, [['group:a'], undefined, undefined]);
    const version = nb.version;
    assert.strictEqual(await setGroupColor(nb, 'a', 'red'), false);
    assert.strictEqual(nb.version, version);
  });
  test('setGroupColor is a no-op for the already-stored color', async () => {
    const { nb } = await openSample();
    await assignGroup([nb.cellAt(0)], 'a');
    await nb.save();
    assert.strictEqual(nb.isDirty, false);
    const version = nb.version;
    assert.strictEqual(await setGroupColor(nb, 'a', '#2A78D6'), true);
    assert.strictEqual(await setGroupColor(nb, 'a', '#2a78d6'), true);
    assert.strictEqual(nb.version, version);
    assert.strictEqual(nb.isDirty, false);
  });
  test('setGroupColor pins the hash color of an unstored group', async () => {
    const { nb } = await openSample({}, [['group:ext'], undefined, undefined]);
    assert.strictEqual(await setGroupColor(nb, 'ext', hashColor('ext')), true);
    assert.deepStrictEqual(getColorMap(nb), { ext: hashColor('ext') });
  });
  test('setGroupColor is a no-op for an absent group', async () => {
    const { nb } = await openSample();
    const version = nb.version;
    assert.strictEqual(await setGroupColor(nb, 'missing', '#12AB34'), true);
    assert.strictEqual(nb.version, version);
    assert.strictEqual(nb.isDirty, false);
  });
  test('external group tag uses hash color', async () => {
    const { nb } = await openSample({}, [['group:external'], undefined, undefined]);
    assert.strictEqual(colorForCell(nb.cellAt(0)), hashColor('external'));
    assert.strictEqual(colorForCell(nb.cellAt(1)), undefined);
  });
  test('adding cells to an uncolored group keeps its color', async () => {
    const { nb } = await openSample({}, [['group:ext'], undefined, undefined]);
    const [c0, c1] = nb.getCells();
    const shown = colorForCell(c0);
    await assignGroup([c1], 'ext');
    assert.strictEqual(colorForCell(c0), shown);
    assert.strictEqual(colorForCell(c1), shown);
  });
  test('new group avoids colors shown by uncolored groups', async () => {
    const ext = Array.from({ length: 50 }, (_, i) => `ext${i}`).find(n => hashColor(n) === '#2A78D6')!;
    const { nb } = await openSample({}, [[`group:${ext}`], undefined, undefined]);
    await assignGroup([nb.cellAt(1)], 'prep');
    assert.strictEqual(getColorMap(nb).prep, '#EB6834');
  });
  test('rename onto an uncolored group keeps its color', async () => {
    const { nb } = await openSample({}, [['group:ext'], undefined, undefined]);
    const [c0, c1] = nb.getCells();
    const shown = colorForCell(c0);
    await assignGroup([c1], 'a');
    await renameGroup(nb, 'a', 'ext');
    assert.strictEqual(colorForCell(c1), shown);
  });
  test('colorForGroup uses the recorded color, else the hash', async () => {
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#123456' } } });
    assert.strictEqual(colorForGroup(nb, 'a'), '#123456');
    // Must not read Object.prototype.constructor.
    assert.strictEqual(colorForGroup(nb, 'constructor'), hashColor('constructor'));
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
    const { nb } = await openSample({ jupyter_grouping: { colors: { x: 99, y: 'red', z: '#12345', w: '#30a46c', v: 3 } } });
    assert.deepStrictEqual(getColorMap(nb), { w: '#30A46C', v: '#008300' });
  });
  test('legacy slot numbers map to presets and are rewritten as hex', async () => {
    const { nb, file } = await openSample({ jupyter_grouping: { colors: { a: 4 } } }, [['group:a'], undefined, undefined]);
    assert.strictEqual(colorForCell(nb.cellAt(0)), '#6250D6');
    await assignGroup([nb.cellAt(1)], 'a');
    await nb.save();
    assert.deepStrictEqual(JSON.parse(fs.readFileSync(file, 'utf8')).metadata.jupyter_grouping, { colors: { a: '#6250D6' } });
  });
});

suite('runs', () => {
  suiteTeardown(cleanupSamples);

  test('startsRun', async () => {
    const { nb } = await openSample(
      {},
      [['group:a'], ['group:a'], ['group:a'], ['group:b']],
      ['code', 'markdown', 'code', 'code'],
    );
    assert.deepStrictEqual(nb.getCells().map(startsRun), [true, false, false, true]);
  });
});

suite('group queries', () => {
  suiteTeardown(cleanupSamples);


  test('ungroupAll removes the group and its color', async () => {
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#111111' } } }, [['group:a'], ['group:b'], ['group:a']]);
    assert.strictEqual(await ungroupAll(nb, 'a'), true);
    assert.deepStrictEqual(listGroups(nb), ['b']);
    assert.strictEqual(getColorMap(nb).a, undefined);
  });
});
