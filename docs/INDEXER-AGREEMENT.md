# Indexer agreement

DRC-20 is only as real as the agreement between the indexers that compute it. This page records where they disagree today, how to measure agreement with one hash, and how a rule change should be rolled out.

## 1. The implementations already disagree

Until December 2026 no DRC-20 indexer had published its rules, so wallets and indexers copied each other and drifted. The variants below were seen in indexer and wallet code that has no written spec. Each one gives a different balance for the same inscriptions.

| Rule | **This spec** (wonky-dogeord) | Variants seen elsewhere |
| --- | --- | --- |
| Tick length | v1: exactly 4 UTF-8 bytes. v1.1: also 1–3, 5, 6 bytes in `A–Z a–z 0–9 -` from 6,495,900 | "1 to 4 characters" (so `X` is a token); 1 to 4 bytes |
| `p` match | exactly `drc-20` | case-insensitive |
| Numbers | strings only; `bigdecimal` grammar, underscores ok, at most 18 fraction digits | digits and one dot only; or a float parser (`Number()`), which accepts `1e3` and `0x10` |
| Body floor, content type | 40 bytes; `text/plain` or `application/json` prefix | not checked |
| Inscribe-transfer | locks `amt` as transferable; later locks see only available | records a pending transfer without locking, so the same coins can be inscribed many times; or no transferable balance at all |
| Settlement | first move only: sender overall and transferable fall, receiver is the output that gets it, or the sender if it goes to fee | every move to a new owner; or every move settled to the first output |
| Amount scale | `10^dec` per token | every amount times `10^18` |
| `self_mint` | no | yes (copied from BRC-20) |

Only the first column describes the deployed ledger. A wallet whose deploy validator follows the others accepts deploys the ledger ignores, such as a one-letter tick or `"max":"1e3"`.

## 1b. thedoginalsexplorer

