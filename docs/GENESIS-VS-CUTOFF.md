# Genesis or a start block: why v1.1 counts all of history

> **Superseded on 12 Dec 2026.** thedoginalsexplorer.com activated the new lengths at block **6,495,900**, and v1.1 now follows that height so there is one ledger (spec §3.3, V1.1 D1). Operations below it are kept as a frozen **cursed** record (spec §3.4), which keeps the history this document argues for without putting it in the ledger. The argument below is kept as the record of the decision.

**Decision (D1):** the new tick lengths (1–3, 5 and 6 bytes, charset `A–Z a–z 0–9 -`) are valid **from the first inscription**. There is no activation height, recent or future.

This document makes the case in full, including the strongest case against it, so the decision can be checked on its merits. A rule is not right because an indexer shipped it, an AI suggested it or a maintainer wrote it down. It is right if it passes the tests in §2 better than the alternatives. Anyone proposing a start block should answer §4 and §5 first.

## 1. The question

Before v1.1, every indexer of record (wonky-dogeord and its ports) ignored deploys whose tick was not exactly 4 bytes. People inscribed them anyway: hundreds of tokens at 1–3, 5 and 6 bytes, with real mints and real holders. At least one public indexer already shows them as tokens.

v1.1 recognises those lengths. Should recognition start at:

| | Option | What happens to existing non-4-byte tokens |
|---|---|---|
| **G** | Genesis | All of them count, as inscribed, first deploy wins |
| **N** | Today's block, or a recent block | All of them are void. The first deploy at or after block N wins each tick |
| **F** | A block announced in advance | Same as N, after a waiting period |
| **T** | Genesis, minus tokens that look squatted (by holder count, premine share, …) | Some count, some do not |

## 2. The tests any start rule must pass

1. **No erasure.** It does not take a balance from anyone who holds one under a published indexer.
2. **No chosen winners.** The people deciding cannot know, or set, who ends up with each tick.
3. **One tick, one token.** No tick means two different tokens depending on which indexer you ask.
4. **Chain data only.** Every indexer can compute it from the blocks alone, with no list, judgement or threshold someone has to maintain.
5. **Consistent with DRC-20 as it is.** It applies the same rule the standard has always applied: first-come, first-served, by inscription order.
6. **Does not need trust in who said it.** It holds up whoever proposed it.

| Test | G: genesis | N: today / recent block | F: future block | T: genesis minus "squats" |
|---|---|---|---|---|
| 1. No erasure | **pass** | fails: every current holder loses the token | fails, after a delay | fails for whoever is cut |
| 2. No chosen winners | **pass**: nobody chose the past | fails: whoever is in the room with a bot wins block N+1 | partial: a public race, won by the best bot | fails: someone draws the line |
| 3. One tick, one token | **pass** (once indexers agree) | fails: see §3 | fails: see §3 | fails: indexers will draw the line differently |
| 4. Chain data only | **pass** | pass | pass | fails: thresholds are judgement, and wallets can split |
| 5. Same as DRC-20 today | **pass**: first come, first served | changes the rule for these lengths only | same as N | adds a merit test DRC-20 never had |
| 6. Holds whoever proposed it | **pass** | depends on who picked N | depends on who picked F | depends on who set the threshold |

Only genesis passes every test. The others fail at least two, and every one of them fails test 1.

## 3. The failure a start block creates that cannot be undone

A start block does not just leave old tokens out. It **makes a second token under the same tick**.

Take any tick that already has holders, say `PUPPY`. Under genesis, `PUPPY` is the token deployed first, and a later deploy of `PUPPY` is an ignored duplicate. Under a start block, the old `PUPPY` is void, so the first `PUPPY` deploy after block N is valid: a **new token, with a new supply and new holders**.

If one indexer counts from genesis and another from block N, the same tick is now two different assets. A buyer on one market and a seller on another trade different things under one name. Unlike most indexer bugs, this cannot be fixed later by either side changing its mind: the post-N token has holders by then, and any later agreement erases one set of them.

That is why the choice must be the same in every indexer, and why it has to be made **before** anyone redeploys an existing tick under a start-block rule.

## 4. The strongest case for a start block, answered

**"Those deploys were invalid when they were made. Counting them rewards people who broke the rules."**
They broke no rule. DRC-20 never had a written rule against these lengths. One indexer's code ignored them. The deploys were public, paid for in fees, and ordered on chain like every other inscription. Counting them changes nothing for anyone who held a 4-byte token (spec §3.3). What it does is recognise data that was always there.

