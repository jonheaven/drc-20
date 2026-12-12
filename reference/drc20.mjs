// DRC-20 reference ledger.
//
// Pure functions over an in-memory key/value map. No chain access: the caller
// feeds it the already-resolved events of a block, in chain order.
//
//   parseOp(contentType, body)                   -> Op | null
//   applyNew(kv, ctx, id, op, to)                -> boolean   (true = live transfer inscription)
//   applyTransfer(kv, ctx, id, from, to | null)  -> boolean   (first move of a live transfer inscription)
//   applySend(kv, ctx, send)                     -> Receipt   (DRAFT extension, docs/SST.md; off by default)
//
// The rules are the ones the deployed DRC-20 ledger follows (wonky-dogeord,
// CC0-1.0, https://github.com/tylordius/wonky-dogeord, commit 206003f), as
// ported to Rust in dogex `src/indexer/updater/drc20_v1.rs`. spec.md is the
// prose; this file is the executable form. Where they disagree, fix one.
//
// v1.1 (spec §3) adds the 1-3, 5 and 6 byte tick namespaces, ASCII charset only.
// It writes no key that v1 writes, so a 4-byte ledger is unchanged by it.
// ctx.ledger = 'v1' runs the strict 4-byte rules for comparing with v1 indexers.

export const PROTOCOL = 'drc-20';
export const MAX_DECIMAL_WIDTH = 18;
export const TICK_BYTES = 4; // the v1 namespace: any 4 UTF-8 bytes
export const TICK_MAX_BYTES = 6; // v1.1: 1-3, 5 and 6 byte namespaces
export const TICK_CHARSET = /^[A-Za-z0-9-]+$/; // v1.1 namespaces only (BRC-20's 6-byte charset)
export const LEDGER = 'v1.1'; // default rules; pass ctx.ledger = 'v1' for the 4-byte-only ledger
export const CURSED = 'cursed:'; // key prefix of the cursed record: new-length ticks inscribed below activation
export const ACTIVATION_HEIGHT = 6_495_900; // v1.1: 1-3, 5 and 6 byte ticks count only in inscriptions at or above this height
export const MIN_BODY_BYTES = 40;
export const U128_MAX = (1n << 128n) - 1n;
export const U64_MAX = (1n << 64n) - 1n;

// ---------------------------------------------------------------------------
// Numbers (bigdecimal 0.4 `from_str`, restricted to what DRC-20 can use)
// ---------------------------------------------------------------------------

function pow10(n) {
  const v = 10n ** BigInt(n);
  return v <= U128_MAX ? v : null;
}

/** `{ mantissa: bigint | null, scale }`. mantissa null = does not fit u128, which every rule rejects. */
export function parseNum(s) {
  if (typeof s !== 'string') return null;
  if (s.startsWith('.') || s.endsWith('.') || /[eE+-]/.test(s)) return null;
  const dot = s.indexOf('.');
  const lead = dot === -1 ? s : s.slice(0, dot);
  const trail = dot === -1 ? '' : s.slice(dot + 1);
  if (trail.includes('.')) return null;
  const joined = lead + trail;
  if (joined === '' || joined.startsWith('_')) return null;
  if (!/^[0-9_]*$/.test(joined) || !/[0-9]/.test(joined)) return null;
  const scale = [...trail].filter((c) => c >= '0' && c <= '9').length;
  if (scale > MAX_DECIMAL_WIDTH) return null;
  let m = BigInt(joined.replace(/_/g, ''));
  if (m > U128_MAX) m = null;
  return { mantissa: m, scale };
}

const isZero = (n) => n.mantissa === 0n;

/** Exact integer value of n * 10^dec, or null when it is not an integer or does not fit u128. */
export function scaled(n, dec) {
  if (n.mantissa === null) return null;
  if (dec >= n.scale) {
    const p = pow10(dec - n.scale);
    if (p === null) return null;
    const v = n.mantissa * p;
    return v <= U128_MAX ? v : null;
  }
  const d = pow10(n.scale - dec);
  if (d === null) return null;
  return n.mantissa % d === 0n ? n.mantissa / d : null;
}

/** n > integer. */
function gtInt(n, k) {
  if (n.mantissa === null) return true;
  const p = pow10(n.scale);
  if (p === null) return false;
  const kp = k * p;
  if (kp > U128_MAX) return false;
  return n.mantissa > kp;
}

// ---------------------------------------------------------------------------
// Parsing
// ---------------------------------------------------------------------------

