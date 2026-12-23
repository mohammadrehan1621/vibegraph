# VibeGraph — Practical Adoption Readiness

*(No sibling repositories were accessed or modified during this consolidation.)*

## Candidate RQL Applications
- **ANOMESHDB:** Optional CI/review checks binding benchmark claims to actual hardware, dataset, and non-simulated execution logs.
- **RQLSecurity:** Optional checks ensuring security-audit claims match exact commit SHAs, clean worktree state, and hash-verified scan outputs.
- **RQL Commercial Desktop Technologies:** Optional release-readiness checklists confirming version parity, installer hashes, and clean build provenance.

## Adoption Criteria & Overhead
- Adopt only as **lightweight, optional CI/review conventions** (`LIGHTWEIGHT_REVIEW_CONVENTION: RECOMMENDED_OPTIONAL`).
- Overhead is low for mechanical checks (hashes, exit codes, `git status --porcelain`), with no new production governance subsystem required.
