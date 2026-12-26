import * as assert from 'node:assert/strict';
import * as path from 'node:path';
import { describe, it } from 'node:test';
import {
  inferResourceTypeFromFilePath,
  parseResourceId,
  resolveResourceFilePath,
} from '../core/registry';

describe('registry', () => {
  describe('parseResourceId', () => {
    it('parses explicit namespace and path', () => {
      assert.deepEqual(parseResourceId('my_pack:combat/attack'), {
        raw: 'my_pack:combat/attack',
        isTag: false,
        namespace: 'my_pack',
        path: 'combat/attack',
      });
    });

    it('defaults omitted namespace to minecraft', () => {
      assert.deepEqual(parseResourceId('foo/bar'), {
        raw: 'foo/bar',
        isTag: false,
        namespace: 'minecraft',
        path: 'foo/bar',
      });
    });

    it('parses tag references starting with #', () => {
      assert.deepEqual(parseResourceId('#minecraft:tick'), {
        raw: '#minecraft:tick',
        isTag: true,
        namespace: 'minecraft',
        path: 'tick',
      });
    });

    it('rejects macro variables, path traversal, and invalid characters', () => {
      assert.equal(parseResourceId('ns:path/$(var)'), undefined);
      assert.equal(parseResourceId('ns:../escape'), undefined);
      assert.equal(parseResourceId('ns:/leading'), undefined);
      assert.equal(parseResourceId('ns:trailing/'), undefined);
      assert.equal(parseResourceId('UpperCase:foo'), undefined);
      assert.equal(parseResourceId('a:b:c'), undefined);
    });
  });

  describe('resolveResourceFilePath', () => {
    const root = path.resolve('/workspace/pack');

    it('resolves singular 1.21+ paths', () => {
      const ref = parseResourceId('demo:sub/init')!;
      const resolved = resolveResourceFilePath(root, ref, 'function', 'singular');
      assert.equal(resolved.relativePath, 'data/demo/function/sub/init.mcfunction');
      assert.equal(resolved.relativeDirUnderNamespace, 'function/sub');
    });

    it('resolves plural 1.20.6- paths', () => {
      const ref = parseResourceId('#demo:events/tick')!;
      const resolved = resolveResourceFilePath(root, ref, 'tags/function', 'plural');
      assert.equal(resolved.relativePath, 'data/demo/tags/functions/events/tick.json');
      assert.equal(resolved.relativeDirUnderNamespace, 'tags/functions/events');
    });
  });

  describe('inferResourceTypeFromFilePath', () => {
    const root = path.resolve('/workspace/pack');

    it('infers singular, plural, and nested tag resource types', () => {
      assert.equal(
        inferResourceTypeFromFilePath(path.join(root, 'data/ns/tags/function/tick.json'), root),
        'tags/function'
      );
      assert.equal(
        inferResourceTypeFromFilePath(path.join(root, 'data/ns/tags/functions/tick.json'), root),
        'tags/function'
      );
      assert.equal(
        inferResourceTypeFromFilePath(path.join(root, 'data/ns/tags/worldgen/biome/custom.json'), root),
        'tags/worldgen/biome'
      );
      assert.equal(
        inferResourceTypeFromFilePath(path.join(root, 'data/ns/loot_tables/chests/a.json'), root),
        'loot_table'
      );
      assert.equal(
        inferResourceTypeFromFilePath(path.join(root, 'data/ns/advancement/root.json'), root),
        'advancement'
      );
    });
  });
});