thedoginalsexplorer.com and doginals.store run their own indexer ([thedoginalsexplorer/indexers](https://github.com/thedoginalsexplorer/indexers)) and published its rules on 12 Dec 2026 ([SPEC.md](https://github.com/thedoginalsexplorer/drc-20/blob/main/SPEC.md)). That is the first third-party DRC-20 rule set in writing, and it makes a line-by-line comparison possible. Taken from that document, not from running its code:

| Rule | This spec (v1.1) | thedoginalsexplorer | Affects 4-byte balances |
| --- | --- | --- | --- |
| Tick length and characters | 4 bytes any; 1–3, 5, 6 bytes `A–Z a–z 0–9 -` | 1–6 bytes, any characters except `\|` | Yes: 4-byte ticks containing `\|` are tokens here, not there |
| Chained (multi-transaction) bodies | never an operation | an operation | Yes |
| Reveal lands in an output with no standard address | inscription counts; holder keyed by `hash160(script)` | inscription lost | Yes |
| Non-string `lim` or `dec` | not an operation | treated as absent (defaults) | Yes |
| First move of a transfer inscription to an output with no address (for example `OP_RETURN`) | settles to that output, keyed by `hash160(script)`, so the amount is burned | returns to the sender | Yes |
| Amount grammar | no whitespace, `_` separators allowed, trailing `.` refused | whitespace trimmed, no `_`, trailing `.` allowed | Yes |
| First move of a transfer inscription that cannot settle | nothing moves; the lock stays recorded and the amount stays transferable for good | lock dropped, amount freed | Rare |
| `p`, content type, 40-byte floor, offset-0 rule, `dec` ≤ 18, `max` ≤ 2⁶⁴−1, mint cut to fit, first valid deploy wins, case-insensitive ticks, length judged as inscribed, one key space, activation 6,495,900, first move settles, fee returns to sender | same | same | — |

**Checked against the original.** Every row in the first column that predates v1.1 was checked against wonky-dogeord's source at commit `206003f` on 18 Dec 2026, so on those rows this spec is the original ledger and thedoginalsexplorer's rules are a change from it:

- single-transaction bodies only: `drc20_updater.rs` `resolve_message` parses `Inscription::from_transactions(vec![tx])` and drops a partial body;
- outputs with no address: `script_key.rs` keys any non-address script by its script hash, for a new inscription and for a first move alike; only a sat that goes to the fee is redirected to the sender (`process_transfer`);
- non-string `lim` / `dec`: `deploy.rs` declares them `Option<String>`, so a number fails to deserialize and the inscription is not an operation (`null` is absent);
- numbers: `num.rs` refuses a leading or trailing `.`, `e`, `+` and `-`, then calls `bigdecimal` 0.4.5, which allows `_` after the first digit, does not count `_` as a fraction digit, and does not trim whitespace;
- a failed first move: `process_transfer` returns before removing the lock, and `context.rs` settles only a move out of the reveal's own output, so the lock never settles;
- 4-byte ticks are any 4 UTF-8 bytes, `|` included (`tick.rs`).

The v1.1 rows (the charset and the cursed record) are new rules, not the original; there the question is which rule is better, not which is faithful.

On ticks the two agree on every token whose tick is in the v1.1 charset. They disagree on 4-byte ticks with `|`, and on new-length ticks outside the charset deployed from 6,495,900: on 18 Dec 2026 that was one token, `$USDT`, with nothing minted. (The lookalike ticks found on mainnet, `DоGI`, `DOGе`, `DｏGI` and others, were all inscribed before the activation height, so both rule sets keep them out of the live ledger.) The other rows predate the tick change and are the ones to settle first, because they can move existing 4-byte balances. Nobody has yet counted how many operations hit them; a replay of both rule sets over the same blocks, compared by digest (§3), would.

## 2. What "agree" means

Two indexers **agree at height H** if, after applying block H, they hold the same:

- token terms and `minted` per tick,
- `{overall, transferable}` per `(address, tick)`,
- holder set per tick,
- live transfer inscriptions (`id → tick, amt, holder`).

Everything else (receipts, counters, rankings, prices) is a view.

## 3. Compare ledgers with one hash

Every change under the consensus key prefixes is folded into a chained digest:

```text
d' = sha256( d ‖ height_be4 ‖ for each changed key, sorted:
             len_be4 ‖ key ‖ 0|1 ‖ len_be4 ‖ value )
```

Blocks that change nothing leave `d` as is. The consensus prefixes for DRC-20 are `t|` (token), `b|` (balance), `h|` (holder), `tl|` (transferable) and `x|` (inscribe-transfer). `reference/drc20.mjs` uses the same key layout and exports `stateDump` (a canonical sorted dump) so that implementations in any language can compare against the same text before they implement the hash.

Proposal:

1. The reference indexer publishes `(height, digest)` every **10,000 blocks** from 4,609,720, in this repository (`checkpoints/mainnet.json`, not yet created: no indexer has published a full v1 replay yet).
2. Every indexer that serves DRC-20 exposes `GET /drc20/status` with `{ ledger, height, blockhash, digest, digest_v1 }`. `digest_v1` folds only 32-hex-digit (4-byte) tick keys, so v1 and v1.1 indexers can compare the tokens they share ([V1.1.md §5](V1.1.md#5-implementing-v11-in-an-indexer-checklist)).
3. Wallets and markets compare two sources and show a warning when the digests at a common height differ.

## 4. Rolling out a rule change

Any change to what counts as a valid operation, including `send`, follows this order.

1. **Spec.** A change lands here as a DRAFT with vectors that fail on the old reference and pass on the new.
2. **Reference implementation.** `reference/` passes. At least one production indexer implements it behind an activation height.
3. **Dry run.** Every participating indexer runs the new rules on mainnet history from the activation height *as if active* and publishes the digest. They must match.
4. **Announce** at least **30 days** before the activation height, to every indexer and wallet team, publicly.
5. **Activate.** Before the height nothing changes. After it, upgraded indexers report the new ledger id.
6. **Observe.** Digest mismatches after activation are a stop-the-world event: fix or roll back the *indexer*, never the chain.

A change that makes old indexers **ignore** (a new op) is much safer than one that makes them **misread** (an old op with new meaning). Design for ignore.

One exception to the activation height: a **namespace-disjoint** change (operations every v1 indexer refuses, written to keys v1 never writes) may apply to all history. v1.1 ticks were proposed that way, then activated at block 6,495,900 to match thedoginalsexplorer, with earlier operations kept as a cursed record. The three proofs are in [CHANGE-RULES.md §2](CHANGE-RULES.md#2-the-three-kinds-of-change).
