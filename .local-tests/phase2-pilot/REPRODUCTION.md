# VibeGraph Bounded Self-Governance Pilot — Reproduction Instructions

Run from the extracted archive root (`$0.00` expenditure):

1. **Archive Completeness & Checksum Gate**:
```powershell
node .local-tests\phase2-pilot\verify-pilot-archive.mjs
```

2. **Run Bounded Self-Governance Pilot**:
```powershell
node .local-tests\phase2-pilot\pilot-runner.mjs
```

3. **Run Isolated Sandbox App Tests**:
```powershell
node .local-tests\phase2-pilot\sandbox-app\test\ledger.test.mjs
```
