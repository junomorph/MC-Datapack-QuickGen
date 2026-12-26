import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  appendCommandLine,
  buildScoreboardAddCommand,
  extractScoreboardObjectives,
  findObjectiveAtSelection,
  formatDisplayName,
  insertCommandLine,
  isObjectiveDefined,
} from '../core/scoreboardParser';

describe('scoreboardParser', () => {
  it('extracts objectives from scoreboard commands including operation', () => {
    const m1 = extractScoreboardObjectives('scoreboard players set @s my_timer 10');
    assert.deepEqual(
      m1.map((m) => [m.name, m.source]),
      [['my_timer', 'scoreboard']]
    );

    const m2 = extractScoreboardObjectives('scoreboard players operation @s hp -= #dmg damage_val');
    assert.deepEqual(
      m2.map((m) => [m.name, m.source]),
      [
        ['hp', 'scoreboard'],
        ['damage_val', 'scoreboard'],
      ]
    );

    const m3 = extractScoreboardObjectives('scoreboard objectives setdisplay sidebar game.score');
    assert.deepEqual(
      m3.map((m) => m.name),
      ['game.score']
    );

    const m4 = extractScoreboardObjectives('scoreboard players display numberformat @s coin_count blank');
    assert.deepEqual(
      m4.map((m) => m.name),
      ['coin_count']
    );
  });

  it('extracts objectives from execute subcommands and chained run', () => {
    const line =
      'execute as @e[type=armor_stand, tag="my tag", scores={state=1..3, ready=1}] if score @s hp <= @p max_hp store result score #tmp calc_out run scoreboard players add @s tick_count 1';
    const matches = extractScoreboardObjectives(line);
    assert.deepEqual(
      matches.map((m) => [m.name, m.source]),
      [
        ['state', 'selector'],
        ['ready', 'selector'],
        ['hp', 'execute'],
        ['max_hp', 'execute'],
        ['calc_out', 'execute'],
        ['tick_count', 'scoreboard'],
      ]
    );
  });

  it('extracts objectives from trigger and JSON/SNBT score text components', () => {
    assert.deepEqual(
      extractScoreboardObjectives('trigger open_menu set 1').map((m) => [m.name, m.source]),
      [['open_menu', 'trigger']]
    );

    const tellraw = 'tellraw @a ["HP: ",{"score":{"name":"@s","objective":"player_hp"}}]';
    assert.deepEqual(
      extractScoreboardObjectives(tellraw).map((m) => [m.name, m.source]),
      [['player_hp', 'json-score']]
    );
  });

  it('strictly matches only when cursor or selection is on the objective token', () => {
    const line = 'scoreboard players set @s my_score 42';
    const objStart = line.indexOf('my_score');
    const objEnd = objStart + 'my_score'.length;

    // Cursor inside / at boundary of objective -> matches
    assert.equal(findObjectiveAtSelection(line, objStart, objStart)?.name, 'my_score');
    assert.equal(findObjectiveAtSelection(line, objStart + 3, objStart + 3)?.name, 'my_score');
    assert.equal(findObjectiveAtSelection(line, objEnd, objEnd)?.name, 'my_score');

    // Exact selection of objective -> matches
    assert.equal(findObjectiveAtSelection(line, objStart, objEnd)?.name, 'my_score');

    // Cursor on command, target, or value -> undefined
    assert.equal(findObjectiveAtSelection(line, 0, 0), undefined);
    assert.equal(findObjectiveAtSelection(line, line.indexOf('@s'), line.indexOf('@s')), undefined);
    assert.equal(findObjectiveAtSelection(line, line.indexOf('42'), line.indexOf('42')), undefined);

    // Selecting entire line -> undefined
    assert.equal(findObjectiveAtSelection(line, 0, line.length), undefined);
  });

  it('formats displayName and builds scoreboard objectives add commands', () => {
    assert.equal(formatDisplayName(''), undefined);
    assert.equal(formatDisplayName('   '), undefined);
    assert.equal(formatDisplayName('Player HP'), '"Player HP"');
    assert.equal(formatDisplayName('"Already Quoted"'), '"Already Quoted"');
    assert.equal(formatDisplayName('{"text":"HP","color":"red"}'), '{"text":"HP","color":"red"}');
    assert.equal(formatDisplayName('["A","B"]'), '["A","B"]');

    assert.equal(
      buildScoreboardAddCommand('my_score', 'dummy'),
      'scoreboard objectives add my_score dummy'
    );
    assert.equal(
      buildScoreboardAddCommand('my_score', 'deathCount', 'Deaths'),
      'scoreboard objectives add my_score deathCount "Deaths"'
    );
  });

  it('detects existing objective definitions and appends cleanly preserving EOL', () => {
    const content = '# setup\nscoreboard objectives add existing_obj dummy\n';
    assert.equal(isObjectiveDefined(content, 'existing_obj'), true);
    assert.equal(isObjectiveDefined(content, 'existing'), false);
    assert.equal(isObjectiveDefined('# scoreboard objectives add commented dummy\n', 'commented'), false);

    assert.equal(appendCommandLine('', 'scoreboard objectives add a dummy'), 'scoreboard objectives add a dummy\n');
    assert.equal(
      appendCommandLine('say hi\r\n', 'scoreboard objectives add a dummy'),
      'say hi\r\nscoreboard objectives add a dummy\r\n'
    );
    assert.equal(
      appendCommandLine('say hi', 'scoreboard objectives add a dummy'),
      'say hi\nscoreboard objectives add a dummy\n'
    );
  });

  it('inserts command lines at start, end, or a specific 1-based line number', () => {
    const cmd = 'scoreboard objectives add x dummy';
    const sample = '# header\nsay one\nsay two\n';

    assert.equal(
      insertCommandLine(sample, cmd, 'start'),
      `${cmd}\n# header\nsay one\nsay two\n`
    );
    assert.equal(
      insertCommandLine(sample, cmd, 'end'),
      `# header\nsay one\nsay two\n${cmd}\n`
    );
    assert.equal(
      insertCommandLine(sample, cmd, 'line', 1),
      `${cmd}\n# header\nsay one\nsay two\n`
    );
    assert.equal(
      insertCommandLine(sample, cmd, 'line', 2),
      `# header\n${cmd}\nsay one\nsay two\n`
    );
    assert.equal(
      insertCommandLine(sample, cmd, 'line', 3),
      `# header\nsay one\n${cmd}\nsay two\n`
    );
    // Beyond total line count -> appends at end
    assert.equal(
      insertCommandLine(sample, cmd, 'line', 99),
      `# header\nsay one\nsay two\n${cmd}\n`
    );
    // Preserves CRLF
    assert.equal(
      insertCommandLine('a\r\nb\r\n', cmd, 'line', 2),
      `a\r\n${cmd}\r\nb\r\n`
    );
    // Empty file
    assert.equal(insertCommandLine('', cmd, 'start'), `${cmd}\n`);
    assert.equal(insertCommandLine('', cmd, 'line', 5), `${cmd}\n`);
  });
});
