import * as assert from 'assert';
import { parseMessage } from '../colorPicker';

suite('colorPicker', () => {
  test('parseMessage accepts the protocol', () => {
    assert.deepStrictEqual(parseMessage({ type: 'setColor', group: 'a', color: '#123456' }), {
      type: 'setColor',
      group: 'a',
      color: '#123456',
    });
    assert.deepStrictEqual(parseMessage({ type: 'select', group: 'a' }), { type: 'select', group: 'a' });
    assert.deepStrictEqual(parseMessage({ type: 'rename', group: 'a', extra: 1 }), { type: 'rename', group: 'a' });
    assert.deepStrictEqual(parseMessage({ type: 'ready' }), { type: 'ready' });
  });
  test('parseMessage rejects junk', () => {
    const junk = [null, 'x', {}, { type: 'setColor', group: 'a' }, { type: 'rename' }, { type: 'rename', group: 3 }, { type: 'drop', group: 'a' }];
    for (const m of junk) assert.strictEqual(parseMessage(m), undefined, JSON.stringify(m));
  });
});
