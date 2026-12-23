# Practical Claim-Evidence Comparative Analysis — Phase 6, Milestone C

## Real Artifact Observations (`5` Read-Only VibeGraph Cases)
- **Method A** (exit code / existence / basic parse): `3/5` correct.
- **Method B** (+ lightweight claim-specific assertions): `5/5` correct.
- **Total observation elapsed time:** `201.9277 ms`.

### Key Observed Cases
- **`PC-04-WORKTREE-CLEAN-CLAIM`:** Method A accepted because `git status` exited `0`; Method B correctly rejected the false "completely clean" claim because the working tree had uncommitted/dirty entries.
- **`PC-05-MCP-VERSION-MATCH`:** Method A accepted because both `package.json` files existed and parsed; Method B checked exact equality between root and `mcp-server` version strings.
- **`PC-01`–`PC-03`:** Both methods accepted the genuinely supported tag count (`17`) and archive SHA-256 matches (`0` false positives).

*(External sibling repositories were not accessed; results apply strictly to these 5 VibeGraph read-only observations.)*
