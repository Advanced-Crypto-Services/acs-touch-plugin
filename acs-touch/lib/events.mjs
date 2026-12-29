// Turns the input of a Claude Code or Codex hook into one event for the Touch. Pure functions: no files, no network.
import { createHash } from 'node:crypto';
import { basename, relative } from 'node:path';

const MAX = { project: 40, why: 120, cmd: 400, text: 300 };

const SECRETS = [
  [/\b(authorization\s*:\s*)(?:(bearer|basic)\s+)?[^\s"']+/gi, '$1***'],
  [/\b(bearer\s+)[^\s"']{8,}/gi, '$1***'],
  [/([a-z0-9_-]*(?:password|passwd|secret|token|api[_-]?key|access[_-]?key|private[_-]?key)["']?\s*[=:]\s*)("[^"]*"|'[^']*'|[^\s"',;&|]+)/gi, '$1***'],
  [/(--?(?:password|passwd|secret|token|api-?key)\s+)("[^"]*"|'[^']*'|\S+)/gi, '$1***'],
  [/(\b[a-z][a-z0-9+.-]*:\/\/[^\s:/@]*:)[^\s@]+@/gi, '$1***@'],
  [/\b(sk-|pk_|sk_|rk_|ghp_|gho_|ghs_|ghu_|github_pat_|glpat-|xox[abprs]-|AKIA|ASIA|AIza|npm_)[A-Za-z0-9_-]{8,}/g, '$1***'],
  [/\beyJ[\w-]{10,}\.[\w-]+\.[\w-]*/g, '***'],
  [/-----BEGIN [A-Z ]*PRIVATE KEY-----[\s\S]*?(-----END [A-Z ]*PRIVATE KEY-----|$)/g, '***'],
];

/** Hides common passwords and keys. It cannot know every one: README.md says so. */
export const hideSecrets = (text) => SECRETS.reduce((t, [pattern, to]) => t.replace(pattern, to), text);

const PLAIN = { '\u2018': "'", '\u2019': "'", '\u201c': '"', '\u201d': '"', '\u2013': '-', '\u2014': '-', '\u2026': '...', '\u2022': '-', '\u2192': '->', '\u00a0': ' ' };

/** The fonts on the Touch have ASCII 32-126 only. */
export const plain = (text) =>
  String(text ?? '')
    .replace(/[\u2013-\u2026\u2192\u00a0]/g, (c) => PLAIN[c] ?? c)
    .normalize('NFKD')
    .replace(/\s+/g, ' ')
    .replace(/[^\x20-\x7e]/g, '')
    .trim();

export function cut(text, max) {
  const t = plain(hideSecrets(String(text ?? '')));
  return t.length <= max ? t : `${t.slice(0, max - 3).trimEnd()}...`;
}

/** The last message without its Markdown marks, up to the first empty line. */
export function firstWords(markdown) {
  const blocks = String(markdown ?? '').replace(/```[\s\S]*?(```|$)/g, '\n\n').split(/\n\s*\n/);
  const line = blocks.map((b) => b.replace(/\[([^\]]*)\]\([^)]*\)/g, '$1').replace(/^\s*(#+|[-*>]|\d+\.)\s+/gm, '').replace(/[*_`]/g, '').trim()).find(Boolean);
  return cut(line, MAX.text);
}

/** The files in a Codex patch, for example "src/a.ts and 2 more". */
function patchFiles(patch) {
  const files = [...String(patch ?? '').matchAll(/^\*\*\* (?:Add|Update|Delete) File: (.+)$/gm)].map((m) => m[1].trim());
  return files.length > 1 ? `${files[0]} and ${files.length - 1} more` : (files[0] ?? '');
}

function request(input) {
  const tool = String(input.tool_name ?? '');
  const args = input.tool_input ?? {};
  if (tool === 'Bash' || tool === 'PowerShell')
    return { kind: 'command', cmd: cut(args.command, MAX.cmd), why: cut(args.description, MAX.why) };
  if (tool === 'apply_patch') return { kind: 'edit', cmd: cut(patchFiles(args.command), MAX.cmd), why: cut(args.description, MAX.why) };
  if (args.file_path || args.notebook_path) {
    const file = String(args.file_path ?? args.notebook_path);
    const inside = input.cwd ? relative(input.cwd, file) : file;
    return { kind: tool === 'Read' ? 'other' : 'edit', cmd: cut(inside.startsWith('..') ? file : inside, MAX.cmd) };
  }
  if (tool === 'AskUserQuestion' || tool === 'request_user_input')
    return { kind: 'question', why: cut(args.questions?.[0]?.question, MAX.why) };
  if (tool === 'ExitPlanMode') return { kind: 'question', why: 'Its plan is ready for you to check.' };
  return { kind: 'other', why: cut(`It wants to use ${tool.replace(/^mcp__/, '').replace(/__/g, ' ')}.`, MAX.why) };
}

/** Codex can give the error as the JSON text from the server. */
function errorText(error) {
  try {
    return JSON.parse(error).error.message ?? error;
  } catch {
    return error;
  }
}

/** null: nothing to tell the Touch. last: what the last sent event of this session said. */
export function toEvent(input, last, now, agent = 'Claude Code') {
  const base = {
    t: now,
    id: createHash('sha256').update(String(input.session_id)).digest('hex').slice(0, 12),
    agent,
    project: cut(basename(String(input.cwd ?? '')) || 'Project', MAX.project),
  };
  switch (input.hook_event_name) {
    case 'UserPromptSubmit':
      return { ...base, state: 'working' };
    case 'PermissionRequest':
    case 'PreToolUse': // Codex, for its questions only: see codex/hooks.json
      return { ...base, state: 'needs', ...request(input) };
    case 'PostToolUse':
    case 'PostToolUseFailure':
      // The answer was given, or a sign of life every 5 minutes. Not one message for each tool.
      return last?.state === 'needs' || !last || now - last.t > 300000 ? { ...base, state: 'working' } : null;
    case 'Stop':
      return { ...base, state: 'done', text: firstWords(input.last_assistant_message) };
    case 'StopFailure':
      return { ...base, state: 'failed', text: firstWords(input.last_assistant_message ?? input.error) };
    case 'PostModelRequest':
      // Codex has no hook for a turn that failed. A subagent's request has another thread id: its parent goes on.
      return input.status === 'failed' && (input.thread_id ?? input.session_id) === input.session_id
        ? { ...base, state: 'failed', text: firstWords(errorText(input.error)) }
        : null;
    case 'Interrupt':
      return { ...base, state: 'stopped' };
    case 'SessionEnd':
      return { ...base, state: 'gone' };
    default:
      return null;
  }
}
