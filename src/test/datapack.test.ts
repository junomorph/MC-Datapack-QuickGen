import * as assert from 'node:assert/strict';
import * as fs from 'node:fs';
import * as os from 'node:os';
import * as path from 'node:path';
import { afterEach, describe, it } from 'node:test';
import {
  detectFolderConvention,
  findDatapackRoots,
  resolveScoreboardTargetFile,
} from '../core/datapack';

const tempDirs: string[] = [];

function makeTempDir(): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'mc-dp-quickgen-test-'));
  tempDirs.push(dir);
  return dir;
}

afterEach(() => {
  while (tempDirs.length > 0) {
    const dir = tempDirs.pop()!;
    fs.rmSync(dir, { recursive: true, force: true });
  }
});

describe('datapack detection', () => {
  it('detects singular vs plural from pack.mcmeta pack_format and min_format', () => {
    const dir1 = makeTempDir();
    fs.writeFileSync(path.join(dir1, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 48 } }));
    assert.equal(detectFolderConvention(dir1, 'auto'), 'singular');

    const dir2 = makeTempDir();
    fs.writeFileSync(path.join(dir2, 'pack.mcmeta'), JSON.stringify({ pack: { pack_format: 41 } }));
    assert.equal(detectFolderConvention(dir2, 'auto'), 'plural');

    const dir3 = makeTempDir();
    fs.writeFileSync(
      path.join(dir3, 'pack.mcmeta'),
      JSON.stringify({ pack: { min_format: [88, 0], max_format: [88, 0] } })
    );
    assert.equal(detectFolderConvention(dir3, 'auto'), 'singular');

    // Manual override always wins
    assert.equal(detectFolderConvention(dir2, 'singular'), 'singular');
    assert.equal(detectFolderConvention(dir1, 'plural'), 'plural');
  });

  it('falls back to spyglass.json env.gameVersion when pack.mcmeta is absent', () => {
    const dir = makeTempDir();
    fs.writeFileSync(
      path.join(dir, 'spyglass.json'),
      JSON.stringify({ env: { gameVersion: '1.20.4' } })
    );
    assert.equal(detectFolderConvention(dir, 'auto'), 'plural');

    fs.writeFileSync(
      path.join(dir, 'spyglass.json'),
      JSON.stringify({ env: { gameVersion: '1.21.4' } })
    );
    assert.equal(detectFolderConvention(dir, 'auto'), 'singular');
  });

  it('walks upward from active file to find nearest pack.mcmeta', () => {
    const ws = makeTempDir();
    const packDir = path.join(ws, 'datapacks', 'cool_pack');
    const fnFile = path.join(packDir, 'data', 'cool', 'function', 'main.mcfunction');
    fs.mkdirSync(path.dirname(fnFile), { recursive: true });
    fs.writeFileSync(path.join(packDir, 'pack.mcmeta'), '{"pack":{"pack_format":48}}');
    fs.writeFileSync(fnFile, '');

    const roots = findDatapackRoots(fnFile, [ws], '');
    assert.deepEqual(roots, [packDir]);
  });

  it('resolves scoreboardTargetFile in both resource ID and relative path formats', () => {
    const packRoot = makeTempDir();

    const byIdSingular = resolveScoreboardTargetFile('my_ns:init/scores', packRoot, packRoot, 'singular');
    assert.equal(byIdSingular?.relativePath, 'data/my_ns/function/init/scores.mcfunction');
    assert.equal(byIdSingular?.namespace, 'my_ns');

    const byIdPlural = resolveScoreboardTargetFile('my_ns:load', packRoot, packRoot, 'plural');
    assert.equal(byIdPlural?.relativePath, 'data/my_ns/functions/load.mcfunction');

    const byRelPath = resolveScoreboardTargetFile(
      'data/custom/function/setup.mcfunction',
      packRoot,
      packRoot,
      'singular'
    );
    assert.equal(byRelPath?.relativePath, 'data/custom/function/setup.mcfunction');
    assert.equal(byRelPath?.namespace, 'custom');
    assert.equal(byRelPath?.relativeDirUnderNamespace, 'function');

    // Tags are not valid scoreboard target files
    assert.equal(resolveScoreboardTargetFile('#my_ns:load', packRoot, packRoot, 'singular'), undefined);
  });
});