/** Deepest container nesting serde_json 1.x accepts by default (its recursion limit is 128; the outer object counts). */
export const MAX_JSON_DEPTH = 127;
const LONE_SURROGATE = /[\uD800-\uDBFF](?![\uDC00-\uDFFF])|(?<![\uD800-\uDBFF])[\uDC00-\uDFFF]/;

/**
 * JSON.parse accepts three things serde_json (wonky-dogeord, dogex, and most Rust
 * indexers) rejects. Any of them, anywhere in the body, makes it not an operation:
 *   - a lone surrogate escape such as "\ud800", in a key or a value
 *   - a number that does not fit a finite f64 (1e400, a 400-digit integer)
 *   - containers nested more than MAX_JSON_DEPTH deep
 */
function serdeAccepts(v, depth = 0) {
  if (typeof v === 'string') return !LONE_SURROGATE.test(v);
  if (typeof v === 'number') return Number.isFinite(v);
  if (v === null || typeof v !== 'object') return true;
  if (depth + 1 > MAX_JSON_DEPTH) return false;
  if (Array.isArray(v)) return v.every((x) => serdeAccepts(x, depth + 1));
  return Object.entries(v).every(([k, x]) => !LONE_SURROGATE.test(k) && serdeAccepts(x, depth + 1));
}

/** The operation in an inscription body, or null. Tick length is checked when the op runs, not here. */
export function parseOp(contentType, body) {
  const bytes = typeof body === 'string' ? new TextEncoder().encode(body) : body;
  if (!bytes || bytes.length < MIN_BODY_BYTES) return null;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
  if (typeof contentType !== 'string') return null;
  if (!contentType.startsWith('text/plain') && !contentType.startsWith('application/json')) return null;
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v) || v.p !== PROTOCOL) return null;
  if (!serdeAccepts(v)) return null;
  const str = (k) => (typeof v[k] === 'string' ? v[k] : undefined);
  const opt = (k) => (v[k] === undefined || v[k] === null ? undefined : typeof v[k] === 'string' ? v[k] : false);
  switch (v.op) {
    case 'deploy': {
      const tick = str('tick');
      const max = str('max');
      const lim = opt('lim');
      const dec = opt('dec');
      if (tick === undefined || max === undefined || lim === false || dec === false) return null;
      return { op: 'deploy', tick, max, lim, dec };
    }
    case 'mint':
    case 'transfer': {
      const tick = str('tick');
      const amt = str('amt');
      if (tick === undefined || amt === undefined) return null;
      return { op: v.op, tick, amt };
    }
    default:
      return null;
  }
}

const toHex = (bytes) => [...bytes].map((b) => b.toString(16).padStart(2, '0')).join('');

/**
 * Why a tick is refused under a ledger, or null if it is valid (spec §3).
 *   v1   : exactly 4 UTF-8 bytes, any characters.
 *   v1.1 : v1, plus 1-3, 5 or 6 bytes drawn only from A-Z a-z 0-9 and '-', in an inscription at
 *          height >= ACTIVATION_HEIGHT. The length is the tick's length as inscribed, never the
 *          length of its lowercase form. height defaults to "after activation" for direct calls.
 */
export function tickError(tick, ledger = LEDGER, height = Infinity) {
  if (typeof tick !== 'string') return 'InvalidTickLen';
  const n = new TextEncoder().encode(tick).length;
  if (n === TICK_BYTES) return null;
  if (ledger === 'v1' || n < 1 || n > TICK_MAX_BYTES) return 'InvalidTickLen';
  if (height < ACTIVATION_HEIGHT) return 'NotActivated';
  return TICK_CHARSET.test(tick) ? null : 'InvalidTickChar';
}

/**
 * Ledger key of a tick, or null if the tick is invalid.
 * v1   : lowercased bytes zero-padded to 16 bytes, hex (wonky-dogeord's key).
 * v1.1 : lowercased bytes, hex, NOT padded, for every length: ONE namespace across lengths
 *        (as thedoginalsexplorer). The 4-byte tick Kelvin-sign + a lowercases to "ka", so after
 *        activation a 2-byte "KA" deploy is a duplicate and a "KA" mint mints that token. `abc` and
 *        the 4-byte `abc\u0000` stay two tokens. Groups the same 4-byte ticks as v1, except ticks
 *        that differ only by trailing NULs after lowercasing (v1's padding merges them).
 */
export function tickKey(tick, ledger = LEDGER, height = Infinity) {
  if (tickError(tick, ledger, height)) return null;
  const low = new TextEncoder().encode(tick.toLowerCase());
  if (ledger !== 'v1') return toHex(low);
  if (low.length > TICK_BYTES * 4) return null;
  const buf = new Uint8Array(TICK_BYTES * 4);
  buf.set(low);
  return toHex(buf);
}

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

