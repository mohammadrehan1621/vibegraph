# ADR: VibeGraph ContactDesk Storage & RQL Desk Bridge

**Date:** 2026-12-24  
**Decision:** Option B — Dedicated Free-Tier D1 Database (`rql-vibegraph-prod-db`, binding `VIBEGRAPH_DB`)  
**Status:** Implemented & Qualified Pending Founder Acceptance

## Context
Before provisioning storage, we inspected existing Cloudflare D1 inventory (`npx wrangler d1 list`):
- `rql-institutional-db` (`f6057784-aeb5-4a15-a2a4-8fc7540068bb`) — 221 KB
- `rql-studio-prod-db` (`137f0f82-0f6e-49db-bee0-3eccd242dbe7`) — 77 KB
- `rql-studio-staging-db` (`f1027e7e-d36d-401e-bd8a-297c6febacea`) — 77 KB
- `rql-press-db` (`7fe6e859-c57e-4c52-b1df-a281f16b5279`) — 28 KB

Total usage was `4/10` Free-tier D1 databases and `~405 KB` out of `5 GB`.

## Decision
Provision **`rql-vibegraph-prod-db`** (`4c1d69b0-a16c-4fbc-96d5-bab5b1c9265e`, region APAC) with binding `VIBEGRAPH_DB`:
1. Mirrors the exact physical-isolation pattern already accepted for RQL Studio 2.0 (`DB` = Institutional, `STUDIO_DB` = Studio, `VIBEGRAPH_DB` = VibeGraph).
2. Uses prefix `RQL-VG-YYYYMMDD-XXXXXXXX` for deterministic reference routing inside `rql-communication-centre` (`desk.rehanquantlab.com`).
3. Guarantees zero cross-domain table mutation between Institutional, Studio, and VibeGraph inquiries.
4. Remains at \$0 expenditure (`5/10` Free-tier D1 databases remaining).

## Email & Retention Boundaries
- Outbound email dispatch remains fail-closed / restricted under `EMAIL_PROVIDER` configuration and `rql-email-relay` allowlist; the frontend honestly discloses when external email acknowledgment is restricted.
- Inquiry retention (`standard_inquiry`), consent events, legal holds, and 180-day `vibegraph_audit_events` mirror the accepted `rql-retention-policy-v1` schema.
- Confidential security vulnerability reports are routed to a dedicated protected security reporting pathway (`security@rehanquantlab.com` / `/.well-known/security.txt` disclosure guidance) rather than stored inside ordinary public ContactDesk inquiries.
