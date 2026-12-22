# Historical Comparative Evidence Register

## 1. Preserved Stage 5.3 Observations

From the accepted Stage 5.3 adaptive verification planning campaign:
- **Baseline verification obligations:** `37`
- **Selected obligations:** `18`
- **Preserved obligations:** `19`
- **Recorded missed obligations (within qualified fixtures):** `0`

> **Interpretation Constraint:** Obligation-count reductions (`37 → 18`) do **not** by themselves establish runtime savings, computational savings, financial savings, or general superiority.

## 2. Reproducibility Classification

| Historical Record | Source Stage | Reproducible Locally? | Requires New Comparative Experiment? |
| :--- | :---: | :---: | :---: |
| Obligation counts (`37 / 18 / 19 / 0`) | Stage 5.3 | Yes (via Stage 5.3 compatibility fixtures) | Yes — to measure wall-clock, CPU, memory, and overhead vs. Baselines A–C |
| Scoped evidence invalidation/preservation | Stage 5.1 | Yes (`enforcement.js`) | Yes — vs. conventional full verification |
| Advisory dependency impact graph | Stage 5.2 | Yes | Yes — to quantify planning overhead vs. benefit |
| Persistent operation continuity & non-replay | Stage 5.4 | Yes (`FR54-Q01`–`FR54-Q04`) | Yes — to measure recovery latency and storage overhead |
| Independent authority functional checks | Phase 4.5 / Stage 5.5 | Yes (`test-stage4.5-authority.mjs`) | Yes — to evaluate overhead and necessity vs. Baseline A |
| AI tool-call & token consumption | Prior sessions | **No** (no controlled telemetry) | Yes — requires dedicated controlled AI-assisted experiment protocol |