/** kv is a plain Map<string, any>. Keys match the dogex lane so state digests can be compared. */
export const keys = {
  token: (tk) => `t|${tk}`,
  balance: (script, tk) => `b|${script}|${tk}`,
  holder: (tk, script) => `h|${tk}|${script}`,
  transferable: (script, tk, id) => `tl|${script}|${tk}|${id}`,
  inscribeTransfer: (id) => `x|${id}`,
  receipt: (id) => `i|${id}`,
  holdersCount: (tk) => `hc|${tk}`,
  tokens: 's|tokens',
  cursedTokens: 's|cursed-tokens'
};

const bump = (kv, k, d) => kv.set(k, (kv.get(k) ?? 0) + d);
const big = (s) => BigInt(s ?? '0');
const getToken = (kv, tk) => kv.get(keys.token(tk));
const getBalance = (kv, script, tk, tick) =>
  kv.get(keys.balance(script, tk)) ?? { tick, overall: '0', transferable: '0' };

function insertHolder(kv, tk, script) {
  const k = keys.holder(tk, script);
  if (!kv.has(k)) {
    kv.set(k, '1');
    bump(kv, keys.holdersCount(tk), 1);
  }
}

function removeHolder(kv, tk, script) {
  const k = keys.holder(tk, script);
  if (kv.has(k)) {
    kv.delete(k);
    bump(kv, keys.holdersCount(tk), -1);
  }
}

class Refuse extends Error {}
const refuse = (name) => {
  throw new Refuse(name);
};

/**
 * Key of the token an operation names, and whether it is cursed (spec §3.4).
 * A 1-3, 5 or 6 byte tick below activation is not refused outright: it goes to the cursed record,
 * keyed CURSED + lowercase bytes, any characters. Cursed keys never meet live ones.
 */
function resolveTick(tick, ctx) {
  const err = tickError(tick, ctx.ledger, ctx.height);
  if (err === 'NotActivated') return { tk: CURSED + toHex(new TextEncoder().encode(tick.toLowerCase())), cursed: true };
  if (err) refuse(err);
  const tk = tickKey(tick, ctx.ledger, ctx.height);
  if (!tk) refuse('InvalidTickLen');
  return { tk, cursed: false };
}

function amountOf(token, amt) {
  const a = parseNum(amt);
  if (!a) refuse('InvalidNum');
  if (a.scale > token.decimal) refuse('AmountOverflow');
  return scaled(a, token.decimal) ?? U128_MAX;
}

// ---------------------------------------------------------------------------
// Operations
// ---------------------------------------------------------------------------

function deploy(kv, ctx, id, to, op) {
  const { tk, cursed } = resolveTick(op.tick, ctx);
  if (getToken(kv, tk)) refuse('DuplicateTick');
  const d = parseNum(op.dec ?? String(MAX_DECIMAL_WIDTH));
  if (!d) refuse('InvalidNum');
  const dv0 = scaled(d, 0);
  if (dv0 === null) refuse('InvalidInteger');
  if (dv0 > 255n) refuse('Overflow');
  const dv = Number(dv0);
  if (dv > MAX_DECIMAL_WIDTH) refuse('DecimalsTooLarge');
  const supply = parseNum(op.max);
  if (!supply) refuse('InvalidNum');
  if (isZero(supply) || gtInt(supply, U64_MAX)) refuse('InvalidSupply');
  const limit = parseNum(op.lim ?? op.max);
  if (!limit) refuse('InvalidNum');
  if (isZero(limit) || gtInt(limit, U64_MAX)) refuse('MintLimitOutOfRange');
  const s = scaled(supply, dv);
  if (s === null) refuse('InvalidInteger');
  const l = scaled(limit, dv);
  if (l === null) refuse('InvalidInteger');
  kv.set(keys.token(tk), {
    tick: op.tick,
    inscription_id: id,
    supply: s.toString(),
    limit_per_mint: l.toString(),
    decimal: dv,
    minted: '0',
    deploy_by: to,
    deployed_height: ctx.height,
    latest_mint_height: ctx.height,
    ...(cursed ? { cursed: true } : {})
  });
  bump(kv, cursed ? keys.cursedTokens : keys.tokens, 1);
  return null;
}

