// The computer's side of pairing: SPAKE2 (RFC 9382, P256-SHA256-HKDF-HMAC), party A. See docs/agents.md.
// Node has no SPAKE2 and no point addition, so the curve math is here, with BigInt and no packages.
import { createHash, createHmac, randomBytes } from 'node:crypto';

const P = 2n ** 256n - 2n ** 224n + 2n ** 192n + 2n ** 96n - 1n;
const B = 0x5ac635d8aa3a93e7b3ebbd55769886bc651d06b0cc53b0f63bce3c3e27d2604bn;
const ORDER = 0xffffffff00000000ffffffffffffffffbce6faada7179e84f3b9cac2fc632551n;
const G = [
  0x6b17d1f2e12c4247f8bce6e563a440f277037d812deb33a0f4a13945d898c296n,
  0x4fe342e2fe1a7f9b8ee7eb4a7c0f9e162bce33576b315ececbb6406837bf51f5n,
];
const ID_A = 'acs-touch-plugin';
const ID_B = 'acs-touch';
const KEY_LABEL = 'acs-touch agents message key v1';

const mod = (a, m = P) => ((a % m) + m) % m;

function power(base, exp, m = P) {
  let r = 1n;
  for (let b = mod(base, m), e = exp; e > 0n; e >>= 1n, b = (b * b) % m) if (e & 1n) r = (r * b) % m;
  return r;
}

const inverse = (a) => power(a, P - 2n);
const onCurve = ([x, y]) => mod(y * y - (x * x * x - 3n * x + B)) === 0n;

/** Affine addition. null is the point at infinity. */
function add(a, b) {
  if (!a) return b;
  if (!b) return a;
  let slope;
  if (a[0] === b[0]) {
    if (mod(a[1] + b[1]) === 0n) return null;
    slope = mod((3n * a[0] * a[0] - 3n) * inverse(2n * a[1]));
  } else {
    slope = mod((b[1] - a[1]) * inverse(mod(b[0] - a[0])));
  }
  const x = mod(slope * slope - a[0] - b[0]);
  return [x, mod(slope * (a[0] - x) - a[1])];
}

function multiply(k, point) {
  let r = null;
  for (let p = point, e = k; e > 0n; e >>= 1n, p = add(p, p)) if (e & 1n) r = add(r, p);
  return r;
}

const negate = ([x, y]) => [x, mod(-y)];
const toInt = (buf) => BigInt(`0x${Buffer.from(buf).toString('hex')}`);
const bytes32 = (n) => Buffer.from(n.toString(16).padStart(64, '0'), 'hex');
const encode = ([x, y]) => Buffer.concat([Buffer.of(4), bytes32(x), bytes32(y)]);

function decode(buf) {
  if (buf.length !== 65 || buf[0] !== 4) throw new Error('bad point');
  const p = [toInt(buf.subarray(1, 33)), toInt(buf.subarray(33))];
  if (p[0] >= P || p[1] >= P || !onCurve(p)) throw new Error('bad point');
  return p;
}

function decompress(hex) {
  const x = BigInt(`0x${hex.slice(2)}`);
  const y = power(x * x * x - 3n * x + B, (P + 1n) / 4n);
  return [x, (y & 1n) === BigInt(parseInt(hex.slice(0, 2), 16) & 1) ? y : P - y];
}

const M = decompress('02886e2f97ace46e55ba9dd7242579f2993b64e16ef3dcab95afd497333d8fa12f');
const N = decompress('03d8bbd6c639c62937b04d997f38c3770719c629d7014d49a24b4f98baa1292b49');

const sha256 = (...parts) => createHash('sha256').update(Buffer.concat(parts)).digest();
const hmac = (key, ...parts) => createHmac('sha256', key).update(Buffer.concat(parts)).digest();

/** "k7q-42m" -> "K7Q42M" */
export const cleanCode = (code) => code.toUpperCase().replace(/[^A-Z0-9]/g, '');

function codeToScalar(code) {
  const c = Buffer.from(code);
  return mod(toInt(Buffer.concat([sha256(c, Buffer.of(0)), sha256(c, Buffer.of(1))])), ORDER);
}

/** Step 1. Send pA to the Touch, then call finish() with its pB. */
export function startPairing(code, test = {}) {
  const w = test.w ?? codeToScalar(cleanCode(code));
  const x = test.x ?? 1n + mod(toInt(randomBytes(48)), ORDER - 1n);
  const pA = encode(add(multiply(x, G), multiply(w, M)));
  return {
    pA,
    finish(pB) {
      const k = multiply(x, add(decode(pB), negate(multiply(w, N))));
      if (!k) throw new Error('bad point');
      const part = (b) => {
        const len = Buffer.alloc(8);
        len.writeBigUInt64LE(BigInt(b.length));
        return Buffer.concat([len, b]);
      };
      const tt = Buffer.concat(
        [Buffer.from(test.idA ?? ID_A), Buffer.from(test.idB ?? ID_B), pA, pB, encode(k), bytes32(w)].map(part),
      );
      const hash = sha256(tt);
      const ke = hash.subarray(0, 16);
      const prk = hmac(Buffer.alloc(32), hash.subarray(16));
      const kc = hmac(prk, Buffer.from('ConfirmationKeys\x01'));
      return {
        confA: hmac(kc.subarray(0, 16), tt),
        confB: hmac(kc.subarray(16), tt),
        key: hmac(ke, Buffer.from(KEY_LABEL)),
      };
    },
  };
}
