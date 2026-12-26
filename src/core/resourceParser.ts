import {
  ParsedResourceId,
  ResourceTypeId,
  getTagElementResourceType,
  parseResourceId,
} from './registry';

export interface ResourceReference extends ParsedResourceId {
  readonly resourceType?: ResourceTypeId;
  readonly start: number;
  readonly end: number;
}

export interface CommandToken {
  readonly text: string;
  readonly start: number;
  readonly end: number;
}

/**
 * Tokenizes a single mcfunction command line into whitespace-separated tokens while
 * preserving `[...]`, `{...}`, and quoted strings `"..."` / `'...'` as single tokens.
 */
export function tokenizeCommandLine(line: string): CommandToken[] {
  const tokens: CommandToken[] = [];
  const len = line.length;
  let i = 0;

  while (i < len) {
    while (i < len && /\s/.test(line[i])) {
      i++;
    }
    if (i >= len) {
      break;
    }

    const start = i;
    let bracketDepth = 0;
    let braceDepth = 0;
    let inQuote: '"' | "'" | null = null;

    while (i < len) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '\\' && i + 1 < len) {
          i += 2;
          continue;
        }
        if (ch === inQuote) {
          inQuote = null;
        }
        i++;
        continue;
      }

      if (ch === '"' || ch === "'") {
        inQuote = ch;
        i++;
        continue;
      }
      if (ch === '[') {
        bracketDepth++;
        i++;
        continue;
      }
      if (ch === ']') {
        if (bracketDepth > 0) {
          bracketDepth--;
        }
        i++;
        continue;
      }
      if (ch === '{') {
        braceDepth++;
        i++;
        continue;
      }
      if (ch === '}') {
        if (braceDepth > 0) {
          braceDepth--;
        }
        i++;
        continue;
      }

      if (bracketDepth === 0 && braceDepth === 0 && /\s/.test(ch)) {
        break;
      }
      i++;
    }

    tokens.push({
      text: line.slice(start, i),
      start,
      end: i,
    });
  }

  return tokens;
}

const SCOREBOARD_CRITERIA_PREFIXES = new Set([
  'minecraft.custom',
  'minecraft.used',
  'minecraft.mined',
  'minecraft.crafted',
  'minecraft.broken',
  'minecraft.picked_up',
  'minecraft.dropped',
  'minecraft.killed',
  'minecraft.killed_by',
]);

function addRef(
  out: ResourceReference[],
  rawToken: string,
  start: number,
  end: number,
  resourceType?: ResourceTypeId
): void {
  const parsed = parseResourceId(rawToken);
  if (!parsed) {
    return;
  }
  // Avoid overlapping duplicate at the exact same span
  if (out.some((existing) => existing.start === start && existing.end === end)) {
    return;
  }
  out.push({
    ...parsed,
    resourceType,
    start,
    end,
  });
}

function splitTopLevelCommas(content: string, baseOffset: number): Array<{ text: string; start: number; end: number }> {
  const parts: Array<{ text: string; start: number; end: number }> = [];
  let start = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let inQuote: '"' | "'" | null = null;

  for (let i = 0; i <= content.length; i++) {
    const ch = i < content.length ? content[i] : ',';
    if (inQuote) {
      if (ch === '\\' && i + 1 < content.length) {
        i++;
        continue;
      }
      if (ch === inQuote) {
        inQuote = null;
      }
      continue;
    }
    if (i < content.length && (ch === '"' || ch === "'")) {
      inQuote = ch;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
      continue;
    }
    if (ch === '[') {
      bracketDepth++;
      continue;
    }
    if (ch === ']') {
      if (bracketDepth > 0) bracketDepth--;
      continue;
    }
    if (ch === ',' && braceDepth === 0 && bracketDepth === 0) {
      parts.push({
        text: content.slice(start, i),
        start: baseOffset + start,
        end: baseOffset + i,
      });
      start = i + 1;
    }
  }
  return parts;
}