function mint(kv, ctx, to, op) {
  const { tk } = resolveTick(op.tick, ctx);
  const t = getToken(kv, tk);
  if (!t) refuse('TickNotFound');
  let a = amountOf(t, op.amt);
  if (a === 0n) refuse('InvalidZeroAmount');
  if (a > big(t.limit_per_mint)) refuse('AmountExceedLimit');
  const minted = big(t.minted);
  const supply = big(t.supply);
  if (minted >= supply) refuse('TickMinted');
  if (a + minted > supply) a = supply - minted;
  const b = getBalance(kv, to, tk, op.tick);
  const overall = big(b.overall) + a;
  if (overall > U128_MAX) refuse('Overflow');
  b.overall = overall.toString();
  kv.set(keys.balance(to, tk), b);
  insertHolder(kv, tk, to);
  t.minted = (minted + a).toString();
  t.latest_mint_height = ctx.height;
  kv.set(keys.token(tk), t);
  return a;
}

function inscribeTransfer(kv, ctx, id, to, op) {
  const { tk } = resolveTick(op.tick, ctx);
  const t = getToken(kv, tk);
  if (!t) refuse('TickNotFound');
  const a = amountOf(t, op.amt);
  if (a === 0n || a > big(t.supply)) refuse('AmountOverflow');
  const b = getBalance(kv, to, tk, op.tick);
  const overall = big(b.overall);
  const transferable = big(b.transferable);
  if (overall < transferable) refuse('Overflow');
  if (overall - transferable < a) refuse('InsufficientBalance');
  b.transferable = (transferable + a).toString();
  kv.set(keys.balance(to, tk), b);
  const info = { tick: t.tick, tk, amt: a.toString() };
  kv.set(keys.transferable(to, tk, id), info);
  kv.set(keys.inscribeTransfer(id), info);
  return a;
}

/**
 * A new inscription landed in an output of its own reveal, owned by `to`.
 * Returns true when it is now a live transfer inscription (track its UTXO).
 */
export function applyNew(kv, ctx, id, op, to) {
  let amount = null;
  let err = null;
  try {
    amount =
      op.op === 'deploy' ? deploy(kv, ctx, id, to, op) : op.op === 'mint' ? mint(kv, ctx, to, op) : inscribeTransfer(kv, ctx, id, to, op);
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    err = e.message;
  }
  kv.set(keys.receipt(id), {
    op: op.op === 'transfer' ? 'inscribe-transfer' : op.op,
    tick: op.tick,
    height: ctx.height,
    txid: ctx.txid,
    to,
    amount: amount === null ? null : amount.toString(),
    ok: err === null,
    err,
    ...(tickError(op.tick, ctx.ledger, ctx.height) === 'NotActivated' ? { cursed: true } : {})
  });
  return err === null && op.op === 'transfer';
}

/**
 * First move of a live transfer inscription. `to === null` means it went to
 * the fee, so the sender gets the balance back. Returns true when it settled.
 */
export function applyTransfer(kv, ctx, id, from, to) {
  const info = kv.get(keys.inscribeTransfer(id));
  if (!info) return false;
  const tk = info.tk ?? tickKey(info.tick, ctx.ledger);
  if (!tk) return false;
  // the cursed record is frozen at activation: a cursed transfer inscription moved at or above it settles nothing
  if (tk.startsWith(CURSED) && ctx.height >= ACTIVATION_HEIGHT) return false;
  let amount = null;
  let err = null;
  try {
    const tl = keys.transferable(from, tk, id);
    const t = kv.get(tl);
    if (!t) refuse('TransferableNotFound');
    const a = big(t.amt);
    const token = getToken(kv, tk);
    if (!token) refuse('TickNotFound');
    const fb = getBalance(kv, from, tk, token.tick);
    if (big(fb.overall) < a) refuse('Overflow');
    if (big(fb.transferable) < a) refuse('Overflow');
    const fo = big(fb.overall) - a;
    fb.overall = fo.toString();
    fb.transferable = (big(fb.transferable) - a).toString();
    kv.set(keys.balance(from, tk), fb);
    const toKey = to ?? from;
    const tb = getBalance(kv, toKey, tk, token.tick); // re-read: toKey may be `from`
    const next = big(tb.overall) + a;
    if (next > U128_MAX) refuse('Overflow');
    tb.overall = next.toString();
    kv.set(keys.balance(toKey, tk), tb);
    insertHolder(kv, tk, toKey);
    if (fo === 0n && from !== toKey) removeHolder(kv, tk, from);
    kv.delete(tl);
    kv.delete(keys.inscribeTransfer(id));
    amount = a;
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    err = e.message;
  }
  const prior = kv.get(keys.receipt(id)) ?? { op: 'inscribe-transfer', tick: info.tick, ok: true, err: null };
  kv.set(keys.receipt(id), {
    ...prior,
    op: 'transfer',
    height: ctx.height,
    txid: ctx.txid,
    from,
    to: to ?? from,
    amount: amount === null ? prior.amount ?? null : amount.toString(),
    ok: err === null,
    err
  });
  return err === null;
}

