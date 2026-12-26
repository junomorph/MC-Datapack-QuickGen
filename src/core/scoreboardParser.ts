import { CommandToken, tokenizeCommandLine } from './resourceParser';

export type ObjectiveSourceKind =
  | 'scoreboard'
  | 'execute'
  | 'selector'
  | 'trigger'
  | 'json-score';

export interface ObjectiveMatch {
  readonly name: string;
  readonly start: number;
  readonly end: number;
  readonly source: ObjectiveSourceKind;
}

export interface CriteriaSuggestion {
  readonly label: string;
  readonly description: string;
}

export const STANDARD_CRITERIA: readonly CriteriaSuggestion[] = [
  { label: 'dummy', description: 'Only changed by commands' },
  { label: 'trigger', description: 'Editable by players via /trigger' },
  { label: 'deathCount', description: 'Number of player deaths' },
  { label: 'playerKillCount', description: 'Players killed' },
  { label: 'totalKillCount', description: 'Total entities killed' },
  { label: 'health', description: 'Current player health (read-only)' },
  { label: 'xp', description: 'Current total experience points (read-only)' },
  { label: 'level', description: 'Current experience level (read-only)' },
  { label: 'food', description: 'Current hunger level (read-only)' },
  { label: 'air', description: 'Current air level (read-only)' },
  { label: 'armor', description: 'Current armor rating (read-only)' },
  { label: 'minecraft.custom:minecraft.play_time', description: 'Statistic: ticks played' },
  { label: 'minecraft.custom:minecraft.sneak_time', description: 'Statistic: ticks sneaking' },
  { label: 'minecraft.custom:minecraft.jump', description: 'Statistic: jumps' },
  { label: 'minecraft.used:minecraft.carrot_on_a_stick', description: 'Right-click detection (carrot on a stick)' },
  { label: 'minecraft.used:minecraft.warped_fungus_on_a_stick', description: 'Right-click detection (warped fungus on a stick)' },
];

const OBJECTIVE_NAME_REGEX = /^[A-Za-z0-9_+.-]+$/;
const SCORE_COMPARE_OPS = new Set(['<', '<=', '=', '>=', '>']);

export function isValidObjectiveName(name: string): boolean {
  return Boolean(name) && !name.includes('$(') && OBJECTIVE_NAME_REGEX.test(name);
}

function pushObjective(
  out: ObjectiveMatch[],
  name: string,
  start: number,
  end: number,
  source: ObjectiveSourceKind
): void {
  if (!isValidObjectiveName(name)) {
    return;
  }
  if (out.some((m) => m.start === start && m.end === end)) {
    return;
  }
  out.push({ name, start, end, source });
}

