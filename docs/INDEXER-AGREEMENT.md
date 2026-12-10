# Indexer agreement

DRC-20 is only as real as the agreement between the indexers that compute it. This page records where they disagree today, how to measure agreement with one hash, and how a rule change should be rolled out.

## 1. The implementations already disagree

Taken from code in this stack on 10 Dec 2026, not from third-party indexers (their rules are not published, which is the point of this repository).

| Rule | **This spec** (wonky-dogeord, dogex `drc20_v1.rs`) | dogex tip path `updater/drc20.rs` (kabosu model, off at tip) | the stack's earlier protocol-doc vectors and the `wow` validator |
| --- | --- | --- | --- |
| Tick length | exactly 4 UTF-8 bytes | 1 to 4 bytes | 1 to 4 characters (`DC-003` calls `X` valid) |
| `p` match | exactly `drc-20` | case-insensitive | not specified |
| Numbers | strings only; `bigdecimal` grammar, underscores ok, at most 18 fraction digits | strings only; digits and one dot | `Number()`: accepts `1e3`, `0x10` |
| Default `dec` | 18 | 18 | not specified |
| Body floor, content type | 40 bytes; `text/plain` or `application/json` prefix | none checked there | none checked |
| Inscribe-transfer | locks `amt` as transferable; later locks see only available | records a pending transfer, **does not lock**; any number can be inscribed for the same coins | not specified |
| Settlement | first move only: sender overall and transferable fall, receiver is the output that gets it, or the sender if it goes to fee | on any move to a new owner: debit inscriber, credit new owner | not specified |
| `self_mint` | no | yes | no |

The superseded dogex archive lane differed again (case-insensitive `p`, 1 to 4 byte ticks, every amount times 10^18, no transferable balance, every move settled to the first output). `docs/LANES.md` in dogex has that table.

The same balance can therefore differ by indexer, and the wallet's own validator (`wow` `validateDRC20Deploy`: 1 to 4 alphanumerics, `isNaN(Number(max))`) accepts deploys the ledger ignores, such as a one-letter tick or `"max":"1e3"`.

Only the first column describes the deployed ledger. Anything that follows the others, for display or API, is wrong in the cases above.

The wallet's data path adds a second layer. `wow` reads DRC-20 balances from MyDoge first (MyDoge stopped supporting Doginals in September 2026 according to the wallet's own comment), then fills tickers it missed from Spooky and Open Doginals, and never compares them. Inscriptions come from MyDoge, thedoginalsexplorer, Doggy Market, InuBits, Spooky and Open Doginals. dogex's own DRC-20 archive lane (this spec's reference, from block 4,609,720) has not finished indexing.

## 2. What "agree" means

Two indexers **agree at height H** if, after applying block H, they hold the same:

- token terms and `minted` per tick,
- `{overall, transferable}` per `(address, tick)`,
- holder set per tick,
- live transfer inscriptions (`id → tick, amt, holder`).

Everything else (receipts, counters, rankings, prices) is a view.

## 3. Compare ledgers with one hash

dogex's side-lane engine already folds every change under the consensus key prefixes into a chained digest:

```text
d' = sha256( d ‖ height_be4 ‖ for each changed key, sorted:
             len_be4 ‖ key ‖ 0|1 ‖ len_be4 ‖ value )
```

Blocks that change nothing leave `d` as is. The consensus prefixes for DRC-20 are `t|` (token), `b|` (balance), `h|` (holder), `tl|` (transferable) and `x|` (inscribe-transfer). `reference/drc20.mjs` uses the same key layout and exports `stateDump` (a canonical sorted dump) so that implementations in any language can compare against the same text before they implement the hash.

Proposal:

1. The reference indexer publishes `(height, digest)` every **10,000 blocks** from 4,609,720, in this repository (`checkpoints/mainnet.json`, not yet created because dogex's lane has not finished).
2. Every indexer that serves DRC-20 exposes `GET /drc20/status` with `{ ledger, height, digest }`.
3. Wallets and markets compare two sources and show a warning when the digests at a common height differ.

## 4. Rolling out a rule change

Any change to what counts as a valid operation, including `send`, follows this order.

1. **Spec.** A change lands here as a DRAFT with vectors that fail on the old reference and pass on the new.
2. **Reference implementation.** `reference/` passes. dogex implements it behind an activation height.
3. **Dry run.** Every participating indexer runs the new rules on mainnet history from the activation height *as if active* and publishes the digest. They must match.
4. **Announce** at least **30 days** before the activation height, to every indexer and wallet team, publicly.
5. **Activate.** Before the height nothing changes. After it, upgraded indexers report the new ledger id.
6. **Observe.** Digest mismatches after activation are a stop-the-world event: fix or roll back the *indexer*, never the chain.

A change that makes old indexers **ignore** (a new op) is much safer than one that makes them **misread** (an old op with new meaning). Design for ignore.

## 5. Where this stack stands

| Piece | State |
| --- | --- |
| dogex `drc20-archive` lane | Implements this spec's v1 rules with tests and a digest. Not finished indexing from 4,609,720. |
| dogex old archive ledger | Superseded; still served at `/api/doginals/drc20/*`. Different rules (table above). |
| `wow` wallet | Reads balances from third parties. Two-step send. Validator is looser than the ledger. |
| `doginals.lol` | Two-step send modal. |
| `command.dog` | `/v1/drc20/*` builds `OP_RETURN` messages for the Universal DRC-20 encoding, which is a different ledger. |
| The stack's earlier protocol docs | Call classic DRC-20 deprecated and say there is "no clean fix" for the two-step. [docs/SST.md](SST.md) argues that is no longer true. Not edited by this repository. |