function extractSelectorResourceRefs(token: CommandToken, out: ResourceReference[]): void {
  if (!token.text.startsWith('@') || token.text.length < 4) {
    return;
  }
  const openIdx = token.text.indexOf('[');
  const closeIdx = token.text.lastIndexOf(']');
  if (openIdx === -1 || closeIdx <= openIdx) {
    return;
  }

  const inner = token.text.slice(openIdx + 1, closeIdx);
  const innerOffset = token.start + openIdx + 1;
  const entries = splitTopLevelCommas(inner, innerOffset);

  for (const entry of entries) {
    const eqIdx = entry.text.indexOf('=');
    if (eqIdx === -1) {
      continue;
    }
    const key = entry.text.slice(0, eqIdx).trim();
    const valRaw = entry.text.slice(eqIdx + 1);
    const valLeadSpaces = valRaw.length - valRaw.trimStart().length;
    const valTrimmed = valRaw.trim();
    const valStart = entry.start + eqIdx + 1 + valLeadSpaces;
    const valEnd = valStart + valTrimmed.length;

    if (key === 'predicate') {
      const negated = valTrimmed.startsWith('!');
      const idStr = negated ? valTrimmed.slice(1) : valTrimmed;
      const idStart = negated ? valStart + 1 : valStart;
      addRef(out, idStr, idStart, valEnd, 'predicate');
    } else if (key === 'type') {
      const negated = valTrimmed.startsWith('!');
      const idStr = negated ? valTrimmed.slice(1) : valTrimmed;
      const idStart = negated ? valStart + 1 : valStart;
      if (idStr.startsWith('#')) {
        addRef(out, idStr, idStart, valEnd, 'tags/entity_type');
      }
    } else if (key === 'advancements' && valTrimmed.startsWith('{') && valTrimmed.endsWith('}')) {
      const advInner = valTrimmed.slice(1, -1);
      const advParts = splitTopLevelCommas(advInner, valStart + 1);
      for (const advPart of advParts) {
        const advEq = advPart.text.indexOf('=');
        if (advEq === -1) {
          continue;
        }
        const rawKey = advPart.text.slice(0, advEq);
        const lead = rawKey.length - rawKey.trimStart().length;
        const advId = rawKey.trim();
        addRef(out, advId, advPart.start + lead, advPart.start + lead + advId.length, 'advancement');
      }
    }
  }
}

