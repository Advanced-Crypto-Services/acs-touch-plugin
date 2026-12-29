#!/usr/bin/env node
// Runs for each Claude Code hook in hooks/hooks.json, and with "codex" for each Codex hook in codex/hooks.json. It
// prints nothing and always exits 0, so it can never answer a request, stop a turn or show an error to the agent.
import { readFileSync, rmSync } from 'node:fs';
import { join } from 'node:path';
import { setTimeout as sleep } from 'node:timers/promises';
import { toEvent } from '../lib/events.mjs';
import { dataDir, readJson, readLink, sendEvent, writeJson } from '../lib/touch.mjs';

const WAIT_MS = 30000; // The Touch is off or away: do not try again for this long.
const RETRY_MS = 20000; // Codex tries a failed request again, up to 5 times. Tell the owner only when it gave up.
const SEND_MS = { SessionEnd: 1000, Interrupt: 2000 };

/** Codex can let a second model answer its requests. Then nobody waits for the owner. The hook input does not say so;
 *  the transcript does. When its format changes, this is false and the owner gets the alert. */
function answersItself(input) {
  try {
    const text = readFileSync(input.transcript_path, 'utf8');
    const at = text.lastIndexOf('"approvals_reviewer":"');
    return at >= 0 && !text.startsWith('"approvals_reviewer":"user"', at);
  } catch {
    return false;
  }
}

/** false: something else happened in this session after the failed request. */
async function gaveUp(file, now) {
  const mine = `${now}-${process.pid}`;
  writeJson(file, mine);
  for (const end = Date.now() + RETRY_MS; Date.now() < end; await sleep(500)) if (readJson(file) !== mine) return false;
  rmSync(file, { force: true });
  return true;
}

async function main() {
  const now = Date.now();
  const codex = process.argv[2] === 'codex';
  const link = readLink();
  if (!link) return;
  let text = '';
  for await (const chunk of process.stdin) text += chunk;
  const input = JSON.parse(text);
  const waitFile = join(dataDir(), 'wait.json');
  const id = String(input.session_id).replace(/[^\w-]/g, '');
  const lastFile = join(dataDir(), 'sessions', `${id}.json`);
  const ending = input.hook_event_name === 'SessionEnd';
  const event = toEvent(input, readJson(lastFile), now, codex ? 'Codex' : 'Claude Code');
  if (codex) {
    const failedFile = join(dataDir(), 'sessions', `${id}.failed.json`);
    if (input.hook_event_name !== 'PostModelRequest' || input.status !== 'failed') rmSync(failedFile, { force: true });
    else if (event && !(await gaveUp(failedFile, now))) return;
    if (input.hook_event_name === 'PermissionRequest' && answersItself(input)) return;
  }
  if (event && now >= (readJson(waitFile)?.until ?? 0)) {
    try {
      await sendEvent(link, event, SEND_MS[input.hook_event_name] ?? 4000);
      if (!ending) writeJson(lastFile, { state: event.state, t: now });
    } catch {
      writeJson(waitFile, { until: Date.now() + WAIT_MS });
    }
  }
  if (ending) rmSync(lastFile, { force: true });
}

main()
  .catch(() => {})
  .finally(() => process.exit(0));
