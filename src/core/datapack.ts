import * as fs from 'fs';
import * as path from 'path';
import {
  FolderConvention,
  FolderConventionSetting,
  ResolvedResourceFile,
  parseResourceId,
  resolveResourceFilePath,
} from './registry';

const IGNORED_SCAN_DIRS = new Set(['node_modules', '.git', 'out', 'dist', '.vscode']);

function existsFile(p: string): boolean {
  try {
    return fs.statSync(p).isFile();
  } catch {
    return false;
  }
}

function existsDir(p: string): boolean {
  try {
    return fs.statSync(p).isDirectory();
  } catch {
    return false;
  }
}

function isSubPath(child: string, parent: string): boolean {
  const rel = path.relative(parent, child);
  return rel === '' || (!rel.startsWith('..') && !path.isAbsolute(rel));
}

function findContainingWorkspace(filePath: string, workspaceFolders: readonly string[]): string | undefined {
  const normalized = path.resolve(filePath);
  return workspaceFolders.find((ws) => isSubPath(normalized, path.resolve(ws)));
}

/**
 * Locates candidate Minecraft datapack roots (parent of `data/` or containing `pack.mcmeta`).
 */
export function findDatapackRoots(
  activeFilePath: string | undefined,
  workspaceFolders: readonly string[],
  configuredRoot: string
): string[] {
  const trimmedConfig = configuredRoot.trim();
  if (trimmedConfig) {
    if (path.isAbsolute(trimmedConfig)) {
      return [path.normalize(trimmedConfig)];
    }
    const baseWs =
      (activeFilePath ? findContainingWorkspace(activeFilePath, workspaceFolders) : undefined) ??
      workspaceFolders[0];
    if (baseWs) {
      return [path.resolve(baseWs, trimmedConfig)];
    }
    if (activeFilePath) {
      return [path.resolve(path.dirname(activeFilePath), trimmedConfig)];
    }
    return [path.resolve(trimmedConfig)];
  }

  // 1. Walk upward from the active file
  if (activeFilePath) {
    const containingWs = findContainingWorkspace(activeFilePath, workspaceFolders);
    let current = path.dirname(path.resolve(activeFilePath));
    let nearestDataParent: string | undefined;

    while (true) {
      if (existsFile(path.join(current, 'pack.mcmeta'))) {
        return [current];
      }
      if (!nearestDataParent && existsDir(path.join(current, 'data'))) {
        nearestDataParent = current;
      }

      if (containingWs && path.resolve(current) === path.resolve(containingWs)) {
        break;
      }
      const parent = path.dirname(current);
      if (parent === current) {
        break;
      }
      current = parent;
    }

    if (nearestDataParent) {
      return [nearestDataParent];
    }
  }

  // 2. Fallback: scan workspace folders up to depth 2 for pack.mcmeta or data/
  const packMcmetaRoots = new Set<string>();
  const dataDirRoots = new Set<string>();

  const scan = (dir: string, depth: number) => {
    if (existsFile(path.join(dir, 'pack.mcmeta'))) {
      packMcmetaRoots.add(dir);
      return;
    }
    if (existsDir(path.join(dir, 'data'))) {
      dataDirRoots.add(dir);
    }
    if (depth >= 2) {
      return;
    }
    let entries: fs.Dirent[];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isDirectory() && !IGNORED_SCAN_DIRS.has(entry.name)) {
        scan(path.join(dir, entry.name), depth + 1);
      }
    }
  };

  for (const ws of workspaceFolders) {
    scan(path.resolve(ws), 0);
  }

  if (packMcmetaRoots.size > 0) {
    return Array.from(packMcmetaRoots);
  }
  return Array.from(dataDirRoots);
}

function readJsonSafe(filePath: string): unknown {
  try {
    const raw = fs.readFileSync(filePath, 'utf8').replace(/^\uFEFF/, '');
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
}

function extractFormatNumber(value: unknown): number | undefined {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }
  if (Array.isArray(value) && typeof value[0] === 'number' && Number.isFinite(value[0])) {
    return value[0];
  }
  return undefined;
}

