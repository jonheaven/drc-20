# DRC-20 v1 — specification

**Status:** Draft 0.1. Describes the ledger that already exists on Dogecoin mainnet, written down for the first time.
**Marker:** `"p": "drc-20"` · **Carrier:** Doginals inscriptions · **First deploy:** block 4,609,720
**Normative words:** MUST, MUST NOT, SHOULD, MAY as in RFC 2119.

DRC-20 was never specified. It was a port of Domo's BRC-20 experiment ([§12](#12-sources)) that wallets and indexers implemented from each other, and the implementations drifted ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md#1-the-implementations-already-disagree)). This document fixes **one** behaviour: the rules of **wonky-dogeord**, the indexer whose balances the early ecosystem was minted and traded against. They are written here in prose and checked by `vectors/conformance.json` and `reference/drc20.mjs`.

If this document and wonky-dogeord disagree, that is a bug in this document. File an issue with a transaction.

Nothing here changes any balance. Proposals that would change behaviour live in [docs/SST.md](docs/SST.md) and are marked DRAFT.

---

## 1. Model

DRC-20 is an off-chain ledger computed from inscriptions. The chain does not enforce it; an indexer does. There are three operations.

| Op | What it does |
| --- | --- |
| `deploy` | Creates a token (first deploy of a tick wins). |
| `mint` | Credits the inscription's holder with up to `lim` of the token. |
| `transfer` | A **two-step** move: *inscribe-transfer* locks part of the holder's balance in the inscription; the inscription's **first move** hands that amount to whoever receives it. |

Every address has, per token, an **overall** balance and a **transferable** balance (the part locked in live transfer inscriptions). **Available** = overall − transferable. Only available balance can be locked or (in the draft extension) sent.

## 2. Recognising an operation

An inscription is a DRC-20 operation if and only if all of these hold.

