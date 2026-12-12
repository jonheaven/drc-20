# For Danny and thedoginalsexplorer

Hi Danny. Thanks for publishing your DRC-20 rules and the 1–6 byte replay. It's the first time another indexer has written its rules down, which is what makes this conversation possible. Here's where we landed, in plain words, followed by a section for your agent.

## The short version

1. **We agree with you: count history.** Tokens deployed with 1–3, 5 or 6 byte tickers before today count, from the first block. We also argued it the other way, with a cutoff block. Your own data decided it (below).
2. **One change we'd ask you to make:** for tickers that are **not 4 bytes**, allow only `A–Z a–z 0–9 -`. That's BRC-20's 6-byte rule, and it keeps out fake tickers like `DOGI` written with a Cyrillic `о`.
3. **Keep every 4-byte ticker as it was.** That includes the ones with `|` in them, which your current version drops.

If you make change 2 and keep the `|` tickers, our two indexers agree on which tickers exist. That means one `PUPPY`, not two, which is what holders need.

## Why keep history: your numbers

From `thedoginalsexplorer.com/v1/drc20/tokens` on 12 Dec 2026. These are the 510 ASCII tickers of 5 or 6 bytes, the ones people are actually arguing about.

| | Tokens |
| --- | ---: |
| One holder or none | 454 (89%) |
| Fully minted to a single wallet | 174 (34%) |
| Still open: anyone can mint them | 327 (64%) |
| 20 or more holders | 19 |

- **There are real communities.** PUPPY has 1,323 holders and 190,103 mints. SHIBA has 1,015 holders and is fully minted. DOGE1 has 555 holders, XMARS 432. A cutoff block would wipe all of them out.
- **There is squatting.** Of the 444 deployers we could look up, two wallets deployed 160 tickers (country names, exchange names). But two thirds of those tickers are still open to public mint, so the deployer owns nothing. The rest are dead names, like thousands of dead 4-letter ones.
- **A cutoff block picked today goes to whoever is online today.** History is the only start date nobody chose.
- **If a start block is on the table:** please read [GENESIS-VS-CUTOFF.md](GENESIS-VS-CUTOFF.md) before switching. The key risk is §3: if one indexer counts from genesis and another from a start block, every tick redeployed after that block becomes two different tokens, and that cannot be undone once the new one has holders. Whatever we choose, we should choose it together before anyone redeploys.

`npm run report` in this repo re-runs these numbers from your API (`-- --deployers` adds the deployer lookup). Counts move a little as new deploys land.

## Why the character rule: also your numbers

Among the 100 most-held 5-byte and 6-byte tickers on your index, more than half use characters outside `A–Z a–z 0–9 -`. Many of them copy a big 4-letter ticker:

| Looks like | Actually is |
| --- | --- |
| `DOGI` | `D` + Cyrillic `о` + `GI`, Greek `ο`, Armenian `օ`, fullwidth `ｏ` |
| `DOGE`, `PEPE`, `ELON` | a Cyrillic `е` or `о` in place of the Latin one |
| `DJT` | `D` + zero-width space + `JT` (6 bytes) |
| `BTC` | `BTC` + braille blank (6 bytes) |

With 4 bytes, none of these could exist: `DOGI` uses all 4 bytes, so any fake version is longer. Opening 5 and 6 bytes to any character opens the door. A buyer searching `DOGI` on a market can't tell the difference. With the rule, they aren't tokens.

The rule has a cost, and we'd rather say it up front: 623 tokens on your index are not ASCII, about 1,074 holder slots in all. Four have 20 or more holders: `㍿` (220), `ðOGI` (62), `DOG€` (21) and `$AK47` (20). We weighed that against leaving every big 4-letter ticker open to fakes and chose the rule. The full reasoning is in [V1.1.md §4](V1.1.md#4-decisions).

## The other differences (smaller, but they touch 4-byte balances)

Our rules come from the original indexer, wonky-dogeord. Reading your SPEC.md, these rows differ. None of them is about the new tickers. We'd like to settle them together by replaying the same blocks with both rule sets and comparing one hash.

| Case | wonky-dogeord / this repo | Your SPEC.md |
| --- | --- | --- |
| Amount like `" 5"` or `"5."` | not valid | valid (trimmed / trailing dot allowed) |
| Amount like `"1_000"` | valid (1000) | not valid |
| `lim` or `dec` written as a number | the whole inscription is ignored | treated as missing (defaults) |
| Inscription split across several transactions | never an operation | an operation |
| Reveal lands in an output with no address | still counts | lost |
| 4-byte ticker containing `\|` | a token | dropped |

## For your agent

Point it at this repository and tell it to start with [AGENTS.md](../AGENTS.md).

1. **The rule:** `spec.md` §3. The executable version is `reference/drc20.mjs`, functions `tickError` and `tickKey`. In Rust terms:
   ```rust
   fn tick_ok(tick: &str) -> bool {
       let n = tick.len(); // UTF-8 bytes, no trimming
       n == 4 || ((1..=6).contains(&n) && tick.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-'))
   }
   ```
   Refuse with `InvalidTickChar` when the length is fine but a character isn't. A refused deploy reserves nothing.
2. **Your `|` key separator:** keep 4-byte ticks containing `|` by escaping them in the storage key (or keying on hex of the lowercased bytes), rather than refusing them. It's a storage detail, not a protocol rule.
3. **Your canonical key needs the length class.** The Kelvin sign `K` (U+212A, 3 bytes) lowercases to ASCII `k`. So the 4-byte tick `Ka` and the 2-byte tick `KA` both canonicalise to `KA` today, and whichever was deployed first would erase the other, including a v1 token. Keep 4-byte ticks and other lengths in separate key spaces (prefix the length, or a separate tree). Vector `SC-010`.
4. **JSON edge cases:** if your parser is serde_json with default settings you already match. Otherwise see spec §2 item 4 (vectors `P-017` to `P-025`).
5. **Tests:** `npm test` runs `vectors/conformance.json`. Scenarios `SC-008` to `SC-011` cover the ticker rule, including real lookalike tickers from mainnet. Porting them to your `drc20_*` tests is the quickest check.
6. **After the change:** re-run your replay. Expected effect: about 475 non-ASCII 5–6 byte tickers and 148 non-ASCII 1–3 byte tickers stop being tokens. Every ASCII ticker and every 4-byte balance stays as it is.
7. **Before any further rule change:** [docs/CHANGE-RULES.md](CHANGE-RULES.md) has the checklist we hold ourselves to as well.

## What we're asking

- Adopt the character rule for non-4-byte tickers.
- Keep 4-byte tickers with `|`.
- Replay the 4-byte differences above with us and publish the state hash every 10,000 blocks, so wallets can check that we agree ([INDEXER-AGREEMENT.md §3](INDEXER-AGREEMENT.md#3-compare-ledgers-with-one-hash)).

Open an issue or a pull request here with anything you think we got wrong. If your data shows a case we missed, we'll change the spec.
