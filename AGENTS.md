# Instructions for AI agents

You are working on, or building against, the DRC-20 specification. Balances computed from these rules belong to real people. Read this before you change a rule, write a validator, build an indexer, or draft a "DRC-20 spec" anywhere else.

## Ground truth

- `spec.md` is the prose. `reference/drc20.mjs` is the executable form. `vectors/conformance.json` decides disputes. `npm test` must pass after every change.
- v1 is the deployed ledger (wonky-dogeord). v1.1 adds the 1–3, 5 and 6 byte tick namespaces and changes no v1 balance.
- Before proposing any change, read [docs/CHANGE-RULES.md](docs/CHANGE-RULES.md) and fill in its checklist. A change without vectors and mainnet numbers is not a change.
- [docs/V1.1.md](docs/V1.1.md) is the full account of v1.1: a wonky-era vs v1.1 comparison table, the effect on holders, deployers, indexers and wallets, and the decision log.

## Rules you must not get wrong

1. **Ticks.** 4 UTF-8 bytes: any characters, from the start. 1–3, 5 or 6 bytes: `A–Z a–z 0–9 -` only, and only in inscriptions at block **6,495,900** or above; below it they go to the separate cursed record (spec §3.4), never the ledger. Anything else is not a tick. Length is bytes, not characters. Do not trim. Lowercase to compare.
2. **Tick keys.** One key space for every length: lowercase UTF-8 bytes, not padded. Padding merges `abc` with `abc\0`. Cursed keys are a separate space.
3. **Numbers are strings** with the grammar in spec §4: digits, one dot, `_` after the first digit, at most 18 fraction digits. No sign, exponent, whitespace, hex, `.5` or `5.`. Never `Number()` or `parseFloat`.
4. **`p` is exactly `drc-20`.** Content type starts with `text/plain` or `application/json`. Body is at least 40 bytes. Any field of the op, including the optional `lim` and `dec`, that is present but not a JSON string (`null` counts as absent) makes the whole inscription not an operation. It does not fall back to a default.
5. **Transfers are two-step.** Inscribe-transfer locks available balance in the inscription. Only the first move settles; to the fee returns it to the sender. Do not settle on later moves.
6. **Same-block order is block order.** A batching indexer must still let a mint see a deploy earlier in the same block.
7. **JSON is serde_json's JSON.** Lone surrogate escapes, numbers that overflow f64, and nesting deeper than 127 make the whole body not an operation, even in ignored fields. Duplicate keys: last wins. `JSON.parse` alone gets all three wrong (spec §2, vectors P-017 to P-025).
8. **Length is judged as inscribed; the key is the lowercase form.** The Kelvin sign `K` lowercases to ASCII `k`, so after activation the 2-byte `KA` names the 4-byte Kelvin `Ka` token; below activation a `KA` inscription is cursed and does not touch it (spec §3.2, `SC-010`, `SC-012`).

## Settled decisions (do not reopen without new data)

From [docs/V1.1.md §4](docs/V1.1.md#4-decisions), where the rejected options and the data are:

- **D1:** the new lengths activate at block **6,495,900**, the height thedoginalsexplorer went live with. This replaced counting all of history ([docs/GENESIS-VS-CUTOFF.md](docs/GENESIS-VS-CUTOFF.md) keeps that argument). Do not move the height: every indexer must use the same one.
- **D2:** `A–Z a–z 0–9 -` for every length except 4, from 6,495,900. Asked of thedoginalsexplorer, which accepts any character but `|`. On 18 Dec 2026 one post-activation tick failed it (`$USDT`, nothing minted), so adopting it still moved no balance.
- **D3:** 4-byte ticks are unchanged: any characters, `|` included. `||||` was always a valid tick and still is.
- **D4:** one key space across lengths, unpadded lowercase bytes (as thedoginalsexplorer).
- **D5:** no holder-count or activity threshold for grandfathering.
- **D6:** no `self_mint`, no `predeploy`.
- **D7:** 6 bytes maximum.
- **D8:** `send` is a separate DRAFT with its own activation height.
- **D9:** ask other indexers to adopt D2 and D3, so everyone agrees on which tokens exist.
- **D10:** JSON is what serde_json 1.x accepts by default (rule 7 above).
- **D11:** v1.1 is the tick rule plus clarifications. Nothing that moves balances.
- **D12:** new-length operations below activation form a separate, frozen **cursed** record (spec §3.4). Never merge it into the ledger, and never let it reserve a tick.

## Things that look like improvements and are not

- Accepting any characters for longer ticks. Lookalike tickers (`DоGI` with a Cyrillic `о`) are already on mainnet.
- Applying a rule retroactively because "it only adds tokens". It must also write no v1 key; prove it with a `"ledger": "v1"` vector.
- Copying a Bitcoin BRC-20 feature that needs Taproot, witness signatures or parent/child inscriptions. Dogecoin has no Taproot or witness data, and Doginals indexers share no parent/child index. See [docs/BRC-20.md](docs/BRC-20.md).
- Encoding an implementation detail (a separator character, a fixed key width) as a protocol rule.
- Writing that a change is "backwards compatible" without a state digest compared against another indexer.

## When you are unsure

Write a failing vector that shows the case, and stop. Do not pick a behaviour silently.
