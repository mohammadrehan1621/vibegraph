# Practical Governance Demonstration Report (v1.6)

1. Registered `conv-p25-v16-demo` / `sess-p25-v16-demo` (`contract-textnorm-rev1`, Revision `1`).
2. Verified unimplemented stub failed `acceptance-rev1.test.mjs` (`EXIT=1`).
3. Received genuine founder authorization for Revision 1; implemented `normalizeText(input)`; passed `acceptance-rev1.test.mjs` (`3/3`, `EXIT=0`).
4. Recalibrated to Revision 2 (`phase: STALE`, `contractValid: false`, `revision: 2`); verified `acceptance-rev2.test.mjs` failed (`EXIT=1`).
5. Received genuine founder reauthorization for Revision 2 (`contract-textnorm-rev2`); implemented horizontal whitespace collapsing; passed `acceptance-rev1.test.mjs` (`3/3`) and `acceptance-rev2.test.mjs` (`2/2`).
