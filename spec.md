# DRC-20 v1.1 — specification

**Status:** Draft 0.3. v1 is the ledger that already exists on Dogecoin mainnet, written down for the first time. v1.1 adds 1–3, 5 and 6 byte ticks from **activation height 6,495,900** ([§3](#3-ticks)), the height thedoginalsexplorer.com activated them at.
**Marker:** `"p": "drc-20"` · **Carrier:** Doginals inscriptions · **First deploy:** block 4,609,720
**Normative words:** MUST, MUST NOT, SHOULD, MAY as in RFC 2119.

DRC-20 was never specified. It was a port of Domo's BRC-20 experiment ([§12](#12-sources)) that wallets and indexers implemented from each other, and the implementations drifted ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md#1-the-implementations-already-disagree)). This document fixes **one** behaviour: the rules of **wonky-dogeord**, the indexer whose balances the early ecosystem was minted and traded against. They are written here in prose and checked by `vectors/conformance.json` and `reference/drc20.mjs`.

If this document and wonky-dogeord disagree, that is a bug in this document. File an issue with a transaction.

**Other written rule sets.** thedoginalsexplorer.com and doginals.store publish the rules of their own indexer at [thedoginalsexplorer/drc-20](https://github.com/thedoginalsexplorer/drc-20) ([SPEC.md](https://github.com/thedoginalsexplorer/drc-20/blob/main/SPEC.md), Rust indexer at [thedoginalsexplorer/indexers](https://github.com/thedoginalsexplorer/indexers)). The two documents agree on the activation height, the one key space, the decimal and supply limits, the partial last mint and transfer settlement. Where they differ, every row is listed in [docs/INDEXER-AGREEMENT.md §1b](docs/INDEXER-AGREEMENT.md#1b-thedoginalsexplorer).

v1.1 changes no v1 balance below the activation height ([§3.3](#33-activation-height-6495900)). Proposals that would change behaviour live in [docs/SST.md](docs/SST.md) and are marked DRAFT. Every change to this document must clear [docs/CHANGE-RULES.md](docs/CHANGE-RULES.md).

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

1. **Envelope.** It is a *complete single-transaction* Doginals envelope in the `scriptSig` of **input 0** of its reveal transaction: `"ord" <npieces> <content-type> (<countdown> <chunk>)* [<tag> <value>]*`, parsed byte for byte as wonky-dogeord's parser does, including its `PUSHDATA2/4` length quirk. Multi-transaction (chained) bodies are never DRC-20 operations (thedoginalsexplorer accepts them; [docs/INDEXER-AGREEMENT.md §1b](docs/INDEXER-AGREEMENT.md#1b-thedoginalsexplorer)).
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

| Tick length | Characters allowed | Valid in inscriptions at height | Ledger key (v1.1) |
| --- | --- | --- | --- |
| **4 bytes** | any UTF-8 (`ébc`, `DOG\|`, `ðOG` and an emoji all count) | any (v1) | lowercased bytes, hex |
| **1–3, 5 or 6 bytes** | `A–Z`, `a–z`, `0–9` and `-` only | **≥ 6,495,900** | lowercased bytes, hex |
| 0 or 7+ bytes | not a tick | — | — |

One key space for every length: a tick's key is its lowercased UTF-8 bytes, not padded. (The v1 ledger zero-pads 4-byte keys to 16 bytes; that groups 4-byte ticks the same way except ticks that differ only in trailing NULs after lowercasing, see [§3.2](#32-one-namespace-across-lengths).)

Ticks compare lowercased. The first valid `deploy` of a tick is the only one: `DOGI`, `dogi` and `DoGi` are one token, and so are `PUPPY` and `puppy`. A refused deploy reserves nothing.

A deploy, mint or transfer naming a 1–3, 5 or 6 byte tick in an inscription below height 6,495,900 is refused with `NotActivated` and reserves nothing; the first valid deploy at or above it wins. A tick of a v1.1 length with any other character is refused with `InvalidTickChar`. A tick of length 0 or more than 6 bytes, and under the v1 ledger any tick that is not 4 bytes, is refused with `InvalidTickLen`. Vector `SC-012`.

### 3.1 Why the v1.1 charset

In v1 the length rule was also an anti-spoofing rule. `DOGI` uses all four bytes, so any lookalike (`DоGI` with a Cyrillic `о`, `DOGI` plus a zero-width space, a fullwidth `ｏ`) is 5 or 6 bytes long and was never a token. Accepting any bytes at 5 and 6 would undo that for every 4-letter ticker. Mainnet already holds such deploys: among the 100 most-held ticks of each length on thedoginalsexplorer.com (12 Dec 2026), more than half use characters outside `A–Z a–z 0–9 -`, including `DоGI`, `DοGI`, `DOGе`, `PEPе`, `ELоN`, `DｏGI`, `DJT` with a zero-width space after the `D`, and `BTC` followed by a braille blank. The charset is BRC-20's 6-byte charset ([docs/BRC-20.md](docs/BRC-20.md#4-tick-namespaces)). Vectors `SC-008` to `SC-011`.

**Open with thedoginalsexplorer:** its spec allows any character except `|` at the new lengths. This repository asks it to adopt the charset **from 6,495,900**. On 18 Dec 2026 its API listed 40 tokens at the new lengths, all deployed at or above that height; 39 pass the charset. The one that does not, `$USDT` (5 bytes, block 6,500,285), had nothing minted, so adopting the charset then still moved no balance. Each lookalike that gets minted makes it harder.

### 3.2 One namespace across lengths

Ticks of every length share one key space, as on thedoginalsexplorer.com. Length is judged **as inscribed**; the key is the lowercase form.

- The Kelvin sign `K` (U+212A, 3 bytes) lowercases to ASCII `k`, so the 4-byte tick `Ka` has the key of the 2-byte tick `KA`. The 4-byte token was deployed first (it is valid from the start), so after activation a `KA` deploy is a duplicate and a `KA` mint or transfer moves the 4-byte token. Below activation a `KA` inscription is refused for its inscribed length, even though its key exists. Vectors `SC-010`, `SC-012`.
- Keys are not padded, so `abc` (3 bytes) and `abc\u0000` (4 bytes) are two tokens.
- v1 zero-pads 4-byte keys to 16 bytes, which merges two 4-byte ticks that differ only in trailing NULs after lowercasing (`ka\u0000\u0000` and Kelvin `Ka`). v1.1 keeps them apart, as thedoginalsexplorer does. This is the one way the v1.1 4-byte ledger can differ from v1; no such pair has been checked for on mainnet.

### 3.3 Activation height 6,495,900

The new lengths count only in inscriptions at block **6,495,900** or above. Earlier deploys, mints and transfers at those lengths are ignored, whatever they were called on any indexer before.

- Below the height, the v1.1 ledger is the v1 ledger (apart from the trailing-NUL case in §3.2): every v1 indexer refuses every v1.1 tick (`SC-011`).
- At and above it, a deploy at a new length whose key a 4-byte token already holds is a duplicate (`SC-010`).

This repository first proposed counting all of history. thedoginalsexplorer.com, the indexer that showed these tokens, chose an activation height instead and went live at 6,495,900. Two indexers disagreeing about which token a tick names is worse than either rule, so v1.1 follows the height. The argument for history is kept in [docs/GENESIS-VS-CUTOFF.md](docs/GENESIS-VS-CUTOFF.md) as the record of the decision.

### 3.4 Cursed tokens: the record below activation

Operations at the new lengths below 6,495,900 are not part of the ledger, but they happened on chain. An indexer SHOULD keep them as a separate **cursed** record, the way Ordinals kept inscriptions its early rules did not recognise:

- The cursed record applies the normal DRC-20 rules (§4–§7) to every deploy, mint and transfer of a 1–3, 5 or 6 byte tick inscribed below 6,495,900, with **any characters** (the charset is a rule of the live ledger).
- Its keys are separate (`cursed:` + lowercase bytes in the reference). A cursed token reserves no tick in the live ledger, and no live operation reads or writes cursed state. 4-byte ticks are never cursed.
- It is **frozen at activation**. No operation at or above 6,495,900 changes it; a cursed transfer inscription moved at or above it settles nothing.
- Explorers and markets that show it MUST label it as cursed and MUST NOT list a cursed token as the token its tick names. Its digest is computed separately (`stateDump(kv, { cursed: true })`).

Vector `SC-012`. The comparison with the wonky era, the effects on each participant and the decision log are in [docs/V1.1.md](docs/V1.1.md).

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

Operations apply in the order the block lists its transactions. A mint that follows a deploy in the same block sees it; an inscribe-transfer sees mints earlier in the block. (An indexer that batches blocks must still let a later operation see an earlier one. One that applies a batch against the state from before the batch loses every mint that follows a deploy inside it.)

## 7. Transfer inscription lifecycle

Only the **first move** of a live transfer inscription counts. When the UTXO holding it is spent:

- If its sat lands in an output of the spending transaction, the **receiver** is that output's address. If it goes to the fee, the receiver is the **sender** (the old holder).
- The sender's **overall** and **transferable** both fall by `amt`; the receiver's **overall** rises by `amt`.
- If that leaves the sender at zero overall and the receiver is someone else, the sender stops counting as a holder.
- The inscription is dead afterwards. A second move does nothing.

Sending a transfer inscription to yourself therefore **unlocks** it: overall is unchanged and transferable returns to what it was.

If the first move cannot settle (the sender no longer has the locked amount, which cannot happen if the rules above hold), the receipt records the error and nothing moves. The lock stays recorded, but only a move out of the reveal's own output counts as a first move, so it can never settle later: the amount stays transferable for good. (wonky-dogeord `src/drc20/context.rs`: a move whose spent outpoint is not in the reveal transaction is ignored.)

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
8. **Lookalikes across lengths.** A 4-byte tick can look like or fold to a shorter ASCII tick: `DОG` with a Cyrillic `О`, `DOG ` with a space, and `Ka` with the Kelvin sign, which lowercases to the same letters as the 2-byte `ka`. The new-length charset keeps the 1–3, 5 and 6 byte namespaces ASCII; a 4-byte lookalike such as Kelvin `Ka` shares its key with `KA` and is the earlier token ([§3.2](#32-one-namespace-across-lengths), vector `SC-010`). Wallets mark lookalikes ([docs/WALLETS.md §5b](docs/WALLETS.md#5b-show-lookalike-ticks-as-lookalikes)).

## 10. Differences from BRC-20

Same JSON, same three ops, same available/transferable model. Not the same ledger rules in every detail: Bitcoin-side rules (cursed and jubilee inscriptions, 5-byte self-mint, 6-byte pre-deploy, `OP_RETURN` burns) do not exist on Dogecoin. A programmable module in the style of BRC2.0 is proposed separately as [DRC2.0](https://github.com/jonheaven/drc2.0). It is optional and not part of these rules: under this spec a transfer inscription whose first move lands on an `OP_RETURN` is settled like any other first move ([§7](#7-transfer-inscription-lifecycle)). An indexer that adopts DRC2.0 treats such moves as deposits from its activation height and so computes a different ledger from that height. DRC-20 v1.1 shares BRC-20's 6-byte charset but applies it to 1–3 and 5 byte ticks too, from block 6,495,900, and keeps earlier operations as a cursed record (§3.4). See [docs/BRC-20.md](docs/BRC-20.md).

## 11. Conformance

An indexer is DRC-20 v1.1 conformant when `vectors/conformance.json` passes (`npm test` runs the reference against it) and, on mainnet, when its state digest equals the published digest at the published heights ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md)).

## 12. Sources

- Domo, *brc-20 experiment* (the original whitepaper): <https://domo-2.gitbook.io/brc-20-experiment>
- Layer1 Foundation, BRC-20 documentation: <https://layer1.gitbook.io/layer1-foundation/protocols/brc-20/documentation>
- wonky-dogeord, `src/drc20/*` and `src/index/updater/drc20_updater.rs` (CC0-1.0): <https://github.com/tylordius/wonky-dogeord>
- thedoginalsexplorer, DRC-20 specification (1–6 byte ticks, activation 6,495,900): <https://github.com/thedoginalsexplorer/drc-20>, indexer: <https://github.com/thedoginalsexplorer/indexers>
- UniSat BRC-20 proposal bp04 (self issuance, 5-byte ticks): <https://github.com/unisat-wallet/brc20-proposals/blob/main/bp04-self-mint/proposal.md>
- BestInSlot BRC-20 proposal 001 (6-byte ticks, charset, pre-deploy): <https://github.com/bestinslot-xyz/brc20-proposals/blob/main/001-6-byte-namespace/index.md>
- BRC-20 protocol reference: <https://docs.brc20.build/protocol/brc20>