function detectConventionFromPackMcmeta(packMcmetaPath: string): FolderConvention | undefined {
  const parsed = readJsonSafe(packMcmetaPath);
  if (!parsed || typeof parsed !== 'object') {
    return undefined;
  }
  const pack = (parsed as Record<string, unknown>).pack;
  if (!pack || typeof pack !== 'object') {
    return undefined;
  }
  const packObj = pack as Record<string, unknown>;

  // 1. Standard pack_format
  const packFormat = extractFormatNumber(packObj.pack_format);
  if (packFormat !== undefined) {
    return packFormat >= 48 ? 'singular' : 'plural';
  }

  // 2. Minecraft 1.21.9+ min_format / max_format
  const maxFormat = extractFormatNumber(packObj.max_format);
  if (maxFormat !== undefined) {
    return maxFormat >= 48 ? 'singular' : 'plural';
  }
  const minFormat = extractFormatNumber(packObj.min_format);
  if (minFormat !== undefined) {
    return minFormat >= 48 ? 'singular' : 'plural';
  }

  // 3. supported_formats
  const supported = packObj.supported_formats;
  if (typeof supported === 'number' && Number.isFinite(supported)) {
    return supported >= 48 ? 'singular' : 'plural';
  }
  if (Array.isArray(supported) && supported.length > 0) {
    const nums = supported.filter((n): n is number => typeof n === 'number' && Number.isFinite(n));
    if (nums.length > 0) {
      return Math.max(...nums) >= 48 ? 'singular' : 'plural';
    }
  }
  if (supported && typeof supported === 'object') {
    const supObj = supported as Record<string, unknown>;
    const maxInc = extractFormatNumber(supObj.max_inclusive);
    if (maxInc !== undefined) {
      return maxInc >= 48 ? 'singular' : 'plural';
    }
    const minInc = extractFormatNumber(supObj.min_inclusive);
    if (minInc !== undefined) {
      return minInc >= 48 ? 'singular' : 'plural';
    }
  }

  return undefined;
}

function detectConventionFromSpyglassConfig(dir: string): FolderConvention | undefined {
  const configNames = ['spyglass.json', '.spyglassrc.json', '.spyglassrc'];
  for (const name of configNames) {
    const filePath = path.join(dir, name);
    if (!existsFile(filePath)) {
      continue;
    }
    const parsed = readJsonSafe(filePath);
    if (!parsed || typeof parsed !== 'object') {
      continue;
    }
    const env = (parsed as Record<string, unknown>).env;
    if (!env || typeof env !== 'object') {
      continue;
    }
    const gameVersion = (env as Record<string, unknown>).gameVersion;
    if (typeof gameVersion !== 'string') {
      continue;
    }
    const trimmed = gameVersion.trim().toLowerCase();
    if (trimmed === 'latest' || trimmed === 'auto') {
      continue;
    }
    const semverMatch = /^(\d+)\.(\d+)/.exec(trimmed);
    if (semverMatch) {
      const major = Number(semverMatch[1]);
      const minor = Number(semverMatch[2]);
      if (major > 1 || (major === 1 && minor >= 21)) {
        return 'singular';
      }
      return 'plural';
    }
  }
  return undefined;
}

const PLURAL_INDICATOR_DIRS = ['functions', 'predicates', 'loot_tables', 'item_modifiers', 'advancements', 'recipes'];
const SINGULAR_INDICATOR_DIRS = ['function', 'predicate', 'loot_table', 'item_modifier', 'advancement', 'recipe'];

