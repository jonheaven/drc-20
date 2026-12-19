# Aligning with thedoginalsexplorer

thedoginalsexplorer.com and doginals.store published their indexer's rules at [thedoginalsexplorer/drc-20](https://github.com/thedoginalsexplorer/drc-20) and set the activation height for the new tick lengths. This page says where this specification follows them, what it still asks of them, and how to implement the asks. The full rule-by-rule table is [INDEXER-AGREEMENT.md §1b](INDEXER-AGREEMENT.md#1b-thedoginalsexplorer).

## The short version

1. **Activation height 6,495,900: followed.** 1–3, 5 and 6 byte tickers count from that block, 4-byte tickers from the start. This repository first argued for counting all of history ([GENESIS-VS-CUTOFF.md](GENESIS-VS-CUTOFF.md) keeps the argument on record), but one ledger matters more than which start was picked.
2. **One key space across lengths: followed.** Ticks key by their lowercase form, so after activation the 4-byte Kelvin `Ka` and the 2-byte `KA` are one token, the 4-byte one. Validity is judged by the length as inscribed, as in their spec.
3. **Ask: a charset for the new lengths.** For tickers that are **not 4 bytes**, allow only `A–Z a–z 0–9 -`, **effective from 6,495,900**. Otherwise `DОGI` with a Cyrillic `О` (5 bytes) can be deployed and looks exactly like `DOGI` on a market. BRC-20 uses the same charset for its 6-byte tickers. On 18 Dec 2026, 39 of the 40 new-length tokens passed it; the exception, `$USDT` (block 6,500,285), had nothing minted, so adopting the charset then moved no balance.
4. **Ask: keep 4-byte tickers that contain `|`.** 4-byte DRC-20 is meant to be unchanged, but refusing `|` removes tokens that were valid from the start. `|` is a storage separator in their indexer, so escaping it (or keying on hex) fixes it without a protocol change.
5. **Offered: cursed tokens.** Everything inscribed at the new lengths before 6,495,900 (PUPPY's 1,323 holders and the rest) can be kept in a separate, frozen **cursed** record, like Ordinals' cursed inscriptions on Bitcoin. Cursed tokens are never part of the live ledger and reserve no ticker, so they do not conflict with the activation. They let explorers show history as history, clearly labelled. Optional; deterministic for anyone who computes it.

With 3 and 4, the two rule sets agree on every tick.

## For implementers

Start with [AGENTS.md](../AGENTS.md).

1. **Tick validity:** `spec.md` §3, `tickError` in `reference/drc20.mjs`. In Rust terms:
   ```rust
   const ACTIVATION: u64 = 6_495_900;
   enum Tick { Live, Cursed, Invalid }
   fn tick_class(tick: &str, height: u64) -> Tick {
       let n = tick.len(); // UTF-8 bytes as inscribed, no trimming, never the length of the lowercase form
       if n == 4 { return Tick::Live; }
       if !(1..=6).contains(&n) { return Tick::Invalid; }
       if height < ACTIVATION { return Tick::Cursed; } // separate frozen record, any characters
       if tick.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-') { Tick::Live } else { Tick::Invalid }
   }
   ```
   Live keys are the lowercase UTF-8 bytes (thedoginalsexplorer's canonical tick already groups them the same way). Cursed keys are a separate table keyed the same way. The two never meet.
2. **`|` at 4 bytes:** escape it in the storage key, or key on hex of the lowercased bytes, rather than refusing the tick.
3. **Cursed record (optional):** apply the normal DRC-20 rules to new-length operations below 6,495,900 into their own tables. Freeze it at activation: a cursed transfer inscription moved at or after 6,495,900 settles nothing. Vector `SC-012`.
4. **JSON edge cases:** serde_json with default settings already matches. Otherwise see spec §2 item 4 (vectors `P-017` to `P-025`).
5. **Tests:** `npm test` runs `vectors/conformance.json`. `SC-008` to `SC-012` cover tickers, activation, the Kelvin key and the cursed record.
6. **Before any further rule change:** [CHANGE-RULES.md](CHANGE-RULES.md) is the checklist this repository holds itself to as well.

## The other differences (smaller, but they touch 4-byte balances)

These predate the activation and still stand: number grammar, chained bodies, non-string `lim` and `dec`, and outputs with no address (for a new inscription and for the first move of a transfer inscription). They are in [INDEXER-AGREEMENT.md §1b](INDEXER-AGREEMENT.md#1b-thedoginalsexplorer). The quickest way to settle them is to replay both rule sets and compare per-token state.