function extractSelectorScores(token: CommandToken, out: ObjectiveMatch[]): void {
  if (!token.text.startsWith('@') || token.text.length < 4) {
    return;
  }
  const openBracket = token.text.indexOf('[');
  const closeBracket = token.text.lastIndexOf(']');
  if (openBracket === -1 || closeBracket <= openBracket) {
    return;
  }

  const inner = token.text.slice(openBracket + 1, closeBracket);
  const innerOffset = token.start + openBracket + 1;

  // Locate `scores={...}` at top level inside `[...]`
  let i = 0;
  let braceDepth = 0;
  let bracketDepth = 0;
  let inQuote: '"' | "'" | null = null;

  while (i < inner.length) {
    const ch = inner[i];
    if (inQuote) {
      if (ch === '\\' && i + 1 < inner.length) {
        i += 2;
        continue;
      }
      if (ch === inQuote) inQuote = null;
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
      if (bracketDepth > 0) bracketDepth--;
      i++;
      continue;
    }
    if (ch === '{') {
      braceDepth++;
      i++;
      continue;
    }
    if (ch === '}') {
      if (braceDepth > 0) braceDepth--;
      i++;
      continue;
    }

    if (braceDepth === 0 && bracketDepth === 0) {
      const rest = inner.slice(i);
      const scoresHeader = /^scores\s*=\s*\{/.exec(rest);
      const prevChar = i > 0 ? inner[i - 1] : ',';
      if (scoresHeader && (prevChar === ',' || /\s/.test(prevChar) || i === 0)) {
        const bodyStart = i + scoresHeader[0].length;
        // Find matching `}`
        let depth = 1;
        let j = bodyStart;
        while (j < inner.length && depth > 0) {
          if (inner[j] === '{') depth++;
          else if (inner[j] === '}') depth--;
          j++;
        }
        const bodyEnd = depth === 0 ? j - 1 : inner.length;
        const body = inner.slice(bodyStart, bodyEnd);
        const bodyBaseOffset = innerOffset + bodyStart;

        // Parse comma-separated `objectiveName=range`
        let segStart = 0;
        for (let k = 0; k <= body.length; k++) {
          if (k === body.length || body[k] === ',') {
            const seg = body.slice(segStart, k);
            const eqIdx = seg.indexOf('=');
            if (eqIdx !== -1) {
              const rawKey = seg.slice(0, eqIdx);
              const lead = rawKey.length - rawKey.trimStart().length;
              const objName = rawKey.trim();
              pushObjective(
                out,
                objName,
                bodyBaseOffset + segStart + lead,
                bodyBaseOffset + segStart + lead + objName.length,
                'selector'
              );
            }
            segStart = k + 1;
          }
        }
        i = j;
        continue;
      }
    }
    i++;
  }
}

function extractJsonScoreObjectives(line: string, out: ObjectiveMatch[]): void {
  // Match `"score": { ... "objective": "objName" ... }` and SNBT `score: { ... objective: "objName" ... }`
  const scoreBlockRegex = /(?:"score"|score)\s*:\s*\{/g;
  let match: RegExpExecArray | null;

  while ((match = scoreBlockRegex.exec(line)) !== null) {
    const bodyStart = match.index + match[0].length;
    let depth = 1;
    let i = bodyStart;
    let inQuote: '"' | "'" | null = null;

    while (i < line.length && depth > 0) {
      const ch = line[i];
      if (inQuote) {
        if (ch === '\\' && i + 1 < line.length) {
          i += 2;
          continue;
        }
        if (ch === inQuote) inQuote = null;
        i++;
        continue;
      }
      if (ch === '"' || ch === "'") {
        inQuote = ch;
      } else if (ch === '{') {
        depth++;
      } else if (ch === '}') {
        depth--;
      }
      i++;
    }

    const bodyEnd = depth === 0 ? i - 1 : line.length;
    const body = line.slice(bodyStart, bodyEnd);
    const objRegex = /(?:"objective"|objective)\s*:\s*(?:"([^"\\]+)"|'([^'\\]+)')/g;
    let objMatch: RegExpExecArray | null;

    while ((objMatch = objRegex.exec(body)) !== null) {
      const name = objMatch[1] ?? objMatch[2];
      if (!name) continue;
      const quoteChar = objMatch[1] !== undefined ? '"' : "'";
      const quotePos = objMatch[0].lastIndexOf(quoteChar, objMatch[0].length - 2);
      const start = bodyStart + objMatch.index + quotePos + 1;
      const end = start + name.length;
      pushObjective(out, name, start, end, 'json-score');
    }
  }
}

function parseCommandTokensForObjectives(tokens: CommandToken[], startIdx: number, out: ObjectiveMatch[]): void {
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
        parseCommandTokensForObjectives(tokens, i + 1, out);
        return;
      }
      if ((sub === 'if' || sub === 'unless') && i + 1 < tokens.length && tokens[i + 1].text === 'score') {
        // if|unless score <target> <objective> matches <range>
        // if|unless score <target> <objective> <op> <source> <sourceObjective>
        if (i + 3 < tokens.length) {
          const obj1 = tokens[i + 3];
          pushObjective(out, obj1.text, obj1.start, obj1.end, 'execute');
        }
        if (i + 4 < tokens.length) {
          const op = tokens[i + 4].text;
          if (op === 'matches') {
            i += 6;
            continue;
          }
          if (SCORE_COMPARE_OPS.has(op) && i + 6 < tokens.length) {
            const obj2 = tokens[i + 6];
            pushObjective(out, obj2.text, obj2.start, obj2.end, 'execute');
            i += 7;
            continue;
          }
        }
        i += 4;
        continue;
      }
      if (
        sub === 'store' &&
        i + 4 < tokens.length &&
        (tokens[i + 1].text === 'result' || tokens[i + 1].text === 'success') &&
        tokens[i + 2].text === 'score'
      ) {
        // store result|success score <target> <objective>
        const obj = tokens[i + 4];
        pushObjective(out, obj.text, obj.start, obj.end, 'execute');
        i += 5;
        continue;
      }
      i++;
    }
    return;
  }

  if (cmd === 'scoreboard' && startIdx + 2 < tokens.length) {
    const group = tokens[startIdx + 1].text;
    const action = tokens[startIdx + 2].text;

    if (group === 'objectives') {
      if ((action === 'add' || action === 'remove' || action === 'modify') && startIdx + 3 < tokens.length) {
        const obj = tokens[startIdx + 3];
        pushObjective(out, obj.text, obj.start, obj.end, 'scoreboard');
      } else if (action === 'setdisplay' && startIdx + 4 < tokens.length) {
        const obj = tokens[startIdx + 4];
        pushObjective(out, obj.text, obj.start, obj.end, 'scoreboard');
      }
      return;
    }

    if (group === 'players') {
      if (
        (action === 'get' ||
          action === 'set' ||
          action === 'add' ||
          action === 'remove' ||
          action === 'reset' ||
          action === 'enable') &&
        startIdx + 4 < tokens.length
      ) {
        const obj = tokens[startIdx + 4];
        pushObjective(out, obj.text, obj.start, obj.end, 'scoreboard');
      } else if (action === 'operation') {
        // scoreboard players operation <target> <targetObj> <op> <source> <sourceObj>
        if (startIdx + 4 < tokens.length) {
          const obj1 = tokens[startIdx + 4];
          pushObjective(out, obj1.text, obj1.start, obj1.end, 'scoreboard');
        }
        if (startIdx + 7 < tokens.length) {
          const obj2 = tokens[startIdx + 7];
          pushObjective(out, obj2.text, obj2.start, obj2.end, 'scoreboard');
        }
      } else if (action === 'display' && startIdx + 5 < tokens.length) {
        // scoreboard players display name|numberformat <target> <objective> ...
        const displaySub = tokens[startIdx + 3].text;
        if (displaySub === 'name' || displaySub === 'numberformat') {
          const obj = tokens[startIdx + 5];
          pushObjective(out, obj.text, obj.start, obj.end, 'scoreboard');
        }
      }
      return;
    }
  }

  if (cmd === 'trigger' && startIdx + 1 < tokens.length) {
    const obj = tokens[startIdx + 1];
    pushObjective(out, obj.text, obj.start, obj.end, 'trigger');
    return;
  }
}