function extractTagRefsFromPredicateToken(
  token: CommandToken,
  tagType: ResourceTypeId,
  out: ResourceReference[]
): void {
  // Split top-level `|` alternatives (outside `[...]`, `{...}`, quotes) for item/block predicates
  const parts: Array<{ text: string; start: number }> = [];
  let partStart = 0;
  let bracketDepth = 0;
  let braceDepth = 0;
  let inQuote: '"' | "'" | null = null;

  for (let i = 0; i <= token.text.length; i++) {
    const ch = i < token.text.length ? token.text[i] : '|';
    if (inQuote) {
      if (ch === '\\' && i + 1 < token.text.length) {
        i++;
        continue;
      }
      if (ch === inQuote) inQuote = null;
      continue;
    }
    if (i < token.text.length && (ch === '"' || ch === "'")) {
      inQuote = ch;
      continue;
    }
    if (ch === '[') {
      bracketDepth++;
      continue;
    }
    if (ch === ']') {
      if (bracketDepth > 0) bracketDepth--;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
      continue;
    }
    if (ch === '|' && bracketDepth === 0 && braceDepth === 0) {
      parts.push({ text: token.text.slice(partStart, i), start: token.start + partStart });
      partStart = i + 1;
    }
  }

  for (const part of parts) {
    let text = part.text;
    let offset = part.start;
    if (text.startsWith('!')) {
      text = text.slice(1);
      offset += 1;
    }
    if (!text.startsWith('#')) {
      continue;
    }
    // Strip trailing block states / item components `[...]` or NBT `{...}`
    const cutIdx = text.search(/[\[{]/);
    const idStr = cutIdx === -1 ? text : text.slice(0, cutIdx);
    addRef(out, idStr, offset, offset + idStr.length, tagType);
  }
}

function parseCommandTokensForResources(tokens: CommandToken[], startIdx: number, out: ResourceReference[]): void {
  if (startIdx >= tokens.length) {
    return;
  }

  let cmd = tokens[startIdx].text;
  if (startIdx === 0) {
    if (cmd.startsWith('/')) {
      cmd = cmd.slice(1);
    } else if (cmd.startsWith('$')) {
      cmd = cmd.slice(1);
    }
  }

  if (cmd === 'execute') {
    let i = startIdx + 1;
    while (i < tokens.length) {
      const sub = tokens[i].text;
      if (sub === 'run') {
        parseCommandTokensForResources(tokens, i + 1, out);
        return;
      }
      if ((sub === 'if' || sub === 'unless') && i + 2 < tokens.length) {
        const cond = tokens[i + 1].text;
        if (cond === 'score') {
          const op = tokens[i + 4]?.text;
          if (op === 'matches') {
            i += 6;
            continue;
          }
          if (op === '<' || op === '<=' || op === '=' || op === '>=' || op === '>') {
            i += 7;
            continue;
          }
          i += 4;
          continue;
        }
        if (cond === 'predicate') {
          const t = tokens[i + 2];
          addRef(out, t.text, t.start, t.end, 'predicate');
          i += 3;
          continue;
        }
        if (cond === 'function') {
          const t = tokens[i + 2];
          const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/function' : 'function';
          addRef(out, t.text, t.start, t.end, type);
          i += 3;
          continue;
        }
        if (cond === 'biome' && i + 5 < tokens.length) {
          // if biome <x> <y> <z> <biome>
          const t = tokens[i + 5];
          const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/worldgen/biome' : 'worldgen/biome';
          addRef(out, t.text, t.start, t.end, type);
          i += 6;
          continue;
        }
        if (cond === 'block' && i + 5 < tokens.length) {
          // if block <x> <y> <z> <block_predicate>
          extractTagRefsFromPredicateToken(tokens[i + 5], 'tags/block', out);
          i += 6;
          continue;
        }
        if (cond === 'items' && i + 2 < tokens.length) {
          const targetKind = tokens[i + 2].text;
          if (targetKind === 'entity' && i + 5 < tokens.length) {
            // if items entity <targets> <slot> <item_predicate>
            extractTagRefsFromPredicateToken(tokens[i + 5], 'tags/item', out);
            i += 6;
            continue;
          }
          if (targetKind === 'block' && i + 7 < tokens.length) {
            // if items block <x> <y> <z> <slot> <item_predicate>
            extractTagRefsFromPredicateToken(tokens[i + 7], 'tags/item', out);
            i += 8;
            continue;
          }
        }
        if (cond === 'dimension' && i + 2 < tokens.length) {
          const t = tokens[i + 2];
          addRef(out, t.text, t.start, t.end, 'dimension');
          i += 3;
          continue;
        }
      }
      if (
        sub === 'store' &&
        i + 4 < tokens.length &&
        (tokens[i + 1].text === 'result' || tokens[i + 1].text === 'success') &&
        tokens[i + 2].text === 'score'
      ) {
        i += 5;
        continue;
      }
      if (sub === 'in' && i + 1 < tokens.length && tokens[i + 1].text !== 'run') {
        const t = tokens[i + 1];
        addRef(out, t.text, t.start, t.end, 'dimension');
        i += 2;
        continue;
      }
      i++;
    }
    return;
  }

  if (cmd === 'function' && startIdx + 1 < tokens.length) {
    const t = tokens[startIdx + 1];
    const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/function' : 'function';
    addRef(out, t.text, t.start, t.end, type);
    return;
  }

  if (cmd === 'schedule' && startIdx + 2 < tokens.length) {
    const sub = tokens[startIdx + 1].text;
    if (sub === 'function' || sub === 'clear') {
      const t = tokens[startIdx + 2];
      const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/function' : 'function';
      addRef(out, t.text, t.start, t.end, type);
    }
    return;
  }

  if (cmd === 'advancement' && startIdx + 4 < tokens.length) {
    const action = tokens[startIdx + 1].text;
    const mode = tokens[startIdx + 3].text;
    if (
      (action === 'grant' || action === 'revoke') &&
      (mode === 'only' || mode === 'from' || mode === 'through' || mode === 'until')
    ) {
      const t = tokens[startIdx + 4];
      addRef(out, t.text, t.start, t.end, 'advancement');
    }
    return;
  }

  if (cmd === 'loot') {
    for (let i = startIdx + 2; i + 1 < tokens.length; i++) {
      const kw = tokens[i].text;
      if (kw === 'loot' || kw === 'fish') {
        const t = tokens[i + 1];
        addRef(out, t.text, t.start, t.end, 'loot_table');
        break;
      }
    }
    return;
  }

  if (cmd === 'item' && startIdx + 1 < tokens.length && tokens[startIdx + 1].text === 'modify') {
    // item modify block <x> <y> <z> <slot> <modifier>  (startIdx + 7)
    // item modify entity <targets> <slot> <modifier>   (startIdx + 5)
    const targetKind = tokens[startIdx + 2]?.text;
    const modIdx = targetKind === 'block' ? startIdx + 7 : targetKind === 'entity' ? startIdx + 5 : -1;
    if (modIdx !== -1 && modIdx < tokens.length) {
      const t = tokens[modIdx];
      addRef(out, t.text, t.start, t.end, 'item_modifier');
    }
    return;
  }

  if (cmd === 'recipe' && startIdx + 3 < tokens.length) {
    const action = tokens[startIdx + 1].text;
    const t = tokens[startIdx + 3];
    if ((action === 'give' || action === 'take') && t.text !== '*') {
      addRef(out, t.text, t.start, t.end, 'recipe');
    }
    return;
  }

  if (cmd === 'dialog' && startIdx + 3 < tokens.length && tokens[startIdx + 1].text === 'show') {
    const t = tokens[startIdx + 3];
    const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/dialog' : 'dialog';
    addRef(out, t.text, t.start, t.end, type);
    return;
  }

  if (cmd === 'damage' && startIdx + 3 < tokens.length) {
    const t = tokens[startIdx + 3];
    addRef(out, t.text, t.start, t.end, 'damage_type');
    return;
  }

  if (cmd === 'enchant' && startIdx + 2 < tokens.length) {
    const t = tokens[startIdx + 2];
    addRef(out, t.text, t.start, t.end, 'enchantment');
    return;
  }

  if (cmd === 'place' && startIdx + 2 < tokens.length) {
    const sub = tokens[startIdx + 1].text;
    const t = tokens[startIdx + 2];
    if (sub === 'feature') {
      addRef(out, t.text, t.start, t.end, 'worldgen/configured_feature');
    } else if (sub === 'structure') {
      addRef(out, t.text, t.start, t.end, 'worldgen/structure');
    } else if (sub === 'jigsaw') {
      addRef(out, t.text, t.start, t.end, 'worldgen/template_pool');
    }
    return;
  }

  if (cmd === 'locate' && startIdx + 2 < tokens.length) {
    const sub = tokens[startIdx + 1].text;
    const t = tokens[startIdx + 2];
    if (sub === 'structure') {
      const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/worldgen/structure' : 'worldgen/structure';
      addRef(out, t.text, t.start, t.end, type);
    } else if (sub === 'biome') {
      const type: ResourceTypeId = t.text.startsWith('#') ? 'tags/worldgen/biome' : 'worldgen/biome';
      addRef(out, t.text, t.start, t.end, type);
    }
    return;
  }

  if (cmd === 'clear' && startIdx + 2 < tokens.length) {
    // clear <targets> <item_predicate>
    extractTagRefsFromPredicateToken(tokens[startIdx + 2], 'tags/item', out);
    return;
  }

  if (cmd === 'fill' && startIdx + 9 < tokens.length && tokens[startIdx + 8].text === 'replace') {
    // fill <x1> <y1> <z1> <x2> <y2> <z2> <block> replace <block_predicate>
    extractTagRefsFromPredicateToken(tokens[startIdx + 9], 'tags/block', out);
    return;
  }

  if (cmd === 'clone') {
    for (let i = startIdx + 1; i + 1 < tokens.length; i++) {
      if (tokens[i].text === 'filtered') {
        extractTagRefsFromPredicateToken(tokens[i + 1], 'tags/block', out);
        break;
      }
    }
    return;
  }
}

/**
 * Extracts resource references from a single `.mcfunction` line.
 * If `selStart < selEnd`, filters results to those overlapping the selection
 * (falling back to parsing the selected text itself if nothing overlapped).
 */
export function extractMcfunctionResourceReferences(
  line: string,
  selStart?: number,
  selEnd?: number
): ResourceReference[] {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return [];
  }

  const tokens = tokenizeCommandLine(line);
  if (tokens.length === 0) {
    return [];
  }

  const refs: ResourceReference[] = [];

  // 1. Extract from target selectors anywhere in the command
  for (const token of tokens) {
    extractSelectorResourceRefs(token, refs);
  }

  // 2. Extract from command syntax
  parseCommandTokensForResources(tokens, 0, refs);

  // 3. Fallback: scan for any explicit `namespace:path` or `#namespace:path` tokens not yet matched
  //    (excluding scoreboard criteria like `minecraft.used:minecraft.stone`)
  const explicitRegex = /(?<![A-Za-z0-9_./-])(#?[a-z0-9_.-]+:[a-z0-9_./-]+)(?![A-Za-z0-9_./-])/g;
  let match: RegExpExecArray | null;
  while ((match = explicitRegex.exec(line)) !== null) {
    const raw = match[1];
    const start = match.index;
    const end = start + raw.length;
    if (refs.some((r) => !(end <= r.start || start >= r.end))) {
      continue;
    }
    const parsed = parseResourceId(raw);
    if (!parsed) {
      continue;
    }
    if (SCOREBOARD_CRITERIA_PREFIXES.has(parsed.namespace)) {
      continue;
    }
    // Skip SNBT numeric / boolean literals like `age:0`, `invisible:1b`, `enabled:true`
    if (/^(?:\d+(?:\.\d+)?[bslfd]?|true|false)$/.test(parsed.path)) {
      continue;
    }
    // Skip item component / sub-predicate keys like `[minecraft:custom_data={...}]` or `[minecraft:enchantments~...]`
    const afterMatch = line.slice(end).trimStart();
    if (afterMatch.startsWith('=') || afterMatch.startsWith('~')) {
      continue;
    }
    refs.push({
      ...parsed,
      resourceType: undefined,
      start,
      end,
    });
  }

  refs.sort((a, b) => a.start - b.start);

  if (selStart !== undefined && selEnd !== undefined && selStart < selEnd) {
    const overlapping = refs.filter((r) => r.start < selEnd && r.end > selStart);
    if (overlapping.length > 0) {
      return overlapping;
    }
    const selectedText = line.slice(selStart, selEnd).trim();
    const parsed = parseResourceId(selectedText);
    if (parsed) {
      const lead = line.slice(selStart, selEnd).length - line.slice(selStart, selEnd).trimStart().length;
      return [
        {
          ...parsed,
          resourceType: undefined,
          start: selStart + lead,
          end: selStart + lead + selectedText.length,
        },
      ];
    }
    return [];
  }

  return refs;
}

interface JsonStringSpan {
  readonly value: string;
  readonly start: number; // start of string content (after opening quote)
  readonly end: number;   // end of string content (before closing quote)
  readonly isPropertyKey: boolean;
  readonly propertyKey?: string;
}

function findEnclosingJsonPropertyKey(lines: readonly string[], lineIndex: number, beforeCol: number): string | undefined {
  // Check same line first: `"key" : [ ...` or `"key" : "value"`
  const beforeOnLine = lines[lineIndex].slice(0, beforeCol);
  const directKeyMatch = /"([^"\\]+)"\s*:\s*(?:\[\s*)?$/.exec(beforeOnLine);
  if (directKeyMatch) {
    return directKeyMatch[1];
  }

  // Otherwise scan backward for enclosing array/object property key like `"loot": [ ...` or `"values": [ ...`
  let bracketDepth = 0;
  let braceDepth = 0;

  for (let ln = lineIndex; ln >= Math.max(0, lineIndex - 40); ln--) {
    const text = ln === lineIndex ? lines[ln].slice(0, beforeCol) : lines[ln];
    for (let i = text.length - 1; i >= 0; i--) {
      const ch = text[i];
      if (ch === ']') bracketDepth++;
      else if (ch === '[') {
        if (bracketDepth > 0) {
          bracketDepth--;
        } else {
          const prefix = text.slice(0, i);
          const keyMatch = /"([^"\\]+)"\s*:\s*$/.exec(prefix);
          if (keyMatch) {
            return keyMatch[1];
          }
          // Key could be on the previous line
          if (ln > 0) {
            const prevMatch = /"([^"\\]+)"\s*:\s*$/.exec(lines[ln - 1]);
            if (prevMatch) {
              return prevMatch[1];
            }
          }
          return undefined;
        }
      } else if (ch === '}') {
        braceDepth++;
      } else if (ch === '{') {
        if (braceDepth > 0) {
          braceDepth--;
        } else {
          const prefix = text.slice(0, i);
          const keyMatch = /"([^"\\]+)"\s*:\s*$/.exec(prefix);
          if (keyMatch) {
            return keyMatch[1];
          }
        }
      }
    }
  }
  return undefined;
}

