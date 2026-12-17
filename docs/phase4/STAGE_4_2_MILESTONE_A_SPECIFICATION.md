# VibeGraph — Phase 4, Stage 4.2 Milestone A: Verification Coverage Specification

Copyright © 2026 Mohammad Rehan, trading as Rehan Quant Lab.
SPDX-License-Identifier: AGPL-3.0-only
Baseline: `323e3dbac002ac0148484f479283b568d3d0fb2e` (`vibegraph-phase4.1-bounded-accepted-v1`)

## 1. Formal Coverage Model
- Mandatory verification obligations are defined as `(requirementId, category)` pairs.
- A mandatory obligation is covered only when a passing execution receipt exists for the active `revision`, `requirementId`/`conditionId`, and declared `category`.
- Coverage is complete only when **zero** mandatory obligations remain uncovered (percentage is diagnostic only; an empty/undefined mandatory declaration must not silently pass).

## 2. Proposed Milestone B Source Inventory
- `src/governance/verification-coverage.mjs` (new deterministic evaluator)
- `src/governance/test-stage4.2-coverage.mjs` (controlled positive/negative/stale/duplicate/empty fixture suite)
