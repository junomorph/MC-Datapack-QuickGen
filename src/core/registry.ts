import * as path from 'path';

export type FolderConvention = 'singular' | 'plural';
export type FolderConventionSetting = 'auto' | FolderConvention;

export type ResourceTypeId =
  | 'function'
  | 'advancement'
  | 'loot_table'
  | 'predicate'
  | 'item_modifier'
  | 'recipe'
  | 'damage_type'
  | 'enchantment'
  | 'enchantment_provider'
  | 'dialog'
  | 'dimension'
  | 'dimension_type'
  | 'chat_type'
  | 'jukebox_song'
  | 'painting_variant'
  | 'trim_material'
  | 'trim_pattern'
  | 'banner_pattern'
  | 'wolf_variant'
  | 'instrument'
  | 'worldgen/biome'
  | 'worldgen/configured_feature'
  | 'worldgen/placed_feature'
  | 'worldgen/noise_settings'
  | 'worldgen/structure'
  | 'worldgen/structure_set'
  | 'worldgen/template_pool'
  | 'worldgen/processor_list'
  | 'worldgen/density_function'
  | 'tags/function'
  | 'tags/block'
  | 'tags/item'
  | 'tags/entity_type'
  | 'tags/fluid'
  | 'tags/game_event'
  | 'tags/damage_type'
  | 'tags/enchantment'
  | 'tags/dialog'
  | 'tags/worldgen/biome'
  | 'tags/worldgen/structure';

export interface ResourceTypeDef {
  readonly id: ResourceTypeId;
  readonly singularDir: string;
  readonly pluralDir: string;
  readonly extension: '.mcfunction' | '.json';
  readonly isTag: boolean;
  readonly label: string;
}

