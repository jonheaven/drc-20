# Conformance

## What an indexer must pass

1. `npm test` shows the reference passing `vectors/conformance.json`. An independent implementation passes the **same file**: parse vectors (`parse`), send-data vectors (`sendParse`, only if it implements the DRAFT send op), and scenarios (`scenarios`).
2. On mainnet, its state digest equals the published digest at the published heights ([docs/INDEXER-AGREEMENT.md](docs/INDEXER-AGREEMENT.md#3-compare-ledgers-with-one-hash)). No checkpoint file exists yet; the dogex `drc20-archive` lane has not finished indexing.

## Vector format

- `parse[]`: `{ id, contentType, body | bodyHex, expect }`. `expect` is the parsed operation or `null`.
- `sendParse[]`: `{ id, data, expect }` for the send data (`{"p":"drc-20","op":"send",…}`).
- `scenarios[].ledger`: `"v1"` runs the strict 4-byte tick rule; absent means v1.1.
- `scenarios[].steps[]`:
  - `new`: a new inscription lands in an output of its reveal. `body` goes through the parser; `op` skips it. `to` is the holder. Expected `ok`, `err`, `live`.
  - `move`: the first move of a transfer inscription. `to: null` means the sat went to the fee.
  - `send`: DRAFT single-step send with `from` and `to` already resolved.
  - `scenarios[].check`: balances as `[overall, transferable]` raw integers, `minted`, holder counts, token count.

## How the vectors were made

By hand from the rules, then run against `reference/drc20.mjs`. Writing them first caught one reference bug (a UTF-8 decoder that silently dropped a byte-order mark). They are not generated from the reference, and they are not yet cross-checked against wonky-dogeord or dogex output on real blocks. **That cross-check is the most valuable next step**: dump dogex's `drc20-archive` receipts for a range of mainnet blocks and replay them through the reference.

## Known gaps

- Transaction parsing (envelope extraction, sat flow, offset-0 rule) is not in the reference. It is in dogex `wonky_inscription.rs` and `sidelane/satflow.rs`, with tests.
- No vector covers PUSHDATA2/4 envelope quirks or multi-transaction chains.
- JSON parser differences against serde_json (lone surrogates, f64 overflow, nesting depth, duplicate keys) are covered by `P-017` to `P-025`. They were checked against serde_json 1.x itself, not only against the reference.
- The reference lowercases ticks with the JavaScript rules; Rust's differ for a few Unicode characters. This only matters in the 4-byte namespace: v1.1 ticks are ASCII. Use ASCII ticks until a vector pins it down.