function findNearbyJsonSiblingValue(lines: readonly string[], lineIndex: number, siblingKey: string): string | undefined {
  const pattern = new RegExp(`"${siblingKey}"\\s*:\\s*"([^"\\\\]+)"`);
  const start = Math.max(0, lineIndex - 5);
  const end = Math.min(lines.length - 1, lineIndex + 5);
  for (let ln = start; ln <= end; ln++) {
    const m = pattern.exec(lines[ln]);
    if (m) {
      return m[1];
    }
  }
  return undefined;
}

function scanJsonStringsOnLine(lines: readonly string[], lineIndex: number): JsonStringSpan[] {
  const line = lines[lineIndex];
  const spans: JsonStringSpan[] = [];
  let i = 0;

  while (i < line.length) {
    if (line[i] !== '"') {
      i++;
      continue;
    }
    const contentStart = i + 1;
    i++;
    while (i < line.length) {
      if (line[i] === '\\' && i + 1 < line.length) {
        i += 2;
        continue;
      }
      if (line[i] === '"') {
        break;
      }
      i++;
    }
    if (i >= line.length) {
      break;
    }
    const contentEnd = i;
    const value = line.slice(contentStart, contentEnd);
    const afterQuote = line.slice(contentEnd + 1);
    const isPropertyKey = /^\s*:/.test(afterQuote);
    const propertyKey = isPropertyKey
      ? undefined
      : findEnclosingJsonPropertyKey(lines, lineIndex, contentStart - 1);

    spans.push({
      value,
      start: contentStart,
      end: contentEnd,
      isPropertyKey,
      propertyKey,
    });
    i++;
  }

  return spans;
}

