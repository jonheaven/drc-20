# Announcement thread (draft)

Eight posts, each under 280 characters (a link counts as 23 on X). Edit freely. Nothing here claims any indexer has agreed; keep it that way until one does.

**1/8** (233 chars)

DRC-20 is the original token standard on Dogecoin. Sending it still takes two on-chain steps, and a stranger can lock part of your balance. Holders deserve a plain one-step send. Here is a proposal, and what we need from indexers. 🧵

**2/8** (212 chars)

Today: inscribe a "transfer", then move that inscription. Two transactions. If the second never lands, you are stuck holding a live inscription. Wallets can hide the two steps, but it is still two steps on chain.

**3/8** (203 chars)

The proposal: one normal payment carrying one OP_RETURN:
{"p":"drc-20","op":"send","tick":"dogi","amt":"100"}
The sender signs it like any Doge payment. The next output is the recipient. One transaction.

**4/8** (222 chars)

What does not change: every balance, every token, every listing. Inscribe-transfer keeps working. Nobody is migrated or wrapped. An indexer that does not know the new op just ignores it. It falls behind, it does not break.

**5/8** (252 chars)

What it needs: the indexers people rely on (Doggy Market, The Doginals Explorer, Dogesoft, dogex and others) agreeing to read one new op from the same block height. 30+ days notice, with balance digests published before and after so everyone can check.

**6/8** (220 chars)

Why agree together: if one market does not read the new op, a holder who sent tokens could still look like they own them there. That risk only exists if we do not coordinate. So the ask is simple: same rule, same height.

**7/8** (151 chars)

This is not about replacing Dunes. New tokens should launch on Dunes. This is backwards compatibility, so the original DRC-20 holders are not stranded.

**8/8** (215 chars)

Spec, reference code and test vectors are open: https://github.com/jonheaven/drc-20
Doggy Market: would you apply it from an agreed height? Holders: if you want one-step sends, say so, and tell the indexers you use.

---

Before posting, check that the three claims still hold: the repository is public, `npm test` passes, and no indexer has been named as agreeing to anything. If an operator replies yes, say so by name and only then.