export const RESOURCE_TYPES: readonly ResourceTypeDef[] = [
  { id: 'function', singularDir: 'function', pluralDir: 'functions', extension: '.mcfunction', isTag: false, label: 'function (.mcfunction)' },
  { id: 'predicate', singularDir: 'predicate', pluralDir: 'predicates', extension: '.json', isTag: false, label: 'predicate (.json)' },
  { id: 'loot_table', singularDir: 'loot_table', pluralDir: 'loot_tables', extension: '.json', isTag: false, label: 'loot_table (.json)' },
  { id: 'item_modifier', singularDir: 'item_modifier', pluralDir: 'item_modifiers', extension: '.json', isTag: false, label: 'item_modifier (.json)' },
  { id: 'advancement', singularDir: 'advancement', pluralDir: 'advancements', extension: '.json', isTag: false, label: 'advancement (.json)' },
  { id: 'recipe', singularDir: 'recipe', pluralDir: 'recipes', extension: '.json', isTag: false, label: 'recipe (.json)' },
  { id: 'damage_type', singularDir: 'damage_type', pluralDir: 'damage_type', extension: '.json', isTag: false, label: 'damage_type (.json)' },
  { id: 'enchantment', singularDir: 'enchantment', pluralDir: 'enchantment', extension: '.json', isTag: false, label: 'enchantment (.json)' },
  { id: 'enchantment_provider', singularDir: 'enchantment_provider', pluralDir: 'enchantment_provider', extension: '.json', isTag: false, label: 'enchantment_provider (.json)' },
  { id: 'dialog', singularDir: 'dialog', pluralDir: 'dialog', extension: '.json', isTag: false, label: 'dialog (.json)' },
  { id: 'dimension', singularDir: 'dimension', pluralDir: 'dimension', extension: '.json', isTag: false, label: 'dimension (.json)' },
  { id: 'dimension_type', singularDir: 'dimension_type', pluralDir: 'dimension_type', extension: '.json', isTag: false, label: 'dimension_type (.json)' },
  { id: 'chat_type', singularDir: 'chat_type', pluralDir: 'chat_type', extension: '.json', isTag: false, label: 'chat_type (.json)' },
  { id: 'jukebox_song', singularDir: 'jukebox_song', pluralDir: 'jukebox_song', extension: '.json', isTag: false, label: 'jukebox_song (.json)' },
  { id: 'painting_variant', singularDir: 'painting_variant', pluralDir: 'painting_variant', extension: '.json', isTag: false, label: 'painting_variant (.json)' },
  { id: 'trim_material', singularDir: 'trim_material', pluralDir: 'trim_material', extension: '.json', isTag: false, label: 'trim_material (.json)' },
  { id: 'trim_pattern', singularDir: 'trim_pattern', pluralDir: 'trim_pattern', extension: '.json', isTag: false, label: 'trim_pattern (.json)' },
  { id: 'banner_pattern', singularDir: 'banner_pattern', pluralDir: 'banner_pattern', extension: '.json', isTag: false, label: 'banner_pattern (.json)' },
  { id: 'wolf_variant', singularDir: 'wolf_variant', pluralDir: 'wolf_variant', extension: '.json', isTag: false, label: 'wolf_variant (.json)' },
  { id: 'instrument', singularDir: 'instrument', pluralDir: 'instrument', extension: '.json', isTag: false, label: 'instrument (.json)' },
  { id: 'worldgen/biome', singularDir: 'worldgen/biome', pluralDir: 'worldgen/biome', extension: '.json', isTag: false, label: 'worldgen/biome (.json)' },
  { id: 'worldgen/configured_feature', singularDir: 'worldgen/configured_feature', pluralDir: 'worldgen/configured_feature', extension: '.json', isTag: false, label: 'worldgen/configured_feature (.json)' },
  { id: 'worldgen/placed_feature', singularDir: 'worldgen/placed_feature', pluralDir: 'worldgen/placed_feature', extension: '.json', isTag: false, label: 'worldgen/placed_feature (.json)' },
  { id: 'worldgen/noise_settings', singularDir: 'worldgen/noise_settings', pluralDir: 'worldgen/noise_settings', extension: '.json', isTag: false, label: 'worldgen/noise_settings (.json)' },
  { id: 'worldgen/structure', singularDir: 'worldgen/structure', pluralDir: 'worldgen/structure', extension: '.json', isTag: false, label: 'worldgen/structure (.json)' },
  { id: 'worldgen/structure_set', singularDir: 'worldgen/structure_set', pluralDir: 'worldgen/structure_set', extension: '.json', isTag: false, label: 'worldgen/structure_set (.json)' },
  { id: 'worldgen/template_pool', singularDir: 'worldgen/template_pool', pluralDir: 'worldgen/template_pool', extension: '.json', isTag: false, label: 'worldgen/template_pool (.json)' },
  { id: 'worldgen/processor_list', singularDir: 'worldgen/processor_list', pluralDir: 'worldgen/processor_list', extension: '.json', isTag: false, label: 'worldgen/processor_list (.json)' },
  { id: 'worldgen/density_function', singularDir: 'worldgen/density_function', pluralDir: 'worldgen/density_function', extension: '.json', isTag: false, label: 'worldgen/density_function (.json)' },
  // Tags
  { id: 'tags/function', singularDir: 'tags/function', pluralDir: 'tags/functions', extension: '.json', isTag: true, label: 'tags/function (.json)' },
  { id: 'tags/block', singularDir: 'tags/block', pluralDir: 'tags/blocks', extension: '.json', isTag: true, label: 'tags/block (.json)' },
  { id: 'tags/item', singularDir: 'tags/item', pluralDir: 'tags/items', extension: '.json', isTag: true, label: 'tags/item (.json)' },
  { id: 'tags/entity_type', singularDir: 'tags/entity_type', pluralDir: 'tags/entity_types', extension: '.json', isTag: true, label: 'tags/entity_type (.json)' },
  { id: 'tags/fluid', singularDir: 'tags/fluid', pluralDir: 'tags/fluids', extension: '.json', isTag: true, label: 'tags/fluid (.json)' },
  { id: 'tags/game_event', singularDir: 'tags/game_event', pluralDir: 'tags/game_events', extension: '.json', isTag: true, label: 'tags/game_event (.json)' },
  { id: 'tags/damage_type', singularDir: 'tags/damage_type', pluralDir: 'tags/damage_type', extension: '.json', isTag: true, label: 'tags/damage_type (.json)' },
  { id: 'tags/enchantment', singularDir: 'tags/enchantment', pluralDir: 'tags/enchantment', extension: '.json', isTag: true, label: 'tags/enchantment (.json)' },
  { id: 'tags/dialog', singularDir: 'tags/dialog', pluralDir: 'tags/dialog', extension: '.json', isTag: true, label: 'tags/dialog (.json)' },
  { id: 'tags/worldgen/biome', singularDir: 'tags/worldgen/biome', pluralDir: 'tags/worldgen/biome', extension: '.json', isTag: true, label: 'tags/worldgen/biome (.json)' },
  { id: 'tags/worldgen/structure', singularDir: 'tags/worldgen/structure', pluralDir: 'tags/worldgen/structure', extension: '.json', isTag: true, label: 'tags/worldgen/structure (.json)' },
];

const RESOURCE_TYPE_MAP = new Map<ResourceTypeId, ResourceTypeDef>(
  RESOURCE_TYPES.map((def) => [def.id, def])
);

export function getResourceTypeDef(id: ResourceTypeId): ResourceTypeDef {
  const def = RESOURCE_TYPE_MAP.get(id);
  if (!def) {
    throw new Error(`Unknown resource type: ${id}`);
  }
  return def;
}

export function getResourceDirName(id: ResourceTypeId, convention: FolderConvention): string {
  const def = getResourceTypeDef(id);
  return convention === 'plural' ? def.pluralDir : def.singularDir;
}