1. **Envelope.** It is a *complete single-transaction* Doginals envelope in the `scriptSig` of **input 0** of its reveal transaction: `"ord" <npieces> <content-type> (<countdown> <chunk>)* [<tag> <value>]*`, parsed byte for byte as wonky-dogeord's parser does, including its `PUSHDATA2/4` length quirk. Multi-transaction (chained) bodies are never DRC-20 operations. Reference: dogex `src/indexer/updater/wonky_inscription.rs`.
2. **Content type** starts with `text/plain` or `application/json` (case-sensitive prefix match; `TEXT/PLAIN` does not count).
3. **Body** is valid UTF-8 and **at least 40 bytes** long. The floor is a wonky accident that became a rule; shorter bodies are not operations even if they are valid JSON.
4. **JSON** parses, is an object, and `"p"` is exactly the string `"drc-20"` (case-sensitive).
5. **`"op"`** is `deploy`, `mint` or `transfer`, and every field of that op is a JSON **string** (a number is not accepted). Unknown fields are ignored. A leading byte-order mark is not whitespace and makes the body invalid; ordinary leading whitespace is fine.
6. **It lands in an output of its own reveal.** An inscription whose sat goes to the fee does nothing as a new inscription (a *transfer* inscription that goes to the fee later is a different case, [§7](#7-transfer-inscription-lifecycle)).
7. **Offset 0.** A new inscription is created only if no earlier inscription already sits at offset 0 of input 0.

The holder of a new inscription is the address of the output that receives it. Balances are keyed by that output's script: the address for P2PKH and P2SH, otherwise hex `hash160(script)`.

## 3. Ticks

A tick is **exactly 4 bytes of UTF-8** (not 4 characters: `ébc` is a valid tick, `dog` and `doggo` are not). Ticks compare lowercased; the ledger key is the lowercased bytes zero-padded to 16 bytes, hex. The first valid `deploy` of a tick is the only one: `DOGI`, `dogi` and `DoGi` are one token.

> The 4-byte rule is stricter than almost every description of DRC-20 in the wild (many say "1–4 characters"). Old vectors, wallets and indexers that accept shorter ticks do not match the deployed ledger. See [docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md).

## 4. Numbers

Every amount and every numeric parameter is a string with this grammar, taken from `bigdecimal` 0.4 as wonky-dogeord calls it.

- Digits, at most one `.`, and `_` separators allowed anywhere **after the first digit** (`1_0` is 10, `1._5` is 1.5, `1.__` is 1).
- No sign, no exponent, no whitespace, no hex, no leading `.` (`.5`), no trailing `.` (`5.`).
- At most **18** digits after the dot (the count excludes `_`).
- A value that does not fit `u128` after scaling is treated as larger than any limit or supply.

Amounts are stored as integers scaled by `10^dec` for the token. An amount is **valid for a token** only if it has no more fractional digits than the token's `dec`.

## 5. Operations

### 5.1 deploy

```json
{ "p": "drc-20", "op": "deploy", "tick": "dogi", "max": "21000000", "lim": "1000", "dec": "8" }
```

`lim` and `dec` are optional strings. Checks run in this order and the first failure refuses the deploy:

1. `tick` is exactly 4 bytes (`InvalidTickLen`).
2. The tick is not deployed (`DuplicateTick`).
3. `dec` (default `"18"`) parses (`InvalidNum`), is an integer (`InvalidInteger`), is ≤ 255 (`Overflow`) and is ≤ 18 (`DecimalsTooLarge`).
4. `max` parses (`InvalidNum`), is > 0 and ≤ 2⁶⁴−1 **before scaling** (`InvalidSupply`).
5. `lim` (default `max`) parses, is > 0 and ≤ 2⁶⁴−1 before scaling (`MintLimitOutOfRange`).
6. `max` and `lim` scale to integers at `dec` (`InvalidInteger`).

The deployer is the holder of the deploy inscription. It has no later privileges.

### 5.2 mint

```json
{ "p": "drc-20", "op": "mint", "tick": "dogi", "amt": "1000" }
```

In order: tick is 4 bytes; token exists (`TickNotFound`); `amt` valid for the token (`InvalidNum`, `AmountOverflow`); `amt` > 0 (`InvalidZeroAmount`); `amt` ≤ `lim` (`AmountExceedLimit`); `minted` < `max` (`TickMinted`). If `minted + amt` exceeds `max` the mint is **cut** to `max − minted` and succeeds. The holder of the mint inscription is credited to its **overall** balance. Moving a mint inscription later changes nothing.

### 5.3 transfer (inscribe-transfer)

```json
{ "p": "drc-20", "op": "transfer", "tick": "dogi", "amt": "500" }
```

In order: tick is 4 bytes; token exists; `amt` valid for the token; 0 < `amt` ≤ `max` (`AmountOverflow`); the holder's **available** balance ≥ `amt` (`InsufficientBalance`). On success the holder's **transferable** balance rises by `amt` and the inscription becomes a **live transfer inscription**. The holder's overall balance does not change yet.

Note what is *not* checked: who paid for the inscription, and whether the holder agreed. See [§9](#9-known-properties-and-sharp-edges).

## 6. Same-block order

Operations apply in the order the block lists its transactions. A mint that follows a deploy in the same block sees it; an inscribe-transfer sees mints earlier in the block. (An indexer that batches blocks must still let a later operation see an earlier one; the old dogex lane did not and lost every mint that followed a deploy inside one batch.)

## 7. Transfer inscription lifecycle

Only the **first move** of a live transfer inscription counts. When the UTXO holding it is spent:

- If its sat lands in an output of the spending transaction, the **receiver** is that output's address. If it goes to the fee, the receiver is the **sender** (the old holder).
- The sender's **overall** and **transferable** both fall by `amt`; the receiver's **overall** rises by `amt`.
- If that leaves the sender at zero overall and the receiver is someone else, the sender stops counting as a holder.
- The inscription is dead afterwards. A second move does nothing.

Sending a transfer inscription to yourself therefore **unlocks** it: overall is unchanged and transferable returns to what it was.

If the first move cannot settle (the sender no longer has the locked amount, which cannot happen if the rules above hold), the receipt records the error and the inscription stays live.

## 8. State and receipts

An indexer keeps: a record per token (terms, `minted`), a balance per `(address, tick)` as `{ overall, transferable }`, a set of holders per tick, a record per live transfer inscription, and one **receipt** per operation: `{ op, tick, height, txid, from?, to?, amount?, ok, err? }`.

Error names above are the wonky-dogeord names and are part of the conformance surface (an API that reports `err` SHOULD use them).

For comparing two indexers, the consensus keys are the token terms, the balances, the holder sets and the live transfer inscriptions. Receipts and counters are views. See the digest in [docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md#3-compare-ledgers-with-one-hash).

## 9. Known properties and sharp edges

These are not bugs in the spec. They are what the deployed ledger does, and wallets must handle them.

1. **Anyone can lock your balance.** Inscribe-transfer locks the balance of the *holder* of the inscription, and the inscriber chooses the holder. Mallory can inscribe a transfer for all of your balance and send it to you. You still own the tokens, but you have no available balance until you send that inscription somewhere (to yourself is enough). Vector `SC-003`. This is the problem [docs/SST.md](docs/SST.md) addresses.
2. **Two transactions to send** (three on Dogecoin: commit, reveal, send), with an available-versus-transferable balance users do not understand.
3. **Stray transfer inscriptions** sit in wallets as UTXOs, hold balance hostage, and look like ordinary Doginals.
4. **Inscription services** that inscribe to themselves first and forward to you create a transfer that is funded from the *service's* balance, not yours.
5. **Lock-then-sell atomicity is a feature.** A live transfer inscription is a UTXO that carries a balance, so a marketplace can sell it with a partial-signature PSBT and settle DOGE for tokens atomically. Any change to transfers must keep this working ([docs/SST.md §8](docs/SST.md#8-what-must-not-break)).

## 10. Differences from BRC-20

Same JSON, same three ops, same available/transferable model. Not the same ledger rules in every detail: Bitcoin-side rules (cursed and jubilee inscriptions, 5-byte self-mint tickers, `OP_RETURN` burns, programmable-module hooks) do not exist on Dogecoin. See [docs/BRC-20.md](docs/BRC-20.md).

## 11. Conformance

An indexer is DRC-20 v1 conformant when `vectors/conformance.json` passes (`npm test` runs the reference against it) and, on mainnet, when its state digest equals the published digest at the published heights ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md)).

## 12. Sources

- Domo, *brc-20 experiment* (the original whitepaper): <https://domo-2.gitbook.io/brc-20-experiment>
- Layer1 Foundation, BRC-20 documentation: <https://layer1.gitbook.io/layer1-foundation/protocols/brc-20/documentation>
- wonky-dogeord, `src/drc20/*` and `src/index/updater/drc20_updater.rs` (CC0-1.0): <https://github.com/tylordius/wonky-dogeord>
- dogex `src/indexer/updater/drc20_v1.rs`, `wonky_inscription.rs`, `docs/LANES.md` (Rust port of the above, with tests)
