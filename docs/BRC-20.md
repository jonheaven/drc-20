# BRC-20 and DRC-20

DRC-20 is a port of BRC-20: the same JSON, the same three operations, and the same available/transferable model. This page maps one to the other and lists what does not carry over.

## 1. Where BRC-20 is written down

There is no single normative BRC-20 specification. There are four layers:

1. **Domo's original document**, "brc-20 experiment" (2023), which calls itself the definitive white paper and says it will not change: <https://domo-2.gitbook.io/brc-20-experiment>. It is an experiment write-up, not a rule set. It leaves ordering, error handling and encoding to the reader.
2. **Layer1 Foundation's documentation**, the maintained successor: <https://layer1.gitbook.io/layer1-foundation/protocols/brc-20/documentation>, with improvement proposals on its forum (<https://l1f.discourse.group>), for example the single-step transfer proposal.
3. **Indexer rule sets**: Best in Slot / OPI's rules (<https://docs.bestinslot.xyz/docs/brc-20-indexer-rules>), UniSat's `libbrc20-indexer`, OKX's `ord` fork. They follow the Foundation docs and each other, and have diverged in places.
4. **The indexers' code.** In practice, the code is the spec.

DRC-20 had only layers 1 and 4, and layer 4 was never written down. This repository is layer 2.

## 2. Mapping

| BRC-20 | DRC-20 v1 |
| --- | --- |
| `"p": "brc-20"` | `"p": "drc-20"` |
| Ordinals inscription, witness envelope | Doginals inscription, `scriptSig` of input 0 (wonky envelope) |
| `deploy` / `mint` / `transfer`, JSON strings | Same |
| Tick: 4 bytes any; 5 bytes only with `self_mint`; 6 bytes `[A-Za-z0-9-]` after pre-deploy, from block 912,690 | 4 bytes any; 1–3, 5, 6 bytes `[A-Za-z0-9-]`, public mint, from genesis (v1.1). See §4 |
| `dec` default 18, max 18 | Same |
| `max` ≤ 2⁶⁴−1 before scaling | Same |
| Overall / available / transferable | Same |
| First deploy of a tick wins, case-insensitive | Same |
| Mint is cut to fit the remaining supply | Same |
| First move of a transfer inscription settles; to the fee returns to the sender | Same |
| Same-block order is block order | Same |
| Cursed and vindicated inscriptions are not BRC-20 | **Not applicable.** Dogecoin has no cursed concept; the offset-0 rule plays the nearest role |
| Jubilee height changes which inscriptions count | Not applicable |
| `OP_RETURN` burn convention, self-mint tickers, programmable module | Not applicable |
| Taproot witness envelope (`OP_FALSE OP_IF … OP_ENDIF`) | P2SH reveal; the envelope is in the scriptSig |
| 40-byte body floor | Specific to wonky-dogeord's parser |

## 3. What the chain changes

| | Bitcoin | Dogecoin |
| --- | --- | --- |
| Inscription data | Witness, covered by a Schnorr script-path signature | scriptSig, **not** covered by the ECDSA signature unless the committed lock is used |
| Why it matters | An envelope in a signed script is authenticated | A relayer can edit an unbound envelope in flight |
| Signature scheme | Schnorr (Taproot), ECDSA | ECDSA only |
| Addresses with a derivable key | P2TR, P2WPKH, P2PKH, P2SH-P2WPKH | P2PKH (P2SH multisig has no single key) |
| Data in an output | `OP_RETURN` | `OP_RETURN`, 83 script bytes by relay policy (80 data bytes) |
| Block time | ~10 min | ~1 min |
| Reorg and finality | | Minutes, not an hour |