**"Most of them are squats."**
Many are. Of the 5–6 byte ASCII tokens, 89% have one holder or none, 174 were fully minted by a single wallet, and two wallets deployed 160 ticks between them. Of the 1–3 byte ticks, 69% are single-wallet premines. That is the real cost of genesis, and this document does not dispute it.
But a start block does not remove squatting. It schedules a new round of it. DRC-20 is first-come, first-served, and the best 4-byte ticks went to bots in 2023 under the same rule. At block N the same tools fire again, and the ticks go to whoever runs them that day. The squatting stays. The only thing that changes is who wins, and the people who lose are the real holders of the ticks that had communities: `PUPPY` (1,323 holders), `SHIBA` (1,015), `DOGE1` (555), `XMARS` (432). About 4,300 holder slots in all.
Also, 64% of the 5–6 byte ticks are still open to mint. Anyone can mint them today, so most "squatted" names are not locked up at all.

**"Bitcoin did it with a start block. BRC-20 5-byte tickers only count from block 837,090."**
True. It worked there because when the block was set, no indexer showed any 5-byte balance, so nobody lost anything. The 5-byte rule also brought a new mechanism (self-mint), which needs a start block, as any rule that moves balances does ([CHANGE-RULES.md](CHANGE-RULES.md), kind A).
Dogecoin is not in that position. Non-4-byte DRC-20 balances are already shown by a public indexer, and people already hold them.
Bitcoin's other precedent points the other way. Ordinals once called some inscriptions "cursed" because the early rules did not recognise them. They were not erased. They were recognised and given their own (negative) numbers, and later new inscriptions of that kind stopped being cursed at all. History was kept and labelled.

**"Bitcoin activates changes at a block height. That's the proper way."**
Bitcoin consensus changes use activation heights because they make *future* blocks invalid that would have been valid. Applying them to the past would invalidate blocks already mined. An activation height exists to **protect what already happened**. Here, a start block is the thing that would erase what already happened. v1.1 makes no past inscription invalid. It only recognises past inscriptions every indexer ignored, which is exactly the kind of change that can be safe from genesis (kind B).

**"Nobody formally set a start height, so genesis is just someone's choice."**
So is every block N. A start block is a block somebody picked, and whoever picks it picks the winners. Genesis is the one start that favours no one taking part in the decision. It is also how DRC-20 itself works: no one set a formal start height for 4-byte DRC-20 either. It counts from the first deploy.

**"Announce a future block so the race is fair."**
That still erases every current holder, and the race is still won by the best bot. It was also rejected for this release: a change announced now and active weeks later is a change nobody can rely on in the meantime.

**"Count history, but drop the obvious squats."**
Any threshold (holders, premine share, activity) is a judgement that two indexers will implement differently. It can be gamed by splitting a premine across wallets, and it needs someone to own the list. It fails tests 2, 3, 4 and 6.

## 5. What a start-block proposal must answer

If you still want a start block, the proposal must say:

1. Which block, who picked it, and why that block rather than one before or after it.
2. What happens to every holder of a tick that has holders today. Name the number.
3. What happens when a tick that exists today is redeployed after the block: which token do markets list, and what does an indexer that counts from genesis show (§3)?
4. Why the same reasoning does not void every 4-byte DRC-20 tick deployed by a bot in 2023.
5. How it passes [CHANGE-RULES.md](CHANGE-RULES.md). Voiding tokens a public indexer shows is a reinterpretation (kind C).

A proposal that cannot answer all five does not get merged.

## 6. What genesis does about the real concern

Squatting is a real problem. v1.1 addresses the parts that can be addressed with chain data alone:

- **Lookalikes are blocked over all history.** Non-4-byte ticks are `A–Z a–z 0–9 -` only. No Cyrillic `о` in `DOGI`, no Kelvin sign `K`, no invisible characters. A 4-byte tick and a tick of another length are never the same token, even when they lowercase alike (spec §3.2).
- **Markets should label, not erase.** Show the deploy height, and a **"deployed before v1.1"** badge on tokens of the new lengths deployed before v1.1 was published. Show holder count and the share minted by the deployer. Buyers see where a token came from, and nobody's balance changes.
- **No 4-byte token changes.** No balance, holder or transfer inscription of any existing 4-byte token moves (`"ledger":"v1"` vectors).

## 7. Summary

A start block does not remove squatting. It erases real holders, lets whoever picks the block pick the winners, and, if any indexer disagrees, turns one tick into two tokens permanently. Genesis keeps every holder, favours no one in the room, uses the same first-come rule DRC-20 has always used, and leaves the real abuse (lookalikes) blocked. **v1.1 counts from genesis.**
