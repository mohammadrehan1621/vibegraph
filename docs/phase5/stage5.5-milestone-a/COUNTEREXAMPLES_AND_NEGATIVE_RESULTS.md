# Counterexamples and Negative Results

1. **Separate processes ≠ independent authority (`EXP-B`):** Two separate Node.js processes running identical `enforcement.js` code on identical host OS share the same bugs and trust boundary.
2. **Majority voting fails under conflict (`EXP-D`):** Two permissive evaluators returning `PASS` cannot override one strict evaluator returning `INCOMPLETE`.
3. **Infinite verifier regress (`EXP-F`):** "Who verifies the verifier?" cannot terminate purely in software; explicit external trust anchors are unavoidable.
