import * as assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import {
  extractJsonResourceReferences,
  extractMcfunctionResourceReferences,
} from '../core/resourceParser';

describe('resourceParser - mcfunction', () => {
  it('extracts function and function tag references', () => {
    const r1 = extractMcfunctionResourceReferences('function my_ns:sub/run');
    assert.equal(r1.length, 1);
    assert.equal(r1[0].namespace, 'my_ns');
    assert.equal(r1[0].path, 'sub/run');
    assert.equal(r1[0].resourceType, 'function');

    const r2 = extractMcfunctionResourceReferences('  /function #my_ns:tick');
    assert.equal(r2.length, 1);
    assert.equal(r2[0].isTag, true);
    assert.equal(r2[0].resourceType, 'tags/function');

    // Omitted namespace defaults to minecraft
    const r3 = extractMcfunctionResourceReferences('function helper/init');
    assert.equal(r3.length, 1);
    assert.equal(r3[0].namespace, 'minecraft');
    assert.equal(r3[0].path, 'helper/init');
    assert.equal(r3[0].resourceType, 'function');
  });

  it('extracts multiple references from chained execute and selectors', () => {
    const line =
      'execute as @a[predicate=!my_ns:is_dead, advancements={my_ns:story/start=true}, type=#my_ns:bosses] if predicate my_ns:in_arena run function my_ns:combat/tick';
    const refs = extractMcfunctionResourceReferences(line);
    assert.deepEqual(
      refs.map((r) => [r.raw, r.resourceType]),
      [
        ['my_ns:is_dead', 'predicate'],
        ['my_ns:story/start', 'advancement'],
        ['#my_ns:bosses', 'tags/entity_type'],
        ['my_ns:in_arena', 'predicate'],
        ['my_ns:combat/tick', 'function'],
      ]
    );
  });

  it('preserves context type when only the resource ID is selected', () => {
    const line = 'execute if predicate ns:check run loot give @s loot ns:chests/reward';
    const target = 'ns:chests/reward';
    const start = line.indexOf(target);
    const refs = extractMcfunctionResourceReferences(line, start, start + target.length);
    assert.equal(refs.length, 1);
    assert.equal(refs[0].raw, 'ns:chests/reward');
    assert.equal(refs[0].resourceType, 'loot_table');
  });

  it('handles schedule, item modify, recipe, advancement, dialog, damage', () => {
    assert.equal(
      extractMcfunctionResourceReferences('schedule function ns:delayed 20t append')[0]?.resourceType,
      'function'
    );
    assert.equal(
      extractMcfunctionResourceReferences('item modify entity @s weapon.mainhand ns:upgrade')[0]?.resourceType,
      'item_modifier'
    );
    assert.equal(
      extractMcfunctionResourceReferences('advancement grant @s only ns:chapter1/clear')[0]?.resourceType,
      'advancement'
    );
    assert.equal(
      extractMcfunctionResourceReferences('recipe give @s ns:magic_sword')[0]?.resourceType,
      'recipe'
    );
    assert.equal(
      extractMcfunctionResourceReferences('dialog show @s ns:intro')[0]?.resourceType,
      'dialog'
    );
    assert.equal(
      extractMcfunctionResourceReferences('damage @s 5 ns:laser')[0]?.resourceType,
      'damage_type'
    );
  });

  it('detects tag resource types from execute if/unless items, block, biome, function, and vanilla commands', () => {
    const r1 = extractMcfunctionResourceReferences(
      'execute if items entity @s weapon.mainhand #my_ns:swords[minecraft:custom_data={a:1}] run function my_ns:slash'
    );
    assert.deepEqual(
      r1.map((r) => [r.raw, r.resourceType]),
      [
        ['#my_ns:swords', 'tags/item'],
        ['my_ns:slash', 'function'],
      ]
    );

    const r2 = extractMcfunctionResourceReferences(
      'execute unless items block ~ ~ ~ container.0 !#my_ns:fuels|#my_ns:logs if block ~ ~-1 ~ #my_ns:solid[powered=true] if dimension my_ns:void run clear @s #my_ns:junk'
    );
    assert.deepEqual(
      r2.map((r) => [r.raw, r.resourceType]),
      [
        ['#my_ns:fuels', 'tags/item'],
        ['#my_ns:logs', 'tags/item'],
        ['#my_ns:solid', 'tags/block'],
        ['my_ns:void', 'dimension'],
        ['#my_ns:junk', 'tags/item'],
      ]
    );

    assert.deepEqual(
      extractMcfunctionResourceReferences('fill ~ ~ ~ ~5 ~5 ~5 air replace #my_ns:breakable').map((r) => [
        r.raw,
        r.resourceType,
      ]),
      [['#my_ns:breakable', 'tags/block']]
    );

    assert.deepEqual(
      extractMcfunctionResourceReferences('clone ~ ~ ~ ~2 ~2 ~2 ~5 ~ ~ filtered #my_ns:copyable').map((r) => [
        r.raw,
        r.resourceType,
      ]),
      [['#my_ns:copyable', 'tags/block']]
    );
  });

  it('does not confuse execute score objectives named "in" or "run" with subcommands', () => {
    const refs = extractMcfunctionResourceReferences(
      'execute store result score @s in if score @s run matches 1.. run function ns:after_score'
    );
    assert.deepEqual(
      refs.map((r) => [r.raw, r.resourceType]),
      [['ns:after_score', 'function']]
    );
  });

  it('ignores comments, macro variables, scoreboard criteria, and SNBT numbers', () => {
    assert.equal(extractMcfunctionResourceReferences('# function ns:commented').length, 0);
    assert.equal(extractMcfunctionResourceReferences('$function ns:dynamic/$(name)').length, 0);
    assert.equal(
      extractMcfunctionResourceReferences('scoreboard objectives add use_stick minecraft.used:minecraft.carrot_on_a_stick').length,
      0
    );
    assert.equal(
      extractMcfunctionResourceReferences('summon armor_stand ~ ~ ~ {Invisible:1b, age:0, active:true}').length,
      0
    );
  });
});

