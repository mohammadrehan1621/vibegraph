# Final Public Release Execution Plan (Post-R1 Approval)

1. Founder approves target version (`0.3.2`) and release scope manifest.
2. Create a clean release-candidate branch from `origin/master` (`0e0d0c52e7a5a5521d920a5a17e674121146ce45`).
3. Apply only the approved distributable source, documentation, and version updates (never push private archive history).
4. Run locked `npm ci`, `npm run build`, `npm pack`, and live 59-tool MCP lifecycle qualification against the packaged tarball.
5. Upon explicit founder publication authorization, fast-forward `origin/master` and dispatch the OIDC trusted publishing workflow.
6. Synchronize website and installed plugin runtime separately, then formally transition Generation I to maintenance-only.
