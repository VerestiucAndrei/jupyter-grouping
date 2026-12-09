import * as assert from 'assert';
import * as vscode from 'vscode';
import { openSample, cleanupSamples } from './fixture';
import { colorAnchor, pickerCell, openColorPicker } from '../nativePicker';
import { getColorMap } from '../notebookGroups';
import { shownColor } from '../palette';

const doc = (content: string) => vscode.workspace.openTextDocument({ content });
async function activate(): Promise<void> {
  const pkg = require('../../package.json');
  await vscode.extensions.all.find(e => e.packageJSON.name === pkg.name)!.activate();
}
const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));
const toHex = (c: vscode.Color) =>
  '#' + [c.red, c.green, c.blue].map(v => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase();

// Group a: a heading, a blank code cell, then two code cells with text; group b is markdown only.
const groupNb = () =>
  openSample(
    {},
    [['group:a'], ['group:a'], ['group:a'], ['group:b'], ['group:a']],
    ['markdown', 'code', 'code', 'markdown', 'code'],
    ['# H', '', 'z = 3', '# B', 'w = 4'],
  );

suite('nativePicker', () => {
  suiteTeardown(cleanupSamples);
  teardown(() => vscode.commands.executeCommand('workbench.action.closeAllEditors'));

  test('colorAnchor', async () => {
    assert.deepStrictEqual(colorAnchor(await doc('x = 1')), new vscode.Range(0, 0, 0, 1));
    assert.deepStrictEqual(colorAnchor(await doc('\n  \n  y = 2')), new vscode.Range(2, 2, 2, 3));
    assert.strictEqual(colorAnchor(await doc('')), undefined);
    assert.strictEqual(colorAnchor(await doc('  \n\t')), undefined);
    assert.deepStrictEqual(colorAnchor(await doc('\u{1D465} = 1')), new vscode.Range(0, 0, 0, 2)); // one code point
  });
  test('pickerCell', async () => {
    const { nb } = await groupNb();
    assert.strictEqual(pickerCell(nb, 'a')?.index, 2);
    assert.strictEqual(pickerCell(nb, 'a', nb.cellAt(4))?.index, 4);
    assert.strictEqual(pickerCell(nb, 'a', nb.cellAt(1))?.index, 2); // preferred cell is blank
    assert.strictEqual(pickerCell(nb, 'a', nb.cellAt(3))?.index, 2); // preferred cell is another group
    assert.strictEqual(pickerCell(nb, 'b'), undefined);
  });
  test('pickerCell respects editor.colorDecorators', async () => {
    const { nb } = await groupNb();
    const editor = vscode.workspace.getConfiguration('editor');
    await editor.update('colorDecorators', false, vscode.ConfigurationTarget.Global);
    try {
      assert.strictEqual(pickerCell(nb, 'a'), undefined);
    } finally {
      await editor.update('colorDecorators', undefined, vscode.ConfigurationTarget.Global);
    }
  });
  test('picker reports a color only while open and never edits text', async () => {
    const pkg = require('../../package.json');
    await vscode.extensions.all.find(e => e.packageJSON.name === pkg.name)!.activate();
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#2A78D6' } } }, [['group:a']], ['code'], ['  x = 1']);
    const cell = nb.cellAt(0);
    const uri = cell.document.uri;
    const colors = () => vscode.commands.executeCommand<vscode.ColorInformation[]>('vscode.executeDocumentColorProvider', uri);
    await vscode.window.showNotebookDocument(nb); // cell text models exist only once the notebook is shown
    assert.deepStrictEqual(await colors(), []);

    await openColorPicker(cell);
    const found = await colors();
    assert.strictEqual(found.length, 1);
    assert.deepStrictEqual(found[0].range, new vscode.Range(0, 2, 0, 3));
    assert.strictEqual(toHex(found[0].color), shownColor('#2A78D6'));

    const present = (color: vscode.Color) =>
      vscode.commands.executeCommand<vscode.ColorPresentation[]>('vscode.executeColorPresentationProvider', color, {
        uri,
        range: found[0].range,
      });
    const [presentation] = await present(new vscode.Color(0, 1, 0, 1));
    assert.strictEqual(presentation.textEdit?.newText, 'x');
    await sleep(500);
    assert.strictEqual(getColorMap(nb).a, '#00FF00');
    assert.strictEqual(cell.document.getText(), '  x = 1');

    // Re-sending the color already shown (what the picker does when it opens) must not dirty the notebook.
    await nb.save();
    await present(new vscode.Color(0, 1, 0, 1));
    await sleep(500);
    assert.strictEqual(nb.isDirty, false);

    await vscode.window.showTextDocument(await doc('q'));
    await sleep(100);
    assert.deepStrictEqual(await colors(), []);
  });
  test('picker edit keeps an astral first character intact', async () => {
    await activate();
    const { nb } = await openSample({}, [['group:a']], ['code'], ['\u{1D465} = 1']);
    const cell = nb.cellAt(0);
    await vscode.window.showNotebookDocument(nb);
    await openColorPicker(cell);
    const [found] = await vscode.commands.executeCommand<vscode.ColorInformation[]>(
      'vscode.executeDocumentColorProvider',
      cell.document.uri,
    );
    const [presentation] = await vscode.commands.executeCommand<vscode.ColorPresentation[]>(
      'vscode.executeColorPresentationProvider',
      new vscode.Color(0, 1, 0, 1),
      { uri: cell.document.uri, range: found.range },
    );
    // Applied through the editor, like the picker does: half a surrogate pair would corrupt the character.
    const editor = vscode.window.visibleTextEditors.find(e => e.document === cell.document)!;
    await editor.edit(b => b.replace(presentation.textEdit!.range, presentation.textEdit!.newText));
    assert.strictEqual(cell.document.getText(), '\u{1D465} = 1');
  });
  test('built-in color swatches stay on in cells while no picker is open', async function () {
    // VS Code before 1.97 has its built-in swatches off by default (`false`, later `'auto'`): nothing to keep on.
    if (!vscode.workspace.getConfiguration('editor').get('defaultColorDecorators')) this.skip();
    await activate();
    const { nb } = await openSample({}, [['group:a']], ['code'], ['c = "#ff0000"']);
    await vscode.window.showNotebookDocument(nb);
    const found = await vscode.commands.executeCommand<vscode.ColorInformation[]>(
      'vscode.executeDocumentColorProvider',
      nb.cellAt(0).document.uri,
    );
    assert.strictEqual(found.length, 1);
  });
  test('the provider an open picker talks to stays registered after a write', async () => {
    const pkg = require('../../package.json');
    await vscode.extensions.all.find(e => e.packageJSON.name === pkg.name)!.activate();
    const { nb } = await openSample({ jupyter_grouping: { colors: { a: '#2A78D6' } } }, [['group:a']], ['code'], ['x = 1']);
    const cell = nb.cellAt(0);
    await vscode.window.showNotebookDocument(nb);
    // VS Code's picker keeps calling the provider it opened with; if that registration goes away,
    // later picks in the same picker silently do nothing.
    const languages = vscode.languages as { registerColorProvider: typeof vscode.languages.registerColorProvider };
    const register = languages.registerColorProvider;
    const lost: vscode.DocumentColorProvider[] = [];
    languages.registerColorProvider = (selector, provider) => {
      const registration = register(selector, provider);
      return new vscode.Disposable(() => {
        const reported = provider.provideDocumentColors(cell.document, new vscode.CancellationTokenSource().token);
        if (Array.isArray(reported) && reported.length > 0) lost.push(provider);
        registration.dispose();
      });
    };
    try {
      await openColorPicker(cell);
      const [found] = await vscode.commands.executeCommand<vscode.ColorInformation[]>(
        'vscode.executeDocumentColorProvider',
        cell.document.uri,
      );
      await vscode.commands.executeCommand('vscode.executeColorPresentationProvider', new vscode.Color(0, 1, 0, 1), {
        uri: cell.document.uri,
        range: found.range,
      });
      await sleep(500);
      assert.strictEqual(getColorMap(nb).a, '#00FF00');
      assert.deepStrictEqual(lost, []);
    } finally {
      languages.registerColorProvider = register;
    }
  });
});
