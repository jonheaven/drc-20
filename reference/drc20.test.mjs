import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import {
  parseOp,
  parseNum,
  scaled,
  tickKey,
  tickError,
  ACTIVATION_HEIGHT,
  CURSED,
  applyNew,
  applyTransfer,
  applySend,
  parseSendData,
  keys,
  stateDump
} from './drc20.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const vectors = JSON.parse(readFileSync(join(here, '..', 'vectors', 'conformance.json'), 'utf8'));

const hex = (h) => Uint8Array.from(h.match(/../g).map((b) => parseInt(b, 16)));
const norm = (v) => JSON.parse(JSON.stringify(v ?? null));

test('number grammar matches bigdecimal as DRC-20 uses it', () => {
  const ok = (s) => {
    const n = parseNum(s);
    return n && [n.mantissa, n.scale];
  };
  assert.deepEqual(ok('1_0'), [10n, 0]);
  assert.deepEqual(ok('1.0_0'), [100n, 2]);
  assert.deepEqual(ok('1._5'), [15n, 1]);
  assert.deepEqual(ok('1.__'), [1n, 0]);
  assert.deepEqual(ok('00012.3400'), [123400n, 4]);
  for (const bad of ['_1', '_', '', '.5', '5.', '1e3', '+1', '-1', ' 1', '1.2.3', '0x1', '1,0', '1.0000000000000000001']) {
    assert.equal(parseNum(bad), null, JSON.stringify(bad));
  }
  assert.equal(scaled(parseNum('8.0'), 0), 8n);
  assert.equal(scaled(parseNum('8.5'), 0), null);
});

test('v1 tick key is lowercase, 4 UTF-8 bytes, zero padded', () => {
  assert.equal(tickKey('DOGI', 'v1'), '646f6769' + '0'.repeat(24));
  assert.equal(tickKey('dogi', 'v1'), tickKey('DoGi', 'v1'));
  assert.equal(tickKey('dog', 'v1'), null);
  assert.equal(tickKey('doggo', 'v1'), null);
  assert.notEqual(tickKey('ébc', 'v1'), null); // 3 characters, 4 bytes
});

test('v1.1 groups 4-byte ticks as v1 does (one token per lowercase form)', () => {
  for (const [x, y] of [['DOGI', 'dogi'], ['ÉBC', 'ébc'], ['ÐOG', 'ðOG']]) {
    assert.equal(tickKey(x), tickKey(y), x + ' ' + y);
    assert.equal(tickKey(x, 'v1'), tickKey(y, 'v1'), x + ' ' + y);
  }
  assert.notEqual(tickKey('DOGI'), tickKey('DOGE'));
  // the one difference: v1's padding merges ticks that differ only by trailing NULs after lowercasing
  assert.equal(tickKey('\u212Aa\u0000', 'v1') === null, true); // 5 bytes: not a v1 tick
  assert.equal(tickKey('ka\u0000\u0000', 'v1'), tickKey('\u212Aa', 'v1'));
  assert.notEqual(tickKey('ka\u0000\u0000'), tickKey('\u212Aa'));
});

test('activation height: other lengths are ignored below it, judged by inscribed length', () => {
  assert.equal(tickError('PUPPY', 'v1.1', ACTIVATION_HEIGHT - 1), 'NotActivated');
  assert.equal(tickError('PUPPY', 'v1.1', ACTIVATION_HEIGHT), null);
  assert.equal(tickError('DOGI', 'v1.1', 1), null);
  assert.equal(tickError('\u212Aa', 'v1.1', 1), null); // 4 bytes as inscribed
  assert.equal(tickError('KA', 'v1.1', ACTIVATION_HEIGHT - 1), 'NotActivated');
  assert.equal(tickKey('KA'), tickKey('\u212Aa')); // one namespace after activation
});

test('v1.1 namespaces: 1-3, 5, 6 bytes, A-Z a-z 0-9 and hyphen only, unpadded keys', () => {
  assert.equal(tickKey('DOG'), '646f67');
  assert.equal(tickKey('PUPPY'), tickKey('puppy'));
  assert.equal(tickKey('DRC-20'), '6472632d3230');
  assert.equal(tickError('DOGECOIN'), 'InvalidTickLen');
  assert.equal(tickError(''), 'InvalidTickLen');
  // lookalikes of 4-letter tickers found on mainnet: every one is refused
  for (const t of ['D\u043eGI', 'D\u03bfGI', 'DOG\u0435', 'D\uff4fGI', 'D\u200bJT', 'BTC\u2800', 'ab|', 'DOGE ', '$DOGI', '\u00f0OGI']) {
    assert.equal(tickError(t), 'InvalidTickChar', JSON.stringify(t));
  }
  // two different strings, two tokens
  assert.notEqual(tickKey('abc'), tickKey('abc\u0000'));
});