function inferJsonResourceType(
  span: JsonStringSpan,
  parsed: ParsedResourceId,
  lines: readonly string[],
  lineIndex: number,
  currentFileType?: ResourceTypeId
): { resourceType?: ResourceTypeId; isExpectedResourceSlot: boolean } {
  const key = span.propertyKey;

  // 1. Inside a tag JSON file (`data/<ns>/tags/<kind>/...`)
  if (currentFileType && currentFileType.startsWith('tags/')) {
    if (key === 'values' || key === 'id') {
      if (parsed.isTag) {
        return { resourceType: currentFileType, isExpectedResourceSlot: true };
      }
      const elementType = getTagElementResourceType(currentFileType);
      return { resourceType: elementType, isExpectedResourceSlot: Boolean(elementType) };
    }
  }

  // 2. Context-specific keys
  if (key === 'function') {
    // In item_modifier / loot_table, `"function": "minecraft:reference"` is a loot function type, not an mcfunction!
    if (currentFileType === 'loot_table' || currentFileType === 'item_modifier') {
      return { resourceType: undefined, isExpectedResourceSlot: false };
    }
    return {
      resourceType: parsed.isTag ? 'tags/function' : 'function',
      isExpectedResourceSlot: true,
    };
  }

  if (key === 'parent' && currentFileType === 'advancement') {
    return { resourceType: 'advancement', isExpectedResourceSlot: true };
  }

  if (key === 'loot' && currentFileType === 'advancement') {
    return { resourceType: 'loot_table', isExpectedResourceSlot: true };
  }

  if (key === 'loot_table') {
    return { resourceType: 'loot_table', isExpectedResourceSlot: true };
  }

  if (key === 'recipes' && currentFileType === 'advancement') {
    return { resourceType: 'recipe', isExpectedResourceSlot: true };
  }

  if (key === 'predicate') {
    return { resourceType: 'predicate', isExpectedResourceSlot: true };
  }

  if (key === 'modifier' || key === 'modifiers') {
    return { resourceType: 'item_modifier', isExpectedResourceSlot: true };
  }

  // Tag-bearing keys in predicates, loot tables, advancements, and recipes
  if (parsed.isTag) {
    if (key === 'items') {
      return { resourceType: 'tags/item', isExpectedResourceSlot: true };
    }
    if (key === 'blocks') {
      return { resourceType: 'tags/block', isExpectedResourceSlot: true };
    }
    if (key === 'type') {
      return { resourceType: 'tags/entity_type', isExpectedResourceSlot: true };
    }
    if (key === 'biomes') {
      return { resourceType: 'tags/worldgen/biome', isExpectedResourceSlot: true };
    }
    if (key === 'structures') {
      return { resourceType: 'tags/worldgen/structure', isExpectedResourceSlot: true };
    }
    if (key === 'fluid') {
      return { resourceType: 'tags/fluid', isExpectedResourceSlot: true };
    }
    if (key === 'enchantments') {
      return { resourceType: 'tags/enchantment', isExpectedResourceSlot: true };
    }
    if (key === 'dialogs') {
      return { resourceType: 'tags/dialog', isExpectedResourceSlot: true };
    }
    if (currentFileType === 'recipe') {
      return { resourceType: 'tags/item', isExpectedResourceSlot: true };
    }
  }

  if (key === 'tag' && currentFileType === 'recipe') {
    return { resourceType: 'tags/item', isExpectedResourceSlot: true };
  }

  if (key === 'name' || key === 'value') {
    const cond = findNearbyJsonSiblingValue(lines, lineIndex, 'condition');
    if (cond === 'minecraft:reference' || cond === 'reference') {
      return { resourceType: 'predicate', isExpectedResourceSlot: true };
    }
    const fn = findNearbyJsonSiblingValue(lines, lineIndex, 'function');
    if (fn === 'minecraft:reference' || fn === 'reference') {
      return { resourceType: 'item_modifier', isExpectedResourceSlot: true };
    }
    const entryType = findNearbyJsonSiblingValue(lines, lineIndex, 'type');
    if (entryType === 'minecraft:loot_table' || entryType === 'loot_table') {
      return { resourceType: 'loot_table', isExpectedResourceSlot: true };
    }
  }

  return { resourceType: undefined, isExpectedResourceSlot: false };
}

