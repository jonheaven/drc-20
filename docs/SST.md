# Single-step transfer for DRC-20 (DRAFT)

**Status:** Draft 0.1, proposal only. Nothing here is live and nothing here changes a v1 balance.
**Question:** BRC-20 on Bitcoin is debating *Single-Step Transfer* (SST). Does Dogecoin have the same problem, and is there a fix that avoids Bitcoin's risks?
**Short answer:** Yes to the problem. The Bitcoin design does not port byte for byte, because Dogecoin has no SegWit or Taproot. A Dogecoin-native fix exists, is smaller than Bitcoin's, and can be introduced so that an indexer that ignores it **fails safe** instead of crediting wrongly. It cannot make "indexers disagree" impossible; nothing can. It can make disagreement **cheap to detect and hard to hit by accident** ([§7](#7-the-divergence-problem-and-what-actually-limits-it)).

---

## 1. The three problems, separately

People say "the two-step problem" for three different things. They have different fixes.

| # | Problem | Who feels it | Fixed by wallet bundling? | Fixed by SST? |
| --- | --- | --- | --- | --- |
| P1 | **Cost and friction.** Send = inscribe-transfer (commit + reveal) then send the inscription. Three transactions, two approvals, an "available vs transferable" balance. | Everyone | Mostly | Yes |
| P2 | **Anyone can lock your balance.** The inscriber picks the holder, so an attacker can inscribe a transfer *to you* for your whole balance. You cannot lock or send anything until you move it. Vector `SC-003`. | Frequent senders, exchanges, market makers | **No** | Only with a second rule ([§6](#6-griefing-what-the-send-op-does-and-does-not-fix)) |
| P3 | **Stray inscriptions.** Leftover transfer inscriptions are UTXOs that pin balance and look like collectibles. | Everyone | Partly | Yes (no inscription is made) |

P1 and P3 are product problems. P2 is a protocol problem. Bitcoin's SST addresses P2; so must any fix that wants to call itself one.

## 2. What Bitcoin proposed (and why it cannot be copied)

UniSat's SST, as described in the Layer1 Foundation proposal and UniSat's docs:

- The transfer inscription's reveal script starts `<32-byte pubkey> OP_CHECKSIGVERIFY OP_N …`, with `N` naming the address type the pubkey derives.
- The **signer's address is the source** of the balance, not the inscription's holder. Nobody can forge a signature, so nobody can make you the source.
- The **holder of the inscription is the recipient**, so one transaction both debits the sender and credits the receiver.
- Once a pubkey makes a valid SST, **legacy transfers for that address are permanently disabled**, which also shuts the lock-your-balance attack for opted-in addresses.
- It has run on Fractal Bitcoin for over a year. The open question on Bitcoin mainnet (a UniSat poll on 7 Dec 2026 went 74.9% to 25.1% in favour of enabling it) is not whether it works but whether UniSat should enable it **before other indexers do**, because indexers that disagree report different balances for the same address.

It works on Bitcoin because a Taproot script path is covered by the spending signature and the control block, and the envelope sits **inside** that script. The signature therefore authenticates the content.

**It does not work that way on Dogecoin.** Verified against the node source in `dogecoin/src`:

| Fact | Where | Consequence for SST |
| --- | --- | --- |
| No SegWit, no Taproot. SegWit's deployment `nTimeout = 0` ("Disabled"). | `chainparams.cpp`, `validation.cpp` | No script-path envelope, no witness. |
| Inscription data lives in the **scriptSig** of a P2SH reveal. | Doginals format | A legacy ECDSA signature hashes the transaction with the signed input's scriptSig replaced by the redeem script. **The data pushes are never signed.** |
| The classic redeem is `<pubkey> OP_CHECKSIGVERIFY OP_DROP×n OP_TRUE`. | doginals.js, `drc-420/docs/committed-envelope.md` | A relayer or miner can swap the data pushes (same count) and the transaction stays valid. An SST built on the classic lock would let them **change `amt`** in flight and still spend the signer's balance. |
| Standard scriptSig ≤ 1650 bytes, element ≤ 520 bytes. | `policy.cpp`, `script.h` | Bounds the inscription path; irrelevant to `OP_RETURN`. |
| Relay policy allows an `OP_RETURN` of 83 script bytes (80 data bytes) by default. Policy, not consensus; `-datacarriersize` can change it. | `script/standard.h`, `init.cpp` | Enough for a send op. Wallets must rely on policy; indexers must not reject a larger one if a miner included it, they just ignore it ([§5](#5-the-send-op-draft-wire-format)). |
| Standard flags include `MINIMALDATA`, `LOW_S`, `STRICTENC`, `DERSIG`, `CLEANSTACK`. | `policy.h` | Reduces, does not remove, third-party malleability of unconfirmed transactions. Any scheme that chains unconfirmed children must expect malleation. |
| Blocks: 60 s target. Ancestor and descendant limit: 25. | `chainparams.cpp`, `validation.h` | A commit→reveal→send chain is three transactions deep, inside the limit of 25. Whether it confirms in one block in practice is something to measure on mainnet, not assume. |

So the Bitcoin idea splits into two on Dogecoin: **the inscription version needs the committed envelope plus a key rule** (Option B below), and there is a **better Doge-native route** that does not need either (Option C).

## 3. Options

| | **A. Wallet bundling** | **B. Inscription SST** (Bitcoin parity) | **C. `send`** (OP_RETURN) |
| --- | --- | --- | --- |
| Consensus/ledger change | None | Yes: a new recognition rule | Yes: one new op, additive |
| User sees | One tap (wallet signs and broadcasts three chained transactions) | One tap | One tap |
| Transactions on chain | 3 (commit, reveal, send) | 2 (commit, reveal) | **1** |
| Fixes P1 | Hides it; same cost | Two transactions instead of three | Cheapest possible: a normal transaction with one extra output |
| Fixes P2 (griefing) | No | With legacy lock-out | With a Phase 2 rule ([§6](#6-griefing-what-the-send-op-does-and-does-not-fix)) |
| Fixes P3 (stray inscriptions) | No | Yes | Yes |
| Content authenticated by | Existing lock (use the committed lock) | **Must** use the committed lock | The ordinary transaction signature, because the data is an **output** |
| Key handling | Unchanged | Reveal key **must** be the account key (wallets today use one-time keys) | Unchanged |
| Old indexer sees | A normal two-step transfer. Fully compatible. | An ordinary transfer inscription: **misreads it** | Nothing. Ignores it. |
| Risk | Chained unconfirmed transactions can stall | A mis-parse by non-upgraded indexers can lock the *recipient's* balance | Non-upgraded indexers do not credit; sender can double-view |

**Recommendation.** Do **A now** (it needs no one's permission and removes most of the pain), specify **C** and gather agreement, and do **not** pursue **B**: it is the harder port, and its worst failure mode is old indexers acting on a message they misunderstand, which is the failure that makes SST contentious on Bitcoin.

## 4. Option A: bundle in the wallet (no protocol change)

The two-step ledger stays exactly as it is. The wallet makes it invisible.

1. One approval signs three transactions from the same UTXO chain: **commit** (pays the P2SH lock), **reveal** (inscription goes to the sender), **send** (spends the reveal's inscription output to the recipient). Broadcast in order.
2. Use the **committed lock** for the reveal (wow already supports it as `bindContent`). Without it, a relayer can change the `amt` of the transfer inscription before it confirms.
3. Pre-flight: refuse if *available* is below the amount, naming the stray inscriptions that lock it (P2), and offer **Unlock** (send them to yourself).
4. If the reveal confirms and the send does not, the user holds a live transfer inscription. The wallet shows it as "send pending, retry" and rebroadcasts. Nothing is lost.
5. Show a single balance with "locked in transfer inscriptions" as detail, not as a headline.

What it does not do: stop an attacker locking your balance first, or cut the cost. It is still the largest UX win per line of code, and it can ship before any indexer decision.

Today (December 2026): `wow` exposes the two steps as two screens (`DRC20TokenScreen` → `DRC20SendScreen`), and `doginals.lol` `send-drc20-modal.tsx` calls the wallet's `inscribeTransfer` and then `sendInscription` with two approvals. The wallet's `singleStepTransferDRC20Step1/2/3` methods are inherited from the UniSat code and call a backend this stack does not have. See [WALLETS.md](WALLETS.md).

## 5. The send op (DRAFT wire format)

Option C. A normal Dogecoin transaction that moves tokens by carrying one `OP_RETURN` output.

```text
vin[0]   spends a P2PKH output of the SENDER, signature hash type SIGHASH_ALL (0x01)
vout[k]  OP_RETURN  <data>        data = {"p":"drc-20","op":"send","tick":"dogi","amt":"100.5"}
vout[k+1] the RECIPIENT (P2PKH or P2SH)
vout[…]  change, etc.
```

**Data.** ASCII JSON, at most 80 bytes, **exactly** the keys `p`, `op`, `tick`, `amt` (any order), all strings, `p` = `"drc-20"`, `op` = `"send"`. Anything else is not a send.

**Marker.** The send uses the ledger's own marker, `drc-20`. The op name `send` is what makes it a send; DRC-20 has only ever had `deploy`, `mint` and `transfer`, so nothing existing is reinterpreted, and a reader of the data can see at once which ledger moves. An earlier draft used a placeholder marker `d20` to stay clear of the archived "Universal DRC-20" experiment (`p:"drc-20"` in an `OP_RETURN` with ops `deploy`/`mint`/`transfer`, superseded by ÐogeTreats and never adopted). That caution is not needed for a distinct op. Two consequences: ÐogeTreats' spec says to ignore a pre-genesis `drc-20` message in an `OP_RETURN`, so it gets a one-line carve-out for `op:"send"` from the activation height; and `d20` is **not** a send (vector `S-004`). **This is the recommended choice, not a settled one:** it is a single constant (`SEND_MARKER`) if the indexers want something else.

**This is ÐogeTreats' `t` operation applied to DRC-20 balances.** The pairing rule, the sender rule and the one-transaction shape are the same. The difference is whose ledger moves: a Treats transfer moves `p:"dt"` balances, this moves the balances DRC-20 indexers already hold. See [treats/docs/COMPARISON-DRC20.md](https://github.com/jonheaven/treats/blob/main/docs/COMPARISON-DRC20.md).

**Sender.** The address of the output spent by `vin[0]`. It counts only if that input is P2PKH and its signature ends in `0x01` (`SIGHASH_ALL`, not `NONE`, `SINGLE` or `ANYONECANPAY`). A legacy signature with `SIGHASH_ALL` covers every output, **including the `OP_RETURN`**, so the sender has authorised exactly this amount to exactly this recipient. (This is the property the inscription route lacks.)

**Recipient.** The first output **after** the `OP_RETURN` that is not itself an `OP_RETURN` and has an address (P2PKH or P2SH). If none, the send is invalid. The same positional rule as ÐogeTreats, so wallets build both the same way. ÐogeTreats also requires that output to carry at least 0.01 DOGE; a send should too (open question 8).

**One per transaction.** If the transaction has more than one `OP_RETURN` output, no send applies.

**Validity.** In order: not self-send (`SelfSend`); tick is valid ([spec §3](../spec.md#3-ticks)) and deployed; `amt` valid for the token and > 0; **available** balance ≥ `amt` (`InsufficientBalance`). On success, sender overall −`amt`, recipient overall +`amt`. A send spends **available** balance only: coins locked in a live transfer inscription are untouched, so a marketplace listing can never be rugged by a send ([§8](#8-what-must-not-break)). `SC-006` and `SC-007` pin this down.

**Order.** Transactions apply in block order, so a send sees every mint, transfer-settlement and send earlier in the block.

**Mutual exclusion.** A reveal's input 0 is a P2SH spend, a send's input 0 is a P2PKH spend, so a transaction is never both an inscription op and a send.

**Activation.** A height `H_send`, announced at least 30 days ahead, with the state digest published before and after ([docs/INDEXER-AGREEMENT.md](INDEXER-AGREEMENT.md)). Before `H_send` the op is ignored. The height is **TBD**; it is a coordination decision, not a technical one.

**Cost.** One ordinary transaction plus about 55 bytes of data. No commit, no reveal, no stray UTXO.

**Prunable data.** `OP_RETURN` data is not in the UTXO set, so an indexer needs an archive node or the block files. That is already a requirement for dogex's Treats, Dunes and TAP lanes.

**Binary layout (draft proposal, not adopted).** A JSON `p` string in an `OP_RETURN` is a text marker, and new `OP_RETURN` protocols use a one-byte binary protocol code instead. Because `send` is still a draft and nothing implements it, it can still move to a binary layout before any activation height. Proposed, for discussion with the indexer teams:

```text
OP_RETURN <one minimal push>   data = d7 01 <tick_len> <tick> <amount[16]>
```

- `d7`: protocol code `0xD7`, proposed for this op. `0xD6` is left for the state-commitments draft, which proposes it.
- `01`: version `0x01`.
- `tick_len`: 1 byte, 1 to 6. `tick`: the tick's UTF-8 bytes exactly as a §3 tick, so 4-byte ticks with any UTF-8 still fit.
- `amount`: 16 bytes, unsigned little-endian, in the token's base units (scaled by `10^dec`, §4). Zero is invalid.
- Data is 20 to 25 bytes. Nothing follows the push. The sender, recipient, one-per-transaction and validity rules above are unchanged.

The JSON form above stays the current draft text until the marker is decided.

The reference implements the ledger half (`applySend`, `parseSendData`) and its vectors. It deliberately does not parse transactions; resolving `from` and `to` from a real transaction is the indexer's job and should be tested against real mainnet blocks once a `H_send` is chosen.

## 6. Griefing: what the send op does and does not fix

A send does not create a lock, so **using** it is immune to P2. But an attacker can still lock your *available* balance with a legacy transfer inscription held by you, and a send spends available balance only. Until that inscription is moved, your sends fail with `InsufficientBalance`.

Two ways to close this, both **Phase 2**, neither required to ship `send`:

1. **Per-address lock-out** (Bitcoin's choice). After an address makes its first valid send, inscribe-transfers held by it no longer lock anything. Simple. The cost: that address can no longer use the legacy path, which is how marketplaces sell, so it should be an explicit opt-in (a first `send` is not consent to that).
2. **Authorised locks** (global rule from `H_lock`). An inscribe-transfer locks only if the reveal also **spends an input from the holder's own address** (so the holder's signature covers it). Third-party inscriptions to you stop locking anything. Legacy flows keep working because wallets already control the holder's address. Hardest to deploy (it changes a v1 rule for everyone), strongest outcome.

Recommended order: ship `send` first and see adoption; take Option 2 to the indexer teams only after `send` has at least a month of mainnet use and a clean digest history. Wallets should detect and offer **Unlock** (send the stray inscription to yourself) from day one: it is cheap on Dogecoin.

Note on cost asymmetry: the attacker pays for a commit and a reveal; the victim pays one transaction to unlock. The Bitcoin proposal's authors say the same of Bitcoin: the victim recovers at lower cost than the attacker spends, and the real harm falls on entities that send often and in volume. On Dogecoin both sides are cheaper in absolute terms, so the attack is easy and the damage is a nuisance. P2 therefore matters most for **services that send often** (market makers, exchanges), and should not be the headline for normies. P1 is.

## 7. The divergence problem, and what actually limits it

"Indexers might not agree" is the real objection. It is true here too, and the chain parameters do not remove it. What they change is the *shape* of the risk.

**The unchangeable part.** DRC-20 is an off-chain ledger. Any new rule means an indexer that has not adopted it computes a different ledger. There is no on-chain enforcement to fall back on.

**What fails safe.** With Option C an old indexer ignores a send. It does not credit the recipient and does not debit the sender: it is *behind*, not *wrong*, and **balances of anyone who never uses `send` are identical everywhere**. With Option B an old indexer reads the SST inscription as an ordinary transfer inscription and may lock the **recipient's** balance. That is a wrong ledger, not a lagging one. This is the main reason to prefer C.

**What does not fail safe.** After a send, the sender's balance on a non-upgraded indexer is unchanged. A sender can pay A on an upgraded ledger and B on an old one with the same tokens. The loser is whoever trusts the non-upgraded indexer. Mitigations:

1. **Capability and digest in the API.** Every indexer reports `ledger: "drc20/1+send"` and the digest at a height. A wallet or market refuses to credit DRC-20 deposits from an indexer that does not report support after `H_send`.
2. **Published checkpoints.** The reference indexer publishes the digest every 10,000 blocks. Two indexers prove agreement by comparing one hash. dogex already computes this chained SHA-256 for its lanes.
3. **Few indexers, one reference.** DRC-20 on Dogecoin has a handful of indexers: wonky-dogeord, dogex, and whatever runs behind the sources wallets query today (thedoginalsexplorer, Doggy Market, Spooky, Open Doginals). That is a smaller set than Bitcoin's exchanges, wallets and indexer teams, so coordination is closer to an email thread than a negotiation. The incentive to double-spend across ledgers is also smaller because balances are smaller. Neither point is a guarantee.
4. **Wallets used to pick one indexer per ticker.** `wow` took MyDoge's DRC-20 balance and filled tickers it missed from Spooky and Open Doginals, never comparing them. MyDoge now answers empty for addresses that hold tokens. `wow` now reads the Doginals Explorer first, and before a send it asks every source and spends at most the lowest "available" figure, refusing with a message when they disagree. Other wallets should do the same; it is a prerequisite for any of this.

**What the chain parameters do change.**

- Blocks come every 60 s, so waiting for several confirmations costs minutes, not an hour. The ledger still needs reorg undo (dogex has it).
- No SegWit means transaction ids are malleable before confirmation. Option A's chained children are exposed to it; the committed lock and `LOW_S` policy shrink the window. Option C is a single transaction and has no chain to break.
- Cheap fees make spam cheap. Inscribe-spam is bounded by the commit/reveal cost; a send is bounded by one transaction fee. Neither is a ledger problem, both are an indexer-load problem.

**What would make me say no.** If the group that actually runs DRC-20 indexers (wonky-dogeord users and the third parties above) will not adopt `send`, then do Option A only and move new launches to Dunes. A one-indexer standard is not a standard.

## 8. What must not break

- **Atomic marketplace settlement.** A live transfer inscription is a UTXO that carries a balance; a seller lists it with a partial signature and the buyer completes it, so DOGE and tokens move together. `send` has no such property (`SIGHASH_ALL` binds the whole transaction), so **the legacy path must stay**, and `send` must not spend locked balance.
- **Legacy transfers by anyone who never uses `send`**, unchanged.
- **Mint and deploy**, unchanged. Only the transfer path gains a sibling.
- **Anything recorded in `dogex` today** as DRC-20 ledger state at heights before `H_send`.

## 9. Open questions

1. Marker: `drc-20` + `op:"send"` is the recommendation (see §5). Alternatives: a new marker such as `d20` (no carve-out needed in the Treats spec, but it reads as a different ledger), or a binary prefix (shorter, not human-readable).
2. Should the recipient be positional (as above) or an output index in the data? Positional matches the rest of the stack.
3. Should multi-output batch sends exist? 80 bytes allows one. A binary encoding or a larger `-datacarriersize` would allow more; there is a community proposal (Dogecoin discussion #3829) to raise the relay limit, noted in the archived Universal DRC-20 limitations notes. Not needed for v1 of `send`.
4. P2SH senders (multisig): excluded in v1 because the signature hash type is not cheaply checkable.
5. Phase 2 lock rule: opt-in lock-out or authorised locks.
6. The `H_send` and `H_lock` heights, the checkpoint interval, and who publishes the reference digest.
7. Whether Treats (`p:"dt"`) already covers the "one-step" need, so that DRC-20 `send` is only worth doing to rescue existing balances. See [README.md](../README.md#should-drc-20-be-revived).
8. Dust floor: ÐogeTreats pairs only an output of at least 0.01 DOGE (Dogecoin Core charges an extra 0.01 DOGE of fee for an output under that anyway). A send should probably require the same.
9. Sender resolution must come from the spent output's script (or a verified signature), never from data pushed in the scriptSig. A scriptSig can carry anyone's public key without their signature. Option C as written already requires a P2PKH spend with a `SIGHASH_ALL` signature; indexers must implement it that way.

## 10. Sources

- Layer1 Foundation, *[brc-20] Single-step transfer proposal*: <https://l1f.discourse.group/t/brc-20-single-step-transfer-proposal/764>
- UniSat docs, *Single-Step Transfer (brc-20)*: <https://docs.unisat.io/misc/articles/single-step-transfer-brc-20>
- Lorenzo (UniSat), poll and arguments, 7 Dec 2026: <https://x.com/lorenzonical/status/2130114526142201973>
- Dogecoin Core 1.14 source (`chainparams.cpp`, `policy/policy.cpp`, `policy/policy.h`, `script/script.h`, `script/standard.h`, `validation.h`)
- `drc-420/docs/committed-envelope.md` (why the classic Doginals lock does not bind content)
