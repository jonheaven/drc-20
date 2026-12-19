# Proposal: one-step `send` for DRC-20

**For:** indexer and marketplace operators (Doggy Market, The Doginals Explorer, Dogesoft, anyone else who serves DRC-20 balances).
**Ask:** apply one new operation, `send`, from an agreed block height. Nothing else changes.
**Status:** proposal. No height is set. No one has agreed to anything yet.

## 1. The problem, in one paragraph

Sending a DRC-20 token today takes two on-chain steps: inscribe a `transfer`, then move that inscription. Wallets can hide it behind one confirmation, but it is still two transactions that can half-finish, and the inscription step lets a stranger lock your balance by inscribing a transfer *to* you. DRC-20 holders are the original token holders on Dogecoin. They should be able to send what they own in one ordinary payment.

## 2. The change

One new operation. A normal payment that carries one `OP_RETURN`:

```text
vin[0]   spends the SENDER's P2PKH output, signed SIGHASH_ALL
vout[k]  OP_RETURN  {"p":"drc-20","op":"send","tick":"dogi","amt":"100.5"}      (at most 80 bytes)
vout[k+1] the RECIPIENT: the first non-OP_RETURN output after the OP_RETURN
```

On a valid `send`, the sender's **available** balance goes down and the recipient's overall balance goes up by `amt`. That is all. Full rules: [SST.md §5](SST.md#5-the-send-op-draft-wire-format). Executable rules and 6 parse vectors: [`reference/drc20.mjs`](../reference/drc20.mjs), [`vectors/conformance.json`](../vectors/conformance.json) (`npm test`).

## 3. What does not change

| | |
|---|---|
| **Balances** | Every token's balances at the block before activation carry over exactly. No migration, no snapshot, no re-mint. |
| **Existing tokens** | Deploy, mint and supply rules are untouched. A token that has minted out stays minted out. |
| **The old send** | Inscribe-transfer then move still works, unchanged. A marketplace listing is still a transfer inscription. |
| **Locked balances** | A `send` spends *available* balance only. Coins locked in a live transfer inscription are never touched, so a listing cannot be undercut by a `send`. |
| **Old indexers** | An indexer that does not know `send` ignores it (it is an `OP_RETURN` it never read). It is not broken; it is behind. |

## 4. What it costs an indexer

A new, separate code path next to inscription handling:

1. For each transaction after the activation height, look for an `OP_RETURN` whose data parses as the `send` above. Ignore anything else.
2. Work out the **sender**: `vin[0]` must be a plain P2PKH spend (`<signature> <public key>`, nothing else), the signature type byte must be `0x01` (`SIGHASH_ALL`), and the public key must hash to the address that owns the spent output. **Never** take the sender from a public key merely present in the scriptSig; anyone can copy a key. (An indexer that stores raw transactions reads the spent output's script from its own table; otherwise it asks the node.)
3. Take the **recipient** as the first later output that is not an `OP_RETURN` and has an address.
4. Apply it in block order with mints and transfers: sender −`amt` (available balance only), recipient +`amt`. Reject a self-send, an unknown tick, a zero or malformed amount, or an amount above the sender's available balance.
5. Record it like any other event so wallets and explorers can show it.

For wonky-dogeord-based indexers: every DRC-20 event is derived from inscription movements today (`drc20_updater.rs`), so `send` is a new path rather than a change to an existing one. I read the source and have not written or tested the patch. The same sender and recipient rules are used by [ÐogeTreats](https://github.com/jonheaven/treats), an `OP_RETURN` token protocol on Dogecoin.

## 5. Why a marketplace should care

Suppose an indexer does not adopt. After activation a holder sends 1,000 DOGI by `OP_RETURN`. Adopting indexers show the sender with less; the non-adopting one still shows them holding 1,000. If that holder then lists a transfer inscription for the same 1,000 on the non-adopting market, adopting indexers consider the inscription invalid, and a buyer pays for something most of the ecosystem says is worthless.

So the safe position for a marketplace is to adopt, or at least to **compare balances against other indexers before settling a sale**. That risk exists only for people who use `send`, and it is easy to measure (§7). It is not a reason to avoid the change; it is the reason to agree on it together.

## 6. How we would do it

1. **Compare first.** Before any height is chosen, indexers publish a state digest for the top tokens at one block and compare. If they disagree today, that has to be fixed first, so the new rule does not freeze an existing disagreement. ([INDEXER-AGREEMENT.md](INDEXER-AGREEMENT.md))
2. **Agree the rule and the height.** The rule is §2. The height is announced at least **30 days** ahead (about 43,200 one-minute blocks). The height is a decision for the operators, not for this repository.
3. **Publish a digest** at the block before and the block after activation, so anyone can see the indexers still agree.
4. **Wallets compare sources** before sending and refuse when indexers disagree.
5. **Rollback is trivial:** the rule is additive, so an indexer that finds a problem can stop applying `send` without touching any balance that existed before it.

## 7. What we are asking

Three questions, each with a plain yes or no:

1. **Would you apply `send` from an agreed height?** If not, what would change your mind?
2. **Would you publish a balance digest** for the top DRC-20 tokens, so indexers can prove they agree?
3. **Any objection to the wire format?** The choices still open are the marker (`drc-20` with `op:"send"`, or a separate marker), and whether the recipient output needs a minimum value. Neither changes the substance.

## 8. What this is not

- **Not a replacement for Dunes.** New tokens should launch on Dunes. This is backwards compatibility for the people who already hold DRC-20, so they are not stranded.
- **Not a fix for the lock problem.** A stranger can still inscribe a transfer to you and lock part of your balance. `send` spends available balance, so a lock does not stop you sending the rest, but the lock rule itself is a separate and larger discussion. It is deliberately **not** part of this ask.
- **Not an ask to change any past balance.**

## 9. References

- [SST.md](SST.md): the full design, the alternatives (wallet bundling, Bitcoin-style inscription SST), and the Dogecoin-specific differences from Bitcoin.
- [INDEXER-AGREEMENT.md](INDEXER-AGREEMENT.md): how indexers disagree today and how to prove they agree.
- [ÐogeTreats](https://github.com/jonheaven/treats): the same one-step shape, already implemented and tested, for a separate token ledger.