function detectConventionFromExistingFolders(datapackRoot: string): FolderConvention | undefined {
  const dataDir = path.join(datapackRoot, 'data');
  if (!existsDir(dataDir)) {
    return undefined;
  }
  let namespaces: fs.Dirent[];
  try {
    namespaces = fs.readdirSync(dataDir, { withFileTypes: true });
  } catch {
    return undefined;
  }

  let hasSingular = false;
  let hasPlural = false;
  for (const ns of namespaces) {
    if (!ns.isDirectory()) {
      continue;
    }
    const nsPath = path.join(dataDir, ns.name);
    for (const d of SINGULAR_INDICATOR_DIRS) {
      if (existsDir(path.join(nsPath, d))) {
        hasSingular = true;
      }
    }
    for (const d of PLURAL_INDICATOR_DIRS) {
      if (existsDir(path.join(nsPath, d))) {
        hasPlural = true;
      }
    }
  }

  if (hasSingular) {
    return 'singular';
  }
  if (hasPlural) {
    return 'plural';
  }
  return undefined;
}

/**
 * Determines whether the datapack uses 1.21+ singular folder names or legacy plural folder names.
 */
export function detectFolderConvention(
  datapackRoot: string,
  configured: FolderConventionSetting,
  workspaceRoot?: string
): FolderConvention {
  if (configured === 'singular' || configured === 'plural') {
    return configured;
  }

  const fromPack = detectConventionFromPackMcmeta(path.join(datapackRoot, 'pack.mcmeta'));
  if (fromPack) {
    return fromPack;
  }

  const fromSpyglassPack = detectConventionFromSpyglassConfig(datapackRoot);
  if (fromSpyglassPack) {
    return fromSpyglassPack;
  }
  if (workspaceRoot && path.resolve(workspaceRoot) !== path.resolve(datapackRoot)) {
    const fromSpyglassWs = detectConventionFromSpyglassConfig(workspaceRoot);
    if (fromSpyglassWs) {
      return fromSpyglassWs;
    }
  }

  const fromFolders = detectConventionFromExistingFolders(datapackRoot);
  if (fromFolders) {
    return fromFolders;
  }

  return 'singular';
}

/**
 * Resolves `mcDatapackQuickGen.scoreboardTargetFile`, accepting either:
 *  - Resource ID format (e.g. `my_ns:load` or `my_ns:init/objectives`)
 *  - Relative or absolute file path (e.g. `data/my_ns/function/load.mcfunction`)
 */
export function resolveScoreboardTargetFile(
  settingValue: string,
  datapackRoot: string,
  workspaceRoot: string | undefined,
  convention: FolderConvention
): ResolvedResourceFile | undefined {
  const trimmed = settingValue.trim();
  if (!trimmed) {
    return undefined;
  }

  const looksLikeWindowsAbs = /^[A-Za-z]:[\\/]/.test(trimmed);
  const looksLikeFilePath =
    looksLikeWindowsAbs ||
    trimmed.startsWith('/') ||
    trimmed.startsWith('./') ||
    trimmed.startsWith('../') ||
    trimmed.includes('\\') ||
    trimmed.endsWith('.mcfunction') ||
    trimmed.startsWith('data/');

  if (looksLikeFilePath) {
    const baseDir =
      trimmed.startsWith('data/') || !workspaceRoot ? datapackRoot : workspaceRoot;
    const filePath = path.isAbsolute(trimmed) ? path.normalize(trimmed) : path.resolve(baseDir, trimmed);
    const targetDir = path.dirname(filePath);
    const relFromPack = path.relative(datapackRoot, filePath).replace(/\\/g, '/');

    let namespace = '';
    let namespaceDir = '';
    let relativeDirUnderNamespace = '';

    const parts = relFromPack.split('/');
    if (parts.length >= 3 && parts[0] === 'data' && parts[1]) {
      namespace = parts[1];
      namespaceDir = path.join(datapackRoot, 'data', namespace);
      relativeDirUnderNamespace = path.relative(namespaceDir, targetDir).replace(/\\/g, '/');
    }

    return {
      datapackRoot,
      namespace,
      namespaceDir,
      targetDir,
      filePath,
      relativePath: relFromPack,
      relativeDirUnderNamespace,
      resourceType: 'function',
    };
  }

  // Otherwise treat as a resource ID (must not be a #tag)
  const parsed = parseResourceId(trimmed);
  if (!parsed || parsed.isTag) {
    return undefined;
  }

  return resolveResourceFilePath(datapackRoot, parsed, 'function', convention);
}