for (const v of vectors.parse) {
  test(`parse ${v.id}: ${v.description}`, () => {
    let body = v.body;
    if (v.bodyHex) {
      assert.ok(v.bodyHex.length / 2 >= 40, 'vector must clear the 40-byte floor to test UTF-8');
      body = hex(v.bodyHex);
    }
    assert.deepEqual(norm(parseOp(v.contentType, body)), norm(v.expect));
  });
}

for (const v of vectors.sendParse) {
  test(`send parse ${v.id}: ${v.description}`, () => {
    assert.deepEqual(norm(parseSendData(v.data)), norm(v.expect));
  });
}

for (const sc of vectors.scenarios) {
  test(`scenario ${sc.id}: ${sc.description}`, () => {
    const kv = new Map();
    let n = 0;
    for (const s of sc.steps) {
      const ctx = { height: s.height ?? 1, txid: `tx${n++}`, ledger: sc.ledger };
      const where = `${sc.id} step ${n} (${s.do} ${s.id ?? ''})`;
      if (s.do === 'new') {
        let op = s.op;
        let parsed = true;
        if (s.body !== undefined) {
          op = parseOp(s.contentType ?? 'text/plain;charset=utf-8', s.body);
          parsed = op !== null;
          if (s.expect.parsed !== undefined) assert.equal(parsed, s.expect.parsed, where);
        }
        if (!parsed) {
          assert.equal(s.expect.ok ?? false, false, where);
          continue;
        }
        const live = applyNew(kv, ctx, s.id, op, s.to);
        const r = kv.get(keys.receipt(s.id));
        if (s.expect.ok !== undefined) assert.equal(r.ok, s.expect.ok, `${where}: ${r.err}`);
        if (s.expect.err !== undefined) assert.equal(r.err, s.expect.err, where);
        if (s.expect.live !== undefined) assert.equal(live, s.expect.live, where);
        assert.equal(r.cursed ?? false, s.expect.cursed ?? false, `${where} cursed`);
      } else if (s.do === 'move') {
        const settled = applyTransfer(kv, ctx, s.id, s.from, s.to);
        assert.equal(settled, s.expect.settled, where);
      } else if (s.do === 'send') {
        const r = applySend(kv, ctx, { from: s.from, to: s.to, tick: s.tick, amt: s.amt });
        assert.equal(r.ok, s.expect.ok, `${where}: ${r.err}`);
        if (s.expect.err !== undefined) assert.equal(r.err, s.expect.err, where);
      } else {
        assert.fail(`unknown step ${s.do}`);
      }
    }
    const c = sc.check ?? {};
    for (const [k, [overall, transferable]] of Object.entries(c.balances ?? {})) {
      const [addr, tick] = k.split(':');
      const b = kv.get(keys.balance(addr, tickKey(tick, sc.ledger))) ?? { overall: '0', transferable: '0' };
      assert.deepEqual([b.overall, b.transferable], [overall, transferable], `${sc.id} balance ${k}`);
    }
    for (const [tick, minted] of Object.entries(c.minted ?? {})) {
      assert.equal(kv.get(keys.token(tickKey(tick, sc.ledger))).minted, minted, `${sc.id} minted ${tick}`);
    }
    for (const [tick, count] of Object.entries(c.holders ?? {})) {
      assert.equal(kv.get(keys.holdersCount(tickKey(tick, sc.ledger))) ?? 0, count, `${sc.id} holders ${tick}`);
    }
    if (c.tokenCount !== undefined) assert.equal(kv.get(keys.tokens) ?? 0, c.tokenCount, `${sc.id} token count`);
    if (c.cursedTokenCount !== undefined) assert.equal(kv.get(keys.cursedTokens) ?? 0, c.cursedTokenCount, `${sc.id} cursed token count`);
    const ck = (tick) => CURSED + Buffer.from(tick.toLowerCase(), 'utf8').toString('hex');
    for (const [k, [overall, transferable]] of Object.entries(c.cursed?.balances ?? {})) {
      const [addr, tick] = k.split(':');
      const b = kv.get(keys.balance(addr, ck(tick))) ?? { overall: '0', transferable: '0' };
      assert.deepEqual([b.overall, b.transferable], [overall, transferable], `${sc.id} cursed balance ${k}`);
    }
    for (const [tick, minted] of Object.entries(c.cursed?.minted ?? {})) {
      assert.equal(kv.get(keys.token(ck(tick))).minted, minted, `${sc.id} cursed minted ${tick}`);
    }
    for (const [tick, count] of Object.entries(c.cursed?.holders ?? {})) {
      assert.equal(kv.get(keys.holdersCount(ck(tick))) ?? 0, count, `${sc.id} cursed holders ${tick}`);
    }
    if (c.cursedTokenCount) {
      assert.ok(!stateDump(kv).includes(CURSED), `${sc.id} live dump has no cursed keys`);
      assert.ok(stateDump(kv, { cursed: true }).includes(CURSED), `${sc.id} cursed dump`);
    }
    assert.ok(typeof stateDump(kv) === 'string');
  });
}
