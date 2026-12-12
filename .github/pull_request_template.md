## What changes

<!-- One paragraph. Link the spec section. -->

## Change rules ([docs/CHANGE-RULES.md](../docs/CHANGE-RULES.md))

Kind: A (ignorable addition) / B (namespace-disjoint) / C (reinterpretation)

- [ ] Kind stated and proven (kind B: a `"ledger": "v1"` vector, no key collisions, digest on v1 keys unchanged)
- [ ] Vectors fail on the old reference and pass on the new; `npm test` passes
- [ ] Mainnet numbers: tokens, balances and holders that change; digest before and after
- [ ] No indexer artifacts encoded as rules
- [ ] New names are spoof-resistant (lookalikes, invisible characters)
- [ ] Dogecoin facts respected (scriptSig not signed, no Taproot, 80-byte OP_RETURN data, 1-minute blocks)
- [ ] BRC-20 cited by its text, differences stated
- [ ] Lock-then-sell PSBT still works
- [ ] One behaviour, not one per code path
- [ ] Checked against a second indexer
