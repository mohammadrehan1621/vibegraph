# VibeGraph — Phase 6: Consolidated Qualifications (26 Total, Verbatim)

## Milestone A (`EG-A-Q01`–`EG-A-Q04`)
- **EG-A-Q01:** Historical case selection is limited to five retrospective VibeGraph cases.
- **EG-A-Q02:** Proposed lightweight remedies have not yet been experimentally qualified.
- **EG-A-Q03:** Preliminary literature references do not constitute a comprehensive scientific literature review.
- **EG-A-Q04:** General effectiveness, architectural sufficiency and scientific originality remain unestablished.

## Milestone B — Original (`EG-B-Q01`–`EG-B-Q04`)
- **EG-B-Q01 (Fixture reconstruction boundary):** Fixtures `FX-01`–`FX-05` are structured reconstructions of historical failure patterns, not re-executions of the original historical commits.
- **EG-B-Q02 (Small controlled set):** `12` fixtures (`8` unsupported, `4` correctly bounded) are insufficient to estimate general false-positive/false-negative rates across arbitrary engineering projects.
- **EG-B-Q03 (Self-contained rule alignment):** Baseline C assertions reflect the specific classes of defects observed in Phase 5–6; novel failure modes outside these rules remain undetected until observed.
- **EG-B-Q04 (No production integration):** No MCP tool or production governance subsystem was modified or added.

## Milestone B — Targeted (`EG-BT-Q01`–`EG-BT-Q08`)
- **EG-BT-Q01:** Independently specified fixtures are **not** a blinded or protected holdout set.
- **EG-BT-Q02:** Zero production integration performed; real-world false-positive rates remain unestablished.
- **EG-BT-Q03 — Digest correspondence boundary:** The targeted harness establishes scoped digest format validation and records an actual scoped digest observation. Independent expected-digest correspondence and rejection of arbitrary well-formed incorrect digests remain unestablished.
- **EG-BT-Q04 — Experimental coverage boundary:** Actual adaptive decision-to-execution correspondence and dynamic oracle qualification are not established by the targeted harness.
- **EG-BT-Q05 — Findings correspondence boundary:** The targeted findings reconciliation reassigns several original EG-B-IR identifiers. Preserve both historical records unchanged and provide a documentary correspondence mapping to the original findings.
- **EG-BT-Q06 — Execution provenance boundary:** Clean Git status is observed before additional subprocess files are created. Continuous clean-worktree provenance throughout execution remains unestablished.
- **EG-BT-Q07 — Independent reproducibility boundary:** Archive integrity and research harness inspection are independently established. Complete independent runtime reproduction of the targeted experiment remains unestablished because the required compiled production module is absent from the review archive.
- **EG-BT-Q08 — Git provenance boundary:** Protocol chronology, committed production preservation and private remote operations remain supported by agent-executed records rather than independently reproduced Git operations.

## Milestone C (`EG-C-Q01`–`EG-C-Q10`)
- **EG-C-Q01 (Single-repo scope):** Observations were collected exclusively from VibeGraph read-only artifacts. Sibling repositories (`ANOMESHDB`, `RQLSecurity`, commercial desktop apps) were not accessed or modified.
- **EG-C-Q02 (Small observational sample):** `5` real read-only cases are insufficient to estimate general cross-project false-positive or false-negative rates.
- **EG-C-Q03 (Retrospective / visible cases):** Cases are researcher-visible and not blinded holdouts.
- **EG-C-Q04 (No production integration):** No MCP tool, production governance module, or sibling repository was modified.
- **EG-C-Q05 — Independent oracle boundary:** Expected outcomes for PC-04 and PC-05 are derived from the same expressions used by Method B. Independent outcome qualification is therefore not established for these cases.
- **EG-C-Q06 — Baseline fidelity boundary:** Method A is a simplified exit-code, existence and parsing proxy. Actual production governance comparative effectiveness remains unestablished.
- **EG-C-Q07 — Tag identity boundary:** The experimental tag-count assertion establishes the number of matching tags, not exact tag identities, object integrity or target checkpoint correspondence.
- **EG-C-Q08 — Performance boundary:** The reported elapsed time measures the combined observation process. Incremental assertion overhead and production performance remain unestablished.
- **EG-C-Q09 — Interpretation boundary:** Package version inequality does not independently establish a software defect. The observation establishes only that the stated equality claim is false.
- **EG-C-Q10 — Reproducibility and provenance boundary:** Original repository operations, protocol chronology, production preservation and private remote synchronization remain agent-executed evidence rather than independently reproduced operations.
