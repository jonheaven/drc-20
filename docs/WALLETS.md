# Wallet guide

What a DRC-20 wallet should do, in order of payoff. None of it needs a protocol change except the last section.

## 1. Show one balance

Show **overall** as the balance. Put "locked in transfer inscriptions" and "available" in a detail row. Users do not hold a mental model of "transferable". Tell them only when it matters: when available is below what they want to send.

## 2. Bundle the send (Option A)

One approval, three chained transactions: commit, reveal (to self), send. Rules:

- Use the **committed lock** for the reveal (a lock script that checks the hash of the inscription data). The classic lock leaves the `amt` of the transfer inscription editable by anyone who relays it.
- Build the three transactions from a single UTXO chain and broadcast them in order. The ancestor limit is 25; this uses three.
- If the reveal confirms and the send does not, the user holds a live transfer inscription. Surface it as a pending send, rebroadcast, and never present it as a new asset.
- Quote the total cost before the approval, as `quoteDRC20Transfer` already does for the reveal.

## 3. Read the lock before you send

Before building a send, read the sender's available balance **and** the transfer inscriptions held by the address. If available is lower than overall minus the wallet's own pending sends, someone else has inscribed to you. Name them and offer **Unlock**: send each stray transfer inscription to the sender's own address. That is a normal inscription send and unlocks the balance (`SC-003`).

## 4. Distrust a single source

DRC-20 balances should come from at least two independent indexers, compared per tick. On a mismatch, show the lower of the two as spendable and tell the user. A wallet that takes the first source that answers and only fills tickers it missed makes a wrong or stale source invisible. See [INDEXER-AGREEMENT.md](INDEXER-AGREEMENT.md#1-the-implementations-already-disagree).

## 5. Validate like the ledger, not like a form

The wallet's deploy and mint validators should match [spec.md §2 to §5](../spec.md): ticks of exactly 4 UTF-8 bytes, or 1–3, 5 or 6 bytes of `A–Z a–z 0–9 -` (v1.1), the number grammar in §4, bodies of at least 40 bytes, `p` exactly `drc-20`. Showing a user "success" for an operation the ledger ignores is the worst failure.

## 5b. Show lookalike ticks as lookalikes

The 4-byte namespace still allows any characters, so `DОG` (Cyrillic `О`) and `DOG` are two tokens, and `DOG ` with a trailing space is a third. When a tick is not plain ASCII, show it with a mark, show its code points on the token page, and never resolve a typed ticker to it silently. Rank search results by exact ASCII match first. An indexer that does not apply v1.1 may list 5- and 6-byte lookalikes too; treat those the same way.

## 6. Do not send to services that inscribe for you

A service that "inscribes to itself first then forwards" creates a transfer funded from the *service's* balance, not yours.

## 7. If `send` activates

Behind the activation height and an indexer capability check: build the one-output-plus-`OP_RETURN` transaction in [SST.md §5](SST.md#5-the-send-op-draft-wire-format), sign `vin[0]` with `SIGHASH_ALL`, spend a P2PKH input first. Fall back to Option A when the connected indexer does not report support. Never offer `send` when the indexer cannot confirm it will credit the recipient.