/**
 * Extracts resource references from a JSON document at a given line / optional selection.
 */
export function extractJsonResourceReferences(
  documentText: string,
  lineIndex: number,
  selStart?: number,
  selEnd?: number,
  currentFileType?: ResourceTypeId
): ResourceReference[] {
  const lines = documentText.split(/\r?\n/);
  if (lineIndex < 0 || lineIndex >= lines.length) {
    return [];
  }

  const spans = scanJsonStringsOnLine(lines, lineIndex);
  const refs: ResourceReference[] = [];

  for (const span of spans) {
    if (span.isPropertyKey) {
      continue;
    }
    const parsed = parseResourceId(span.value);
    if (!parsed) {
      continue;
    }

    const { resourceType, isExpectedResourceSlot } = inferJsonResourceType(
      span,
      parsed,
      lines,
      lineIndex,
      currentFileType
    );

    const hasExplicitNamespace = span.value.includes(':');

    // If this JSON slot isn't a known resource slot, only accept explicit `namespace:path` (or `#namespace:path`)
    // and skip built-in JSON schema type keys like `"condition": "minecraft:reference"` / `"type": "minecraft:item"`
    if (!isExpectedResourceSlot) {
      if (!hasExplicitNamespace) {
        continue;
      }
      if (span.propertyKey === 'condition' || span.propertyKey === 'type' || span.propertyKey === 'trigger') {
        continue;
      }
    }

    refs.push({
      ...parsed,
      resourceType,
      start: span.start,
      end: span.end,
    });
  }

  if (selStart !== undefined && selEnd !== undefined && selStart < selEnd) {
    const overlapping = refs.filter((r) => r.start < selEnd && r.end > selStart);
    if (overlapping.length > 0) {
      return overlapping;
    }
    const rawSelection = lines[lineIndex].slice(selStart, selEnd).trim().replace(/^["']|["']$/g, '');
    const parsed = parseResourceId(rawSelection);
    if (parsed) {
      return [
        {
          ...parsed,
          resourceType: undefined,
          start: selStart,
          end: selEnd,
        },
      ];
    }
    return [];
  }

  return refs;
}