export interface ParsedResourceId {
  readonly raw: string;
  readonly isTag: boolean;
  readonly namespace: string;
  readonly path: string;
}

const NAMESPACE_REGEX = /^[a-z0-9_.-]+$/;
const RESOURCE_PATH_REGEX = /^[a-z0-9_./-]+$/;

export function parseResourceId(rawInput: string): ParsedResourceId | undefined {
  const trimmed = rawInput.trim();
  if (!trimmed || trimmed.includes('$(')) {
    return undefined;
  }

  const isTag = trimmed.startsWith('#');
  const body = isTag ? trimmed.slice(1) : trimmed;
  if (!body) {
    return undefined;
  }

  const colonIdx = body.indexOf(':');
  let namespace: string;
  let resourcePath: string;

  if (colonIdx === -1) {
    namespace = 'minecraft';
    resourcePath = body;
  } else {
    if (body.indexOf(':', colonIdx + 1) !== -1) {
      return undefined;
    }
    namespace = body.slice(0, colonIdx);
    resourcePath = body.slice(colonIdx + 1);
  }

  if (!NAMESPACE_REGEX.test(namespace) || !RESOURCE_PATH_REGEX.test(resourcePath)) {
    return undefined;
  }
  if (resourcePath.startsWith('/') || resourcePath.endsWith('/') || resourcePath.includes('//')) {
    return undefined;
  }

  const segments = resourcePath.split('/');
  if (segments.some((seg) => seg === '' || seg === '.' || seg === '..')) {
    return undefined;
  }

  return {
    raw: trimmed,
    isTag,
    namespace,
    path: resourcePath,
  };
}

export interface ResolvedResourceFile {
  readonly datapackRoot: string;
  readonly namespace: string;
  readonly namespaceDir: string;
  readonly targetDir: string;
  readonly filePath: string;
  readonly relativePath: string;
  readonly relativeDirUnderNamespace: string;
  readonly resourceType?: ResourceTypeId;
}

export function resolveResourceFilePath(
  datapackRoot: string,
  ref: ParsedResourceId,
  resourceTypeId: ResourceTypeId,
  convention: FolderConvention
): ResolvedResourceFile {
  const def = getResourceTypeDef(resourceTypeId);
  const dirName = convention === 'plural' ? def.pluralDir : def.singularDir;
  const namespaceDir = path.join(datapackRoot, 'data', ref.namespace);
  const filePath = path.join(namespaceDir, ...dirName.split('/'), ...ref.path.split('/')) + def.extension;
  const targetDir = path.dirname(filePath);
  const relativePath = path.relative(datapackRoot, filePath).replace(/\\/g, '/');
  const relativeDirUnderNamespace = path.relative(namespaceDir, targetDir).replace(/\\/g, '/');

  return {
    datapackRoot,
    namespace: ref.namespace,
    namespaceDir,
    targetDir,
    filePath,
    relativePath,
    relativeDirUnderNamespace,
    resourceType: resourceTypeId,
  };
}

export function inferResourceTypeFromFilePath(
  filePath: string,
  datapackRoot: string
): ResourceTypeId | undefined {
  const rel = path.relative(datapackRoot, filePath).replace(/\\/g, '/');
  const parts = rel.split('/');
  if (parts.length < 4 || parts[0] !== 'data') {
    return undefined;
  }
  // parts[1] is namespace, parts.slice(2, -1) is directory under namespace
  const restDir = parts.slice(2, -1).join('/');

  // Sort by longest directory prefix first so tags/worldgen/biome matches before tags/worldgen or worldgen/biome
  const candidates: Array<{ dir: string; id: ResourceTypeId }> = [];
  for (const def of RESOURCE_TYPES) {
    candidates.push({ dir: def.singularDir, id: def.id });
    if (def.pluralDir !== def.singularDir) {
      candidates.push({ dir: def.pluralDir, id: def.id });
    }
  }
  candidates.sort((a, b) => b.dir.length - a.dir.length);

  for (const c of candidates) {
    if (restDir === c.dir || restDir.startsWith(`${c.dir}/`)) {
      return c.id;
    }
  }
  return undefined;
}

/**
 * Maps a tag resource type (e.g. 'tags/function') to the entry resource type it references ('function'),
 * or undefined if the tag registry isn't a datapack file resource (e.g. blocks/items/entity_types).
 */
export function getTagElementResourceType(tagType: ResourceTypeId): ResourceTypeId | undefined {
  switch (tagType) {
    case 'tags/function':
      return 'function';
    case 'tags/damage_type':
      return 'damage_type';
    case 'tags/enchantment':
      return 'enchantment';
    case 'tags/dialog':
      return 'dialog';
    case 'tags/worldgen/biome':
      return 'worldgen/biome';
    case 'tags/worldgen/structure':
      return 'worldgen/structure';
    default:
      return undefined;
  }
}
