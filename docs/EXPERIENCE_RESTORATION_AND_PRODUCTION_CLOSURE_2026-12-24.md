# VibeGraph — Generation I Experience Restoration & Production Closure (2026-12-24)

## 1. Preserved Checkpoints & Archives
- Pre-synchronization baseline: `7f078d601cb89e6f3d0417e786d8f591523c3e49`
- Gen I public sync commit: `e828d74e96af75409942d73b0156a70977702030` (Worker `2603ec82-186b-401e-a875-b7365e1a24cb`)
- Institutional visual & ContactDesk commit: `fcb7967e571160781682f4ec606f1149c0e44558` (Worker `8340555c-6f91-45a8-bd49-77dddce3070b`)
- RQL Desk commit: `4454ed580d82f762a493d1ba7ef3c6b82a546a6c` (Worker `416791e7-e6c5-4018-883a-b7943b26907b`, rollback `53b8e1df-eef8-4ce0-a986-66b105e25ee4`)
- Dedicated D1: `rql-vibegraph-prod-db` (`4c1d69b0-a16c-4fbc-96d5-bab5b1c9265e`)
- Prior archives preserved unchanged:
  - `VibeGraph_Gen1_Public_Website_Sync_Qualification.zip` (`SHA-256: 8daa4ffbf862440319ea7885732f30f2917c49fa954a6fb7a9a3e1ef70560fba`)
  - `VibeGraph_Gen1_Institutional_Visual_ContactDesk_Qualification.zip` (`SHA-256: d5ea67182195ef904b4da2e3477056397c1c824f10e5d89eb91d5c02aaf19ee0`)

## 2. Regressions Identified & Restored
- **Cinematic Entrance (`Preloader.tsx`):** Restored at top level in `App.tsx` (fresh home entry only; never replays on internal navigation). Preserves ~2.8s duration, centered `VibeGraph` wordmark, tagline (`The Blueprint Before the Prompt.`), supporting statement (`Structured intent. Governed execution. Evidence-backed completion.`), smooth slide-up exit, click-to-dismiss, explicit keyboard-accessible **Skip** button, `Escape` key handler, and instant dismissal for `prefers-reduced-motion: reduce`.
- **Dynamic Background Videos (`src/utils/bgVideo.ts`):** Restored non-repeating Cloudflare R2 compressed MP4 background video playback on `HomePage`, `DocsPage`, and `LegalPage`, paired with translucent Soft Ivory (`#F5F2EE`) readability veils preserving high-contrast Galaxy Black (`#050507`) typography.
- **Media Assets Verified (`9/9` HTTP `200 video/mp4`):**
  All 9 videos under `https://pub-836f02162e11491e8dc860b0e4f2bf6c.r2.dev/compressed/` verified intact (`171240-845081829_medium.mp4` through `229254_medium.mp4`). Zero original media deleted, overwritten, or replaced.

## 3. Production Security Status
- `dbBound`: `true` (`rql-vibegraph-prod-db`)
- `hmacConfigured`: `true` (`TELEMETRY_HMAC_SECRET` provisioned via CSPRNG stdin to `wrangler secret put`; never logged/printed/committed)
- `turnstileConfigured`: `false` (requires `TURNSTILE_SECRET_KEY` provisioning from Cloudflare Turnstile dashboard for a widget authorizing `vibegraph.rehanquantlab.com` — Worker intentionally fails closed until set)
- `emailProvider`: `none` (honest restricted-email disclosure active on ContactDesk confirmation)

## 4. Mandatory Distinctions
- **Schema-level expiry vs automated enforcement:** `rql-vibegraph-prod-db` contains `expires_at`, `legal_holds`, and `vibegraph_audit_events` columns, but automated destructive retention deletion is **not** activated without separate authorization.
- **Laboratory vs field performance:** Restored videos use `preload="metadata"`, muted autoplay, and looping. Field CWV/LCP/bandwidth metrics require post-launch monitoring.
- **Email configuration vs delivery:** `EMAIL_PROVIDER` remains `"none"` on `vibegraph`; unrestricted customer email delivery is not claimed.
