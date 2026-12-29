// Talks to the Touch on the local network. The messages are encrypted: see README.md.
import { createCipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { mkdirSync, readFileSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { homedir, hostname } from 'node:os';
import { dirname, join } from 'node:path';
import { cleanCode, startPairing } from './pake.mjs';

export const VERSION = 1;

export const dataDir = () => process.env.ACS_TOUCH_DIR || join(homedir(), '.config', 'acs-touch');
const linkFile = () => join(dataDir(), 'link.json');

export function readJson(file) {
  try {
    return JSON.parse(readFileSync(file, 'utf8'));
  } catch {
    return null;
  }
}

/** Writes in one step, so another hook never reads half a file. Only this user can read it: it can hold the key. */
export function writeJson(file, value) {
  mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const part = `${file}.${process.pid}`;
  writeFileSync(part, JSON.stringify(value), { mode: 0o600 });
  renameSync(part, file);
}

export const readLink = () => readJson(linkFile());
export const removeLink = () => rmSync(linkFile(), { force: true });

export function seal(key, aad, value) {
  const nonce = randomBytes(12);
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(aad));
  const c = Buffer.concat([cipher.update(value, 'utf8'), cipher.final(), cipher.getAuthTag()]);
  return { n: nonce.toString('hex'), c: c.toString('hex') };
}

export const keyId = (key) => createHmac('sha256', key).update('id').digest('hex').slice(0, 8);

export function eventBody(keyHex, event) {
  const key = Buffer.from(keyHex, 'hex');
  const k = keyId(key);
  return { v: VERSION, k, ...seal(key, `acs-agents-${VERSION}|${k}`, JSON.stringify(event)) };
}

async function httpPost(host, path, body, timeoutMs) {
  const res = await fetch(`http://${host}${path}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
    redirect: 'error',
  });
  return { status: res.status, json: await res.json().catch(() => ({})) };
}

export const sendEvent = (link, event, timeoutMs) =>
  httpPost(link.host, '/agents/event', eventBody(link.key, event), timeoutMs);

export function cleanHost(input) {
  const host = input.trim().replace(/^http:\/\//i, '').replace(/\/+$/, '');
  if (!/^[a-z0-9.-]+(:\d{1,5})?$/i.test(host)) throw new Error('That is not an address. Use the one on the Touch.');
  return host;
}

const REASONS = {
  not_pairing: 'The Touch does not show a pairing code. Open Settings, Device, Agents on the Touch.',
  wrong_code: 'That pairing code is not right. The Touch now shows a new one.',
  locked: 'Too many tries. Close the Agents page on the Touch and open it again.',
  start_again: 'The pairing was interrupted. Try again with the code on the Touch.',
};

/** Pairs with the Touch and saves the link. post is for the tests. */
export async function link(hostInput, code, post = httpPost) {
  const host = cleanHost(hostInput);
  if (cleanCode(code).length !== 6) throw new Error('The pairing code has 6 letters and numbers.');
  const call = async (body) => {
    let res;
    try {
      res = await post(host, '/agents/pair', { v: VERSION, ...body }, 15000);
    } catch {
      throw new Error(`No answer from ${host}. Check the address. The computer and the Touch must be on one network.`);
    }
    if (res.status !== 200) throw new Error(REASONS[res.json?.error] ?? `The Touch refused the link (${res.status}).`);
    return res.json;
  };
  const pairing = startPairing(code);
  const first = await call({ pA: pairing.pA.toString('hex') });
  const { confA, confB, key } = pairing.finish(Buffer.from(String(first.pB), 'hex'));
  const name = hostname().replace(/\.local$/, '');
  const second = await call({ cA: confA.toString('hex'), ...seal(key, `acs-agents-${VERSION}|pair`, name) });
  const answer = Buffer.from(String(second.cB), 'hex');
  if (answer.length !== confB.length || !timingSafeEqual(answer, confB))
    throw new Error('That device did not prove that it is your Touch. Nothing was linked.');
  writeJson(linkFile(), { host, key: key.toString('hex') });
  return host;
}
