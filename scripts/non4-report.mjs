// Squatting and lookalike report for DRC-20 tickers that are not 4 bytes.
// Reads a public indexer API (default: thedoginalsexplorer.com) and prints counts.
//
//   npm run report                      # summary
//   npm run report -- --deployers       # also look up who deployed each ASCII 5-6 byte ticker (510 requests)
//   DRC20_API=https://other.indexer npm run report
//
// Node 18+, no dependencies.

const API = process.env.DRC20_API ?? 'https://thedoginalsexplorer.com';
const ASCII = /^[A-Za-z0-9-]+$/;

async function getJson(url) {
  for (let k = 0; k < 3; k++) {
    try {
      const r = await fetch(url);
      if (r.ok) return await r.json();
    } catch {}
    await new Promise((r) => setTimeout(r, 500 * (k + 1)));
  }
  return null;
}

async function allNon4() {
  const out = [];
  for (let page = 1; ; page++) {
    const j = await getJson(`${API}/v1/drc20/tokens?bytes=non4&limit=500&page=${page}`);
    if (!j || !j.tokens.length) break;
    out.push(...j.tokens);
    if (out.length >= j.total) break;
  }
  return out;
}

function summary(label, s) {
  const c = (f) => s.filter(f).length;
  const pct = (n) => `${n} (${Math.round((100 * n) / (s.length || 1))}%)`;
  console.log(`\n${label}: ${s.length} tokens`);
  console.log(`  one holder or none            ${pct(c((t) => t.holders <= 1))}`);
  console.log(`  fully minted to one wallet    ${pct(c((t) => t.minted_percent >= 100 && t.holders <= 1))}`);
  console.log(`  still open to public mint     ${pct(c((t) => t.minted_percent < 100))}  (never minted: ${c((t) => t.minted === '0')})`);
  console.log(`  20+ holders                   ${c((t) => t.holders >= 20)}`);
}

const tokens = await allNon4();
if (!tokens.length) {
  console.error(`no data from ${API}`);
  process.exit(1);
}
console.log(`source: ${API}, ${new Date().toISOString().slice(0, 10)}, ${tokens.length} tokens that are not 4 bytes`);
const is = (bytes, ascii) => (t) => bytes.includes(t.bytes) && ASCII.test(t.tick) === ascii;
const ascii56 = tokens.filter(is([5, 6], true));
summary('5-6 bytes, A-Z a-z 0-9 - (valid under DRC-20 v1.1)', ascii56);
summary('1-3 bytes, A-Z a-z 0-9 - (valid under DRC-20 v1.1)', tokens.filter(is([1, 2, 3], true)));
console.log(`\nrefused by v1.1 (other characters): ${tokens.filter(is([5, 6], false)).length} of 5-6 bytes, ${tokens.filter(is([1, 2, 3], false)).length} of 1-3 bytes`);

console.log('\n5-6 byte ASCII tokens with 20+ holders:');
for (const t of ascii56.filter((t) => t.holders >= 20).sort((a, b) => b.holders - a.holders)) {
  console.log(`  ${t.tick.padEnd(7)} ${String(t.holders).padStart(5)} holders ${String(t.mints).padStart(7)} mints ${Math.round(t.minted_percent)}%`);
}

if (process.argv.includes('--deployers')) {
  const by = new Map();
  let i = 0;
  let found = 0;
  const worker = async () => {
    while (i < ascii56.length) {
      const t = ascii56[i++];
      const j = await getJson(`${API}/v1/drc20/token/${encodeURIComponent(t.tick)}`);
      const d = j?.deploy?.deployer;
      if (!d) continue;
      found++;
      if (!by.has(d)) by.set(d, []);
      by.get(d).push(t.tick);
    }
  };
  await Promise.all(Array.from({ length: 8 }, worker));
  const rows = [...by].sort((a, b) => b[1].length - a[1].length);
  console.log(`\ndeployers of 5-6 byte ASCII tokens: ${rows.length} wallets for ${found} tokens looked up`);
  for (const [d, ts] of rows.slice(0, 10)) console.log(`  ${d}  ${String(ts.length).padStart(3)}  ${ts.slice(0, 8).join(' ')}`);
}
