# Epistemic Governance — Problem Definition

## 1. Core Problem Statement
In AI-assisted and human-supervised engineering workflows, **execution success** (a script exiting `0`), **cryptographic authenticity** (a valid signature over a state digest), and **justified conclusion** (a claim strictly bounded by the actual evidence) are distinct properties.

Recovered VibeGraph historical cases demonstrate a recurring pattern: **claims that are broader than, or mismatched to, the evidence that actually exists**, even when individual tools and checks execute cleanly.

## 2. What Existing Mechanisms Catch vs. Miss
- **Caught by existing Phase 4–5 mechanisms:** Missing files, failing test exit codes, hash mismatches on static local closures (`scopedDigest`), unauthorized/tampered signatures, and malformed contract schemas.
- **Not automatically caught by existing mechanisms:**
  - Simulated timings or synthetic models presented as actual runtime performance (Stage 5.6 MA).
  - Incorrectly shaped adapter inputs returning truthy objects or `undefined === undefined` equality (Stage 5.6 MB/MC).
  - Hardcoded oracle assertions (`omissionDetected = true`) passing structurally while lacking independent verification (Stage 5.6 MD).
  - Claims of clean-worktree provenance when the working tree actually had untracked/modified files (`P5I-Q03`).