/**
 * Extracts all scoreboard objective occurrences on a single `.mcfunction` line.
 */
export function extractScoreboardObjectives(line: string): ObjectiveMatch[] {
  const trimmed = line.trim();
  if (!trimmed || trimmed.startsWith('#')) {
    return [];
  }

  const tokens = tokenizeCommandLine(line);
  if (tokens.length === 0) {
    return [];
  }

  const matches: ObjectiveMatch[] = [];

  for (const token of tokens) {
    extractSelectorScores(token, matches);
  }

  parseCommandTokensForObjectives(tokens, 0, matches);
  extractJsonScoreObjectives(line, matches);

  matches.sort((a, b) => a.start - b.start);
  return matches;
}

/**
 * Finds the scoreboard objective strictly at the current cursor position or selection.
 * Returns `undefined` when the cursor/selection is not on a recognized objective token.
 */
export function findObjectiveAtSelection(
  line: string,
  selStart: number,
  selEnd: number
): ObjectiveMatch | undefined {
  const matches = extractScoreboardObjectives(line);
  if (matches.length === 0) {
    return undefined;
  }

  if (selStart === selEnd) {
    return matches.find((m) => m.start <= selStart && selStart <= m.end);
  }

  const slice = line.slice(selStart, selEnd);
  const trimmed = slice.trim();
  if (!trimmed) {
    return undefined;
  }
  const lead = slice.length - slice.trimStart().length;
  const trimStart = selStart + lead;
  const trimEnd = trimStart + trimmed.length;

  return matches.find((m) => trimStart >= m.start && trimEnd <= m.end);
}

