# How DRC-20 changes

DRC-20 has tens of thousands of tokens and real balances. Any proposal to change it — from a person, a company or an AI tool — has to clear the bar on this page before an indexer should run it. Most proposals that fail it look reasonable, cite BRC-20, and are wrong in one line that moves someone's balance.

## 1. The one question

**Which v1 keys can this change write, and how do you know?**

The consensus state is token terms and `minted`, `{overall, transferable}` per `(address, tick)`, holder sets, and live transfer inscriptions ([spec §8](../spec.md#8-state-and-receipts)). A proposal that cannot answer this with a vector and a mainnet replay is not ready.

## 2. The three kinds of change

| Kind | What it is | Example | When it may apply |
| --- | --- | --- | --- |
| **A. Ignorable addition** | A new op or carrier that every v1 indexer ignores, which moves existing balances once applied | `send` ([SST.md](SST.md)) | From an **activation height** announced 30 days ahead ([INDEXER-AGREEMENT.md §4](INDEXER-AGREEMENT.md#4-rolling-out-a-rule-change)). Never retroactive: old indexers would disagree about balances that already exist |
| **B. Namespace-disjoint recognition** | Operations every v1 indexer refuses, recognised in a namespace v1 never writes | v1.1 ticks ([spec §3](../spec.md#3-ticks)) | **May apply to all history**, if and only if all three proofs below hold |
| **C. Reinterpretation** | An operation v1 accepts gets a different effect | changing the number grammar, settling transfers differently, renaming `p` | **Default answer: no.** Only with a new `p` value or an activation height that every serving indexer signs off, and a digest dry run |

Proofs for kind B, all required:

1. A vector run under `"ledger": "v1"` shows every new operation refused (`SC-011` for v1.1).
2. The new keys cannot equal any v1 key, including through padding, case folding or encoding (`SC-010`).
3. The v1.1 digest restricted to v1 keys equals the v1 digest on a mainnet replay.

If any proof is missing, it is kind A or C.

## 3. The checklist

A proposal is ready when every line is true. Copy it into the pull request.

1. **Kind stated and proven** (§2).
2. **Vectors** in `vectors/conformance.json` that fail on the old reference and pass on the new one. `npm test` passes.
3. **Mainnet numbers**: how many tokens, balances and holders change, from a replay, with the digest before and after.
4. **No indexer artifacts in the rules.** A rule exists because the protocol needs it, not because one implementation stores keys a certain way (refusing `|` because a database uses it as a separator; padding keys so `abc` and `abc\0` collide).
5. **Names are spoof-resistant.** Any rule that admits new names says how lookalikes (Cyrillic `о` for Latin `o`, fullwidth letters) and invisible characters (zero-width space, braille blank, trailing space) are kept out.
6. **Dogecoin facts, not Bitcoin assumptions** (§5).
7. **BRC-20 cited by its text.** Quote the proposal's actual rule. Say what we copy, what we do not, and why. "Bitcoin did this" is not an argument if Bitcoin did it with an activation height and we propose none.
8. **Lock-then-sell still works.** A live transfer inscription stays a UTXO that a PSBT can sell atomically ([SST.md §8](SST.md#8-what-must-not-break)).
9. **One description.** If the reference indexer behaves differently in two code paths (a live hook and a replay, for example), that is a bug to fix before the spec is written, not a footnote in it.
10. **Two indexers checked.** The claim "nothing changes for existing tokens" comes with a digest comparison against an indexer that did not write the proposal.

## 4. Red flags

Reject on sight, or send back with the line that fails:

- "Indexed exactly as before", with no digest.
- A retroactive rule that changes what an already-accepted operation did.
- Any-bytes character sets for anything users read as a name.
- A Bitcoin feature that depends on Taproot, witness signatures, or parent/child provenance, copied without a Dogecoin equivalent (`self_mint` needs indexed parent/child; Doginals indexers do not agree on one).
- JSON numbers accepted for amounts, case-insensitive `p`, `Number()`-style parsing (`1e3`, `0x10`), trimmed whitespace in amounts.
- A "burn" that sends to an address someone could hold a key for.
- A spec that is a transcript of one indexer's code, bugs included, with no vectors another team can run.

## 5. Dogecoin facts every proposal must respect

| Fact | Source |
| --- | --- |
| Inscriptions sit in the **scriptSig of input 0**, which the ECDSA signature does not cover unless the committed lock is used. A relayer can edit an unbound envelope. | [BRC-20.md §3](BRC-20.md#3-what-the-chain-changes) |
| No SegWit, no Taproot, no Schnorr. Only ECDSA. P2PKH is the address with one derivable key. | Dogecoin Core |
| `OP_RETURN` relay limit is 83 script bytes, 80 bytes of data. | `src/script/standard.h`, `MAX_OP_RETURN_RELAY = 83` |
| One-minute blocks. Reorgs settle in minutes; deploy front-running has one block of mempool exposure. | consensus |
| Doginals have no indexed parent/child relation that indexers agree on. | wonky-dogeord, thedoginalsexplorer |
| The 40-byte body floor and the `PUSHDATA2/4` length quirk are part of the ledger. | [spec §2](../spec.md#2-recognising-an-operation) |

## 6. Worked example: 1–6 byte ticks

In December 2026 thedoginalsexplorer published a DRC-20 spec that accepts ticks of 1 to 6 bytes, any characters except `|`, from genesis ([its SPEC.md](https://github.com/thedoginalsexplorer/drc-20/blob/main/SPEC.md)). The direction is right and the work is real: a full mainnet replay, published counts, an open API. Against the checklist:

| Line | Result |
| --- | --- |
| 1. Kind | Presented as kind B. It is B for the new lengths, but dropping 4-byte ticks that contain `|` is kind C. |
| 4. Artifacts | `|` is refused because the indexer uses it as a key separator. |
| 5. Spoofing | Fails. More than half of the 100 most-held ticks at 5 and at 6 bytes are lookalikes or carry invisible characters (`DоGI`, `DOGе`, `DｏGI`, `DJT` with a zero-width space). |
| 7. BRC-20 | Cites UniSat bp04 and Best in Slot 001, which isolate 5-byte ticks behind `self_mint`, restrict 6-byte ticks to `[A-Za-z0-9-]`, and switch on at height 912,690 with pre-deploy snipe protection. The spec keeps the longer ticks and drops the isolation, the charset and the height. |
| 9. One description | States that its live hook and its replay settle chained transfer inscriptions differently. |
| 10. Two indexers | "Nothing changes for 4-byte tokens" is measured against its own previous index, which already differs from the v1 ledger ([INDEXER-AGREEMENT.md §1b](INDEXER-AGREEMENT.md#1b-thedoginalsexplorer)). |

What this repository did with it: v1.1 first applied the new lengths to all history. thedoginalsexplorer then activated them at block 6,495,900 with one key space across lengths, and v1.1 adopted both, so the two indexers keep one ledger. v1.1 keeps asking for the BRC-20 charset from that height and for every 4-byte tick, `|` included, and keeps the pre-activation operations as a frozen cursed record instead of erasing them.
