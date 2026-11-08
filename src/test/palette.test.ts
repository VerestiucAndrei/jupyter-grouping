import * as assert from 'assert';
import * as vscode from 'vscode';
import { PRESETS, parseColor, themed, hashColor, nextFreeColor, colorName, shownColor } from '../palette';

const names = Array.from({ length: 100 }, (_, i) => `g${i}`);
const lights = PRESETS.map(p => p.light);

suite('palette', () => {
  test('parseColor', () => {
    assert.strictEqual(parseColor(1), '#2A78D6');
    assert.strictEqual(parseColor(4), '#6250D6'); // old Purple -> Violet
    assert.strictEqual(parseColor(7), '#1BAF7A'); // old Teal -> Aqua
    assert.strictEqual(parseColor('#30a46c'), '#30A46C');
    for (const v of [0, 9, 1.5, 'red', '#12345', '#1234567', null, undefined]) assert.strictEqual(parseColor(v), undefined);
  });
  test('themed', () => {
    assert.deepStrictEqual(themed('#2A78D6'), { light: '#2A78D6', dark: '#3987E5' });
    assert.deepStrictEqual(themed('#123456'), { light: '#123456', dark: '#123456' });
  });
  test('hashColor is a deterministic preset and spreads', () => {
    for (const n of names) {
      assert.strictEqual(hashColor(n), hashColor(n));
      assert.ok(lights.includes(hashColor(n)));
    }
    assert.strictEqual(new Set(names.map(hashColor)).size, PRESETS.length);
  });
  test('nextFreeColor', () => {
    assert.strictEqual(nextFreeColor(new Set(), 'x'), '#2A78D6');
    assert.strictEqual(nextFreeColor(new Set(['#2A78D6', '#EB6834']), 'x'), '#1BAF7A');
    assert.strictEqual(nextFreeColor(new Set(lights), 'x'), hashColor('x'));
  });
  test('shownColor', () => {
    assert.strictEqual(shownColor('#2A78D6', vscode.ColorThemeKind.Dark), '#3987E5');
    assert.strictEqual(shownColor('#2A78D6', vscode.ColorThemeKind.HighContrast), '#3987E5');
    assert.strictEqual(shownColor('#2A78D6', vscode.ColorThemeKind.Light), '#2A78D6');
    assert.strictEqual(shownColor('#2A78D6', vscode.ColorThemeKind.HighContrastLight), '#2A78D6');
    assert.strictEqual(shownColor('#123456', vscode.ColorThemeKind.Dark), '#123456');
  });
  test('colorName', () => {
    assert.strictEqual(colorName('#2A78D6'), 'Blue');
    assert.strictEqual(colorName('#123456'), '#123456');
  });
});

suite('look settings', () => {
  test('look settings default to bar and name', () => {
    const props = require('../../package.json').contributes.configuration.properties;
    assert.strictEqual(props['jupyterGrouping.show.bar'].default, true);
    assert.strictEqual(props['jupyterGrouping.show.tint'].default, false);
    assert.strictEqual(props['jupyterGrouping.show.name'].default, true);
  });
});
