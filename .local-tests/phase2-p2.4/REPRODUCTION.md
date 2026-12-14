# VibeGraph Phase Two P2.4 — Portable Reproduction Instructions (v1.1)

Extract `vibegraph-phase02-p2.4-multiturn-discovery-v1.1.zip` (or `v1.1` closure archive) to a clean directory and run from the extracted root (`$0.00` expenditure):

1. **Archive Completeness & Checksum Gate**:
```powershell
node .local-tests\phase2-p2.4\verify-p2.4-archive.mjs
```

2. **P2.4 Verification Suites (`34` checks)**:
```powershell
node .local-tests\phase2-p2.4\test-p2.4-contradiction-engine.mjs
node .local-tests\phase2-p2.4\test-p2.4-providers-and-colab.mjs
node .local-tests\phase2-p2.4\test-p2.4-scenarios-a-j.mjs
node .local-tests\phase2-p2.4\test-p2.4-integrity-closure.mjs
```

3. **All 22 Historical Suites (`124` checks) + Real Colab Ingestion**:
- Run all 10 `test-cycle02-*.mjs` scripts in `.local-tests/intent-compiler-cycle02/` (`61` checks)
- Run all 4 `test-p2.1-*.mjs` scripts in `.local-tests/phase2-p2.1/` (`29` checks)
- Run all 4 `test-p2.2-*.mjs` scripts in `.local-tests/phase2-p2.2/` (`17` checks)
- Run all 4 `test-p2.3-*.mjs` scripts + `ingest-colab-real.mjs` in `.local-tests/phase2-p2.3/` (`17` checks + Colab replay)