See [SST.md §2](SST.md#2-what-bitcoin-proposed-and-why-it-cannot-be-copied) for the consequences.

## 4. Tick namespaces

How BRC-20 went past 4-byte ticks, from the proposals themselves:

- **5 bytes, UniSat [bp04](https://github.com/unisat-wallet/brc20-proposals/blob/main/bp04-self-mint/proposal.md).** A 5-byte tick is valid only as a `self_mint` deploy, and every mint must be a child inscription of the deploy. The proposal chose 5 bytes "to isolate existing assets", so that indexers not yet upgraded ignore them.
- **6 bytes, Best in Slot [001](https://github.com/bestinslot-xyz/brc20-proposals/blob/main/001-6-byte-namespace/index.md).** Ticks must match `^[A-Za-z0-9-]{6}# BRC-20 and DRC-20

DRC-20 is a port of BRC-20: the same JSON, the same three operations, and the same available/transferable model. This page maps one to the other and lists what does not carry over.

## 1. Where BRC-20 is written down

There is no single normative BRC-20 specification. There are four layers:

1. **Domo's original document**, "brc-20 experiment" (2023), which calls itself the definitive white paper and says it will not change: <https://domo-2.gitbook.io/brc-20-experiment>. It is an experiment write-up, not a rule set. It leaves ordering, error handling and encoding to the reader.
2. **Layer1 Foundation's documentation**, the maintained successor: <https://layer1.gitbook.io/layer1-foundation/protocols/brc-20/documentation>, with improvement proposals on its forum (<https://l1f.discourse.group>), for example the single-step transfer proposal.
3. **Indexer rule sets**: Best in Slot / OPI's rules (<https://docs.bestinslot.xyz/docs/brc-20-indexer-rules>), UniSat's `libbrc20-indexer`, OKX's `ord` fork. They follow the Foundation docs and each other, and have diverged in places.
4. **The indexers' code.** In practice, the code is the spec.

DRC-20 had only layers 1 and 4, and layer 4 was never written down. This repository is layer 2.

## 2. Mapping

| BRC-20 | DRC-20 v1 |
| --- | --- |
| `"p": "brc-20"` | `"p": "drc-20"` |
| Ordinals inscription, witness envelope | Doginals inscription, `scriptSig` of input 0 (wonky envelope) |
| `deploy` / `mint` / `transfer`, JSON strings | Same |
| Tick: 4 bytes any; 5 bytes only with `self_mint`; 6 bytes `[A-Za-z0-9-]` after pre-deploy, from block 912,690 | 4 bytes any; 1–3, 5, 6 bytes `[A-Za-z0-9-]`, public mint, from genesis (v1.1). See §4 |
| `dec` default 18, max 18 | Same |
| `max` ≤ 2⁶⁴−1 before scaling | Same |
| Overall / available / transferable | Same |
| First deploy of a tick wins, case-insensitive | Same |
| Mint is cut to fit the remaining supply | Same |
| First move of a transfer inscription settles; to the fee returns to the sender | Same |
| Same-block order is block order | Same |
| Cursed and vindicated inscriptions are not BRC-20 | **Not applicable.** Dogecoin has no cursed concept; the offset-0 rule plays the nearest role |
| Jubilee height changes which inscriptions count | Not applicable |
| `OP_RETURN` burn convention, self-mint tickers, programmable module | Not applicable |
| Taproot witness envelope (`OP_FALSE OP_IF … OP_ENDIF`) | P2SH reveal; the envelope is in the scriptSig |
| 40-byte body floor | Specific to wonky-dogeord's parser |

## 3. What the chain changes

| | Bitcoin | Dogecoin |
| --- | --- | --- |
| Inscription data | Witness, covered by a Schnorr script-path signature | scriptSig, **not** covered by the ECDSA signature unless the committed lock is used |
| Why it matters | An envelope in a signed script is authenticated | A relayer can edit an unbound envelope in flight |
| Signature scheme | Schnorr (Taproot), ECDSA | ECDSA only |
| Addresses with a derivable key | P2TR, P2WPKH, P2PKH, P2SH-P2WPKH | P2PKH (P2SH multisig has no single key) |
| Data in an output | `OP_RETURN` | `OP_RETURN`, 83 script bytes by relay policy (80 data bytes) |
| Block time | ~10 min | ~1 min |
| Reorg and finality | | Minutes, not an hour |

See [SST.md §2](SST.md#2-what-bitcoin-proposed-and-why-it-cannot-be-copied) for the consequences.

. A deploy must be the child of a `predeploy` inscription that commits to a hash of the tick, a salt and the deployer's script, inscribed at least 3 blocks earlier. The namespace opened at block 912,690; earlier 6-byte deploys stay invalid.

| | BRC-20 | DRC-20 v1.1 | Why |
| --- | --- | --- | --- |
| Lengths beyond 4 | 5, 6 | 1–3, 5, 6 | 1–3 and 5–6 byte deploys exist on Dogecoin and are tokens on at least one serving indexer |
| Charset for new lengths | 6-byte: `[A-Za-z0-9-]` | `[A-Za-z0-9-]` for every new length | Keeps 4-letter tickers safe from lookalikes ([spec §3.1](../spec.md#31-why-the-v11-charset)) |
| Who may mint | 5-byte: deployer only | anyone | Doginals indexers share no parent/child index, so `self_mint` cannot be checked the same way everywhere |
| Snipe protection | 6-byte: `predeploy` + 3 blocks | none | Applies to all history, where there is no mempool to protect. New deploys race as 4-byte ones always have |
| Activation | a height per namespace | all history | Namespace-disjoint, so no existing balance can change ([CHANGE-RULES.md §2](CHANGE-RULES.md#2-the-three-kinds-of-change)) |

## 5. Single-step transfer, one line each

- **Bitcoin**: signed key in the reveal script is the source; the inscription's holder is the recipient; legacy transfers are disabled for the key afterwards. Live on Fractal; being debated for Bitcoin mainnet.
- **Dogecoin (this repository, draft)**: a `send` in an `OP_RETURN` (`{"p":"drc-20","op":"send",…}`), authorised by an ordinary `SIGHASH_ALL` input signature. Additive, ignorable by old indexers. See [SST.md](SST.md).
