# For Danny and thedoginalsexplorer

Hi Danny. Thanks for publishing your rules and setting the activation height. Here's where we stand after it, in plain words, then a section for your agent.

## The short version

1. **We follow your activation height: 6,495,900.** 1–3, 5 and 6 byte tickers count from that block, 4-byte tickers from the start. We argued for counting all of history ([GENESIS-VS-CUTOFF.md](GENESIS-VS-CUTOFF.md) keeps that argument on record), but one ledger matters more than which start we picked.
2. **We follow your one key space across lengths.** Ticks key by their lowercase form, so after activation the 4-byte Kelvin `Ka` and the 2-byte `KA` are one token, the 4-byte one. Validity is judged by the length as inscribed, as your spec says.
3. **One thing we'd still ask, and it's urgent:** for tickers that are **not 4 bytes**, allow only `A–Z a–z 0–9 -`, **effective from 6,495,900**. Otherwise someone can deploy `DОGI` with a Cyrillic `О` (5 bytes) and it looks exactly like `DOGI` on your market. So far every ticker deployed since activation (`KABOSU`, `CHEEMS`, `BILLY`) is plain ASCII, so adopting it now changes nobody's balance. After the first lookalike, it would. BRC-20 uses the same charset for its 6-byte tickers.
4. **And one smaller one:** keep 4-byte tickers that contain `|`. Your post says 4-byte DRC-20 is "completely unchanged", but dropping them removes existing tokens. `|` is your storage separator, so escaping it (or keying on hex) fixes it without a protocol change.
5. **Something we added that you may like: cursed tokens.** Everything inscribed at the new lengths before 6,495,900 (PUPPY's 1,323 holders and the rest) is kept in a separate, frozen **cursed** record, like Ordinals' cursed inscriptions on Bitcoin. Cursed tokens are never part of the live ledger and reserve no ticker, so they don't conflict with your activation. They let explorers show history as history, clearly labelled. Showing them is optional for you; computing them is deterministic if you do.

With 3 and 4, our two indexers agree on every token.

## For your agent

Point it at this repository and tell it to start with [AGENTS.md](../AGENTS.md).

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
   Live keys are the lowercase UTF-8 bytes (your canonical tick already groups them the same way). Cursed keys are a separate table keyed the same way. The two never meet.
2. **`|` at 4 bytes:** escape it in the storage key, or key on hex of the lowercased bytes, rather than refusing the tick.
3. **Cursed record (optional):** apply the normal DRC-20 rules to new-length operations below 6,495,900 into their own tables. Freeze it at activation: a cursed transfer inscription moved at or after 6,495,900 settles nothing. Vector `SC-012`.
4. **JSON edge cases:** serde_json with default settings already matches. Otherwise see spec §2 item 4 (vectors `P-017` to `P-025`).
5. **Tests:** `npm test` runs `vectors/conformance.json`. `SC-008` to `SC-012` cover tickers, activation, the Kelvin key and the cursed record.
6. **Before any further rule change:** [CHANGE-RULES.md](CHANGE-RULES.md) is the checklist we hold ourselves to as well.

## The other differences (smaller, but they touch 4-byte balances)

These were listed before the activation and still stand: number grammar, chained transfer bodies, non-string `lim` and `dec`, outputs with no address. They are in [INDEXER-AGREEMENT.md §1b](INDEXER-AGREEMENT.md#1b-thedoginalsexplorer). The quickest way to settle them is to replay both rule sets and compare per-token state.
