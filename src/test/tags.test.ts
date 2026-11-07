import * as assert from 'assert';
import { groupFromTags, withGroup, validateGroupName } from '../tags';

suite('tags', () => {
  test('groupFromTags first wins', () =>
    assert.strictEqual(groupFromTags(['x', 'group:prep', 'group:other']), 'prep'));
  test('groupFromTags ignores empty name', () =>
    assert.strictEqual(groupFromTags(['group:']), undefined));
  test('groupFromTags tolerates junk', () => {
    assert.strictEqual(groupFromTags(undefined), undefined);
    assert.strictEqual(groupFromTags('group:prep'), undefined);
    assert.strictEqual(groupFromTags([42, 'group:a']), 'a');
  });
  test('withGroup replaces every group tag', () =>
    assert.deepStrictEqual(withGroup(['keep', 'group:old', 'group:older'], 'new'), ['keep', 'group:new']));
  test('withGroup removes', () =>
    assert.deepStrictEqual(withGroup(['keep', 'group:old'], undefined), ['keep']));
  test('withGroup tolerates junk', () => {
    assert.deepStrictEqual(withGroup(undefined, 'a'), ['group:a']);
    assert.deepStrictEqual(withGroup('group:x', 'a'), ['group:a']);
    assert.deepStrictEqual(withGroup([42, 'keep'], undefined), ['keep']);
  });
  test('validateGroupName', () => {
    assert.strictEqual(validateGroupName('prep'), undefined);
    assert.strictEqual(validateGroupName(''), 'Group name cannot be empty');
    assert.strictEqual(validateGroupName('a b'), 'Group name cannot contain spaces or commas');
    assert.strictEqual(validateGroupName('a,b'), 'Group name cannot contain spaces or commas');
  });
});
