import * as assert from 'assert';
import { SLOT_COUNT, PALETTE_NAMES, PALETTE_HEX, isSlot, colorId, hashSlot, nextFreeSlot } from '../palette';

const names = Array.from({ length: 100 }, (_, i) => `g${i}`);

suite('palette', () => {
  test('hashSlot is deterministic and in range', () => {
    for (const n of names) {
      assert.strictEqual(hashSlot(n), hashSlot(n));
      assert.ok(isSlot(hashSlot(n)));
    }
  });
  test('hashSlot spreads names over every slot', () =>
    assert.strictEqual(new Set(names.map(hashSlot)).size, SLOT_COUNT));
  test('nextFreeSlot', () => {
    assert.strictEqual(nextFreeSlot(new Set(), 'x'), 1);
    assert.strictEqual(nextFreeSlot(new Set([1, 2, 4]), 'x'), 3);
    assert.strictEqual(nextFreeSlot(new Set([1, 2, 3, 4, 5, 6, 7, 8]), 'x'), hashSlot('x'));
  });
  test('isSlot', () => {
    for (const v of [1, 8]) assert.ok(isSlot(v));
    for (const v of [0, 9, 1.5, '1', null, undefined]) assert.ok(!isSlot(v));
  });
  test('package.json contributes every color the painter uses', () => {
    const colors: { id: string; defaults: { dark: string } }[] = require('../../package.json').contributes.colors;
    assert.deepStrictEqual(colors.map(c => c.id), Array.from({ length: SLOT_COUNT }, (_, i) => colorId(i + 1)));
    // The gutter stripe uses PALETTE_HEX directly, so the tint must be the same hue.
    colors.forEach((c, i) => assert.ok(c.defaults.dark.startsWith(PALETTE_HEX[i]), c.id));
    assert.strictEqual(PALETTE_NAMES.length, SLOT_COUNT);
    assert.strictEqual(PALETTE_HEX.length, SLOT_COUNT);
  });
});
