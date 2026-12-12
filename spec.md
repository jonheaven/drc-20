# DRC-20 v1.1 — specification

**Status:** Draft 0.2. v1 is the ledger that already exists on Dogecoin mainnet, written down for the first time. v1.1 adds the 1–3, 5 and 6 byte tick namespaces ([§3](#3-ticks)) and changes no v1 balance.
**Marker:** `"p": "drc-20"` · **Carrier:** Doginals inscriptions · **First deploy:** block 4,609,720
**Normative words:** MUST, MUST NOT, SHOULD, MAY as in RFC 2119.

DRC-20 was never specified. It was a port of Domo's BRC-20 experiment ([§12](#12-sources)) that wallets and indexers implemented from each other, and the implementations drifted ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md#1-the-implementations-already-disagree)). This document fixes **one** behaviour: the rules of **wonky-dogeord**, the indexer whose balances the early ecosystem was minted and traded against. They are written here in prose and checked by `vectors/conformance.json` and `reference/drc20.mjs`.

If this document and wonky-dogeord disagree, that is a bug in this document. File an issue with a transaction.

v1.1 changes no v1 balance: it only recognises ticks that every v1 indexer ignores ([§3.3](#33-why-v11-is-safe-to-apply-to-all-history)). Proposals that would change behaviour live in [docs/SST.md](docs/SST.md) and are marked DRAFT. Every change to this document must clear [docs/CHANGE-RULES.md](docs/CHANGE-RULES.md).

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
4. **JSON** parses as one value, is an object, and `"p"` is exactly the string `"drc-20"` (case-sensitive). JSON means what serde_json 1.x accepts with default settings, because that is what wonky-dogeord and the Rust indexers run. Where a general JSON parser is more lenient, the body is **not an operation** if, anywhere in it, including fields DRC-20 ignores:
   - a string or key contains a lone surrogate escape (`"\ud800"`; a pair such as `"\ud83d\udc15"` is fine);
   - a number rounds to infinity as an IEEE-754 double (`1e400`, a 400-digit integer);
   - arrays and objects nest more than **127** deep, counting the outer object.

   A duplicated key keeps its **last** value, `"p"` included. Vectors `P-017` to `P-025`. An indexer written in a language whose parser differs (JavaScript's `JSON.parse` accepts all three) must add these checks, or two indexers will disagree about the same inscription.
5. **`"op"`** is `deploy`, `mint` or `transfer`, and every field of that op is a JSON **string** (a number is not accepted). Unknown fields are ignored. A leading byte-order mark is not whitespace and makes the body invalid; ordinary leading whitespace is fine.
6. **It lands in an output of its own reveal.** An inscription whose sat goes to the fee does nothing as a new inscription (a *transfer* inscription that goes to the fee later is a different case, [§7](#7-transfer-inscription-lifecycle)).
7. **Offset 0.** A new inscription is created only if no earlier inscription already sits at offset 0 of input 0.

The holder of a new inscription is the address of the output that receives it. Balances are keyed by that output's script: the address for P2PKH and P2SH, otherwise hex `hash160(script)`.

## 3. Ticks

Length is counted in **UTF-8 bytes** of the `tick` string exactly as inscribed, with no trimming or normalisation.

| Tick length | Characters allowed | Since | Ledger key |
| --- | --- | --- | --- |
| **4 bytes** | any UTF-8 (`ébc`, `DOG\|`, `ðOG` and an emoji all count) | v1 | lowercased bytes, zero-padded to 16 bytes, hex (32 hex digits) |
| **1–3, 5 or 6 bytes** | `A–Z`, `a–z`, `0–9` and `-` only | v1.1 | lowercased bytes, hex, **not** padded (2–12 hex digits) |
| 0 or 7+ bytes | not a tick | — | — |

Ticks compare lowercased. The first valid `deploy` of a tick is the only one: `DOGI`, `dogi` and `DoGi` are one token, and so are `PUPPY` and `puppy`. A refused deploy reserves nothing.

A tick of a v1.1 length with any other character is refused with `InvalidTickChar`. A tick of length 0 or more than 6 bytes, and under the v1 ledger any tick that is not 4 bytes, is refused with `InvalidTickLen`.

### 3.1 Why the v1.1 charset

In v1 the length rule was also an anti-spoofing rule. `DOGI` uses all four bytes, so any lookalike (`DоGI` with a Cyrillic `о`, `DOGI` plus a zero-width space, a fullwidth `ｏ`) is 5 or 6 bytes long and was never a token. Accepting any bytes at 5 and 6 would undo that for every 4-letter ticker. Mainnet already holds such deploys: among the 100 most-held ticks of each length on thedoginalsexplorer.com (12 Dec 2026), more than half use characters outside `A–Z a–z 0–9 -`, including `DоGI`, `DοGI`, `DOGе`, `PEPе`, `ELоN`, `DｏGI`, `DJT` with a zero-width space after the `D`, and `BTC` followed by a braille blank. The charset is BRC-20's 6-byte charset ([docs/BRC-20.md](docs/BRC-20.md#4-tick-namespaces)). Vectors `SC-008` to `SC-011`.

### 3.2 Why the keys are not padded

Padding `abc` to 16 bytes gives the same key as the valid 4-byte tick `abc\u0000` (NUL is one UTF-8 byte and legal in JSON). Unpadded keys for the new lengths cannot collide with 32-digit v1 keys. Vector `SC-010`.

The rule behind it: **a 4-byte tick and a tick of any other length are never the same token**, even when they lowercase to the same letters. The one character that makes this matter is the Kelvin sign `K` (U+212A, 3 bytes), which lowercases to ASCII `k`: the 4-byte tick `Ka` folds to `ka`, which is also a valid 2-byte tick. Any key scheme an indexer uses (canonical strings, hex, a separate table) must keep the two apart. Otherwise whichever was deployed first would erase the other, and a v1 token could disappear.

### 3.3 Why v1.1 is safe to apply to all history

v1.1 is applied from the first inscription, with no activation height. That is allowed only because it is **namespace-disjoint** ([docs/CHANGE-RULES.md](docs/CHANGE-RULES.md#2-the-three-kinds-of-change)):

- every v1 indexer refuses every v1.1 tick, so no v1 operation changes meaning (`SC-011`);
- v1.1 writes no key that v1 writes, so every 4-byte token, balance, holder and live transfer inscription is identical under both;
- a v1.1 ledger digest restricted to 32-digit tick keys equals the v1 digest.

Deploys at the new lengths were inscribed in public, on the same first-come rules as every 4-byte tick. Counting them rewards the people who inscribed them and takes nothing from anyone who held a v1 token. A cutoff block, an activity threshold and other alternatives were considered and rejected ([docs/GENESIS-VS-CUTOFF.md](docs/GENESIS-VS-CUTOFF.md)). The comparison with the wonky era, the effects on each participant and the decision log are in [docs/V1.1.md](docs/V1.1.md).

> Many descriptions of DRC-20 in the wild say "1–4 characters". They never matched the deployed ledger, and they do not match v1.1 either: `ébc` (4 bytes) is a token, `DÖG` (4 bytes) is a token, `DÖ` (3 bytes, not ASCII) is not. See [docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md).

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

1. `tick` is valid ([§3](#3-ticks): `InvalidTickLen`, `InvalidTickChar`).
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

In order: tick is valid (§3); token exists (`TickNotFound`); `amt` valid for the token (`InvalidNum`, `AmountOverflow`); `amt` > 0 (`InvalidZeroAmount`); `amt` ≤ `lim` (`AmountExceedLimit`); `minted` < `max` (`TickMinted`). If `minted + amt` exceeds `max` the mint is **cut** to `max − minted` and succeeds. The holder of the mint inscription is credited to its **overall** balance. Moving a mint inscription later changes nothing.

### 5.3 transfer (inscribe-transfer)

```json
{ "p": "drc-20", "op": "transfer", "tick": "dogi", "amt": "500" }
```

In order: tick is valid (§3); token exists; `amt` valid for the token; 0 < `amt` ≤ `max` (`AmountOverflow`); the holder's **available** balance ≥ `amt` (`InsufficientBalance`). On success the holder's **transferable** balance rises by `amt` and the inscription becomes a **live transfer inscription**. The holder's overall balance does not change yet.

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
6. **Parser differences are balance differences.** An inscription that one indexer reads as a mint and another ignores is a token that exists on one market and not the other. The JSON rules in [§2](#2-recognising-an-operation) item 4 and the vectors exist so that this cannot happen between conformant indexers.
7. **The reveal envelope is not signed.** Inscription data sits in the scriptSig, outside what the ECDSA signature covers, unless the lock commits to it ([docs/BRC-20.md §3](docs/BRC-20.md#3-what-the-chain-changes)). A relayer who sees an unbound deploy or mint in the mempool can rewrite its tick or amount and rebroadcast. Wallets MUST use a committed lock for new operations, deploys especially: a lock script that commits to the inscription data (for example by checking its hash), so that changing the data invalidates the spend.
8. **Lookalikes across lengths.** A 4-byte tick can look like or fold to a shorter ASCII tick: `DОG` with a Cyrillic `О`, `DOG ` with a space, and `Ka` with the Kelvin sign, which lowercases to the same letters as the 2-byte `ka`. They are separate tokens by [§3.2](#32-why-the-keys-are-not-padded) (vector `SC-010`), and wallets mark them ([docs/WALLETS.md §5b](docs/WALLETS.md#5b-show-lookalike-ticks-as-lookalikes)).

## 10. Differences from BRC-20

Same JSON, same three ops, same available/transferable model. Not the same ledger rules in every detail: Bitcoin-side rules (cursed and jubilee inscriptions, 5-byte self-mint, 6-byte pre-deploy, `OP_RETURN` burns, programmable-module hooks) do not exist on Dogecoin. DRC-20 v1.1 shares BRC-20's 6-byte charset but applies it to 1–3 and 5 byte ticks too, from genesis. See [docs/BRC-20.md](docs/BRC-20.md).

## 11. Conformance

An indexer is DRC-20 v1.1 conformant when `vectors/conformance.json` passes (`npm test` runs the reference against it) and, on mainnet, when its state digest equals the published digest at the published heights ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md)).

## 12. Sources

- Domo, *brc-20 experiment* (the original whitepaper): <https://domo-2.gitbook.io/brc-20-experiment>
- Layer1 Foundation, BRC-20 documentation: <https://layer1.gitbook.io/layer1-foundation/protocols/brc-20/documentation>
- wonky-dogeord, `src/drc20/*` and `src/index/updater/drc20_updater.rs` (CC0-1.0): <https://github.com/tylordius/wonky-dogeord>
- dogex `src/indexer/updater/drc20_v1.rs`, `wonky_inscription.rs`, `docs/LANES.md` (Rust port of the above, with tests)