// ---------------------------------------------------------------------------
// DRAFT extension: single-step send (docs/SST.md). Not part of DRC-20 v1.
// ---------------------------------------------------------------------------

export const SEND_MARKER = 'drc-20'; // the ledger's own marker; the op name `send` is what makes it a send
export const MAX_OP_RETURN_DATA = 80;

/**
 * Parse the data of an OP_RETURN output. Returns { tick, amt } or null.
 * Strict: ASCII JSON, exactly the keys p, op, tick, amt, all strings, at most 80 bytes.
 */
export function parseSendData(data) {
  const bytes = typeof data === 'string' ? new TextEncoder().encode(data) : data;
  if (!bytes || bytes.length === 0 || bytes.length > MAX_OP_RETURN_DATA) return null;
  let text;
  try {
    text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes);
  } catch {
    return null;
  }
  let v;
  try {
    v = JSON.parse(text);
  } catch {
    return null;
  }
  if (v === null || typeof v !== 'object' || Array.isArray(v)) return null;
  const ks = Object.keys(v).sort().join(',');
  if (ks !== 'amt,op,p,tick') return null;
  if (v.p !== SEND_MARKER || v.op !== 'send') return null;
  if (typeof v.tick !== 'string' || typeof v.amt !== 'string') return null;
  return { tick: v.tick, amt: v.amt };
}

/**
 * Apply a single-step send. The caller has already resolved, from the chain:
 *   from   address of vin[0]'s prevout; only valid when that input is P2PKH and signed SIGHASH_ALL
 *   to     the first non-OP_RETURN output after the OP_RETURN output
 * Spends AVAILABLE balance only (overall - transferable): coins locked in a
 * transfer inscription are not touched.
 */
export function applySend(kv, ctx, { from, to, tick, amt, id }) {
  let amount = null;
  let err = null;
  try {
    if (!from || !to) refuse('NoParty');
    if (from === to) refuse('SelfSend');
    const tk = tickKey(tick, ctx.ledger, ctx.height);
    if (!tk) refuse(tickError(tick, ctx.ledger, ctx.height) ?? 'InvalidTickLen');
    const t = getToken(kv, tk);
    if (!t) refuse('TickNotFound');
    const a = amountOf(t, amt);
    if (a === 0n) refuse('InvalidZeroAmount');
    const fb = getBalance(kv, from, tk, t.tick);
    const overall = big(fb.overall);
    const locked = big(fb.transferable);
    if (overall < locked) refuse('Overflow');
    if (overall - locked < a) refuse('InsufficientBalance');
    const tb = getBalance(kv, to, tk, t.tick);
    const next = big(tb.overall) + a;
    if (next > U128_MAX) refuse('Overflow');
    fb.overall = (overall - a).toString();
    kv.set(keys.balance(from, tk), fb);
    tb.overall = next.toString();
    kv.set(keys.balance(to, tk), tb);
    insertHolder(kv, tk, to);
    if (overall - a === 0n) removeHolder(kv, tk, from);
    amount = a;
  } catch (e) {
    if (!(e instanceof Refuse)) throw e;
    err = e.message;
  }
  const r = {
    op: 'send',
    tick,
    height: ctx.height,
    txid: ctx.txid,
    from,
    to,
    amount: amount === null ? null : amount.toString(),
    ok: err === null,
    err
  };
  kv.set(keys.receipt(id ?? `${ctx.txid}:send`), r);
  return r;
}

// ---------------------------------------------------------------------------
// Digest (same construction as the dogex side-lane engine)
// ---------------------------------------------------------------------------

/** Consensus key prefixes folded into the digest; receipts and counters are not. */
export const DIGEST_PREFIXES = ['t|', 'b|', 'h|', 'tl|', 'x|'];

/**
 * Canonical, sorted dump of the consensus keys. Two indexers agree iff their dumps are equal.
 * The live ledger by default; { cursed: true } dumps the cursed record instead.
 */
export function stateDump(kv, { cursed = false } = {}) {
  const isCursed = (k, v) => k.includes(`|${CURSED}`) || (k.startsWith('x|') && String(v?.tk ?? '').startsWith(CURSED));
  return [...kv.entries()]
    .filter(([k]) => DIGEST_PREFIXES.some((p) => k.startsWith(p)))
    .filter(([k, v]) => isCursed(k, v) === cursed)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([k, v]) => `${k}=${JSON.stringify(v, Object.keys(v ?? {}).sort())}`)
    .join('\n');
}