/**
 * Formats an optional scoreboard displayName:
 * - Empty/whitespace -> undefined
 * - Starts with `{`, `[`, or `"` -> kept verbatim (JSON / SNBT component)
 * - Plain text -> JSON-quoted string
 */
export function formatDisplayName(input: string | undefined): string | undefined {
  if (!input) {
    return undefined;
  }
  const trimmed = input.trim();
  if (!trimmed) {
    return undefined;
  }
  if (trimmed.startsWith('{') || trimmed.startsWith('[') || trimmed.startsWith('"')) {
    return trimmed;
  }
  return JSON.stringify(trimmed);
}

export function buildScoreboardAddCommand(
  objectiveName: string,
  criteria: string,
  displayName?: string
): string {
  const formattedDisplay = formatDisplayName(displayName);
  if (formattedDisplay) {
    return `scoreboard objectives add ${objectiveName} ${criteria} ${formattedDisplay}`;
  }
  return `scoreboard objectives add ${objectiveName} ${criteria}`;
}

function escapeRegExp(str: string): string {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Checks whether an objective is already defined via `scoreboard objectives add <name>` in the file content.
 */
export function isObjectiveDefined(fileContent: string, objectiveName: string): boolean {
  const pattern = new RegExp(`^\\s*/?scoreboard\\s+objectives\\s+add\\s+${escapeRegExp(objectiveName)}(?:\\s|$)`);
  const lines = fileContent.split(/\r?\n/);
  return lines.some((line) => !line.trimStart().startsWith('#') && pattern.test(line));
}

export type ScoreboardInsertPosition = 'end' | 'start' | 'line';

/**
 * Inserts a command line into existing file content at the requested position
 * (`end`, `start`, or 1-based `line`) while preserving EOL style.
 */
export function insertCommandLine(
  fileContent: string,
  commandLine: string,
  position: ScoreboardInsertPosition = 'end',
  lineNumber = 1
): string {
  if (fileContent.length === 0) {
    return `${commandLine}\n`;
  }

  const eol = fileContent.includes('\r\n') ? '\r\n' : '\n';

  if (position === 'end') {
    if (fileContent.endsWith('\n')) {
      return `${fileContent}${commandLine}${eol}`;
    }
    return `${fileContent}${eol}${commandLine}${eol}`;
  }

  if (position === 'start') {
    return `${commandLine}${eol}${fileContent}`;
  }

  const hasTrailingNewline = fileContent.endsWith('\n');
  const rawBody = hasTrailingNewline
    ? fileContent.endsWith('\r\n')
      ? fileContent.slice(0, -2)
      : fileContent.slice(0, -1)
    : fileContent;
  const lines = rawBody.split(/\r?\n/);

  const targetIndex = Math.max(0, Math.floor(lineNumber) - 1);
  if (targetIndex >= lines.length) {
    lines.push(commandLine);
    return `${lines.join(eol)}${eol}`;
  }

  lines.splice(targetIndex, 0, commandLine);
  return `${lines.join(eol)}${hasTrailingNewline ? eol : ''}`;
}

/**
 * Appends a command line to existing file content while preserving EOL style.
 */
export function appendCommandLine(fileContent: string, commandLine: string): string {
  return insertCommandLine(fileContent, commandLine, 'end');
}