describe('resourceParser - json', () => {
  it('infers function and tag references inside tags/function JSON', () => {
    const json = `{
  "values": [
    "my_ns:tick",
    "#my_ns:sub_ticks"
  ]
}`;
    const line2 = extractJsonResourceReferences(json, 2, undefined, undefined, 'tags/function');
    assert.equal(line2.length, 1);
    assert.equal(line2[0].raw, 'my_ns:tick');
    assert.equal(line2[0].resourceType, 'function');

    const line3 = extractJsonResourceReferences(json, 3, undefined, undefined, 'tags/function');
    assert.equal(line3.length, 1);
    assert.equal(line3[0].raw, '#my_ns:sub_ticks');
    assert.equal(line3[0].resourceType, 'tags/function');
  });

  it('infers advancement parent and rewards references', () => {
    const json = `{
  "parent": "my_ns:root",
  "rewards": {
    "function": "my_ns:reward_fn",
    "loot": [
      "my_ns:chests/bonus"
    ],
    "recipes": [
      "my_ns:special_craft"
    ]
  }
}`;
    assert.equal(
      extractJsonResourceReferences(json, 1, undefined, undefined, 'advancement')[0]?.resourceType,
      'advancement'
    );
    assert.equal(
      extractJsonResourceReferences(json, 3, undefined, undefined, 'advancement')[0]?.resourceType,
      'function'
    );
    assert.equal(
      extractJsonResourceReferences(json, 5, undefined, undefined, 'advancement')[0]?.resourceType,
      'loot_table'
    );
    assert.equal(
      extractJsonResourceReferences(json, 8, undefined, undefined, 'advancement')[0]?.resourceType,
      'recipe'
    );
  });

  it('infers predicate reference and loot_table reference via sibling keys', () => {
    const json = `{
  "pools": [
    {
      "conditions": [
        {
          "condition": "minecraft:reference",
          "name": "my_ns:is_night"
        }
      ],
      "entries": [
        {
          "type": "minecraft:loot_table",
          "value": "my_ns:sub_table"
        }
      ]
    }
  ]
}`;
    assert.equal(
      extractJsonResourceReferences(json, 6, undefined, undefined, 'loot_table')[0]?.resourceType,
      'predicate'
    );
    assert.equal(
      extractJsonResourceReferences(json, 12, undefined, undefined, 'loot_table')[0]?.resourceType,
      'loot_table'
    );
  });

  it('infers tag resource types in predicate and recipe JSON files', () => {
    const predJson = `{
  "condition": "minecraft:entity_properties",
  "entity": "this",
  "predicate": {
    "type": "#my_ns:bosses",
    "equipment": {
      "mainhand": {
        "items": "#my_ns:weapons"
      }
    },
    "location": {
      "block": {
        "blocks": "#my_ns:altars"
      },
      "biomes": "#my_ns:cursed",
      "fluid": "#my_ns:lava_like"
    }
  }
}`;
    assert.equal(
      extractJsonResourceReferences(predJson, 4, undefined, undefined, 'predicate')[0]?.resourceType,
      'tags/entity_type'
    );
    assert.equal(
      extractJsonResourceReferences(predJson, 7, undefined, undefined, 'predicate')[0]?.resourceType,
      'tags/item'
    );
    assert.equal(
      extractJsonResourceReferences(predJson, 12, undefined, undefined, 'predicate')[0]?.resourceType,
      'tags/block'
    );
    assert.equal(
      extractJsonResourceReferences(predJson, 14, undefined, undefined, 'predicate')[0]?.resourceType,
      'tags/worldgen/biome'
    );
    assert.equal(
      extractJsonResourceReferences(predJson, 15, undefined, undefined, 'predicate')[0]?.resourceType,
      'tags/fluid'
    );

    const recipeJson = `{
  "type": "minecraft:crafting_shapeless",
  "ingredients": [
    { "tag": "my_ns:planks" },
    "#my_ns:sticks"
  ]
}`;
    assert.equal(
      extractJsonResourceReferences(recipeJson, 3, undefined, undefined, 'recipe')[0]?.resourceType,
      'tags/item'
    );
    assert.equal(
      extractJsonResourceReferences(recipeJson, 4, undefined, undefined, 'recipe')[0]?.resourceType,
      'tags/item'
    );
  });
});
