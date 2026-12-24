-- VibeGraph — Generation I Public Website ContactDesk Production Schema
-- Dedicated isolated D1 database: rql-vibegraph-prod-db (binding: VIBEGRAPH_DB)
-- Schema-aligned with rql-institutional-db and rql-studio-prod-db for unified RQL Desk visibility.

PRAGMA foreign_keys = ON;

CREATE TABLE IF NOT EXISTS inquiries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  reference_id TEXT NOT NULL UNIQUE,
  idempotency_key TEXT NOT NULL UNIQUE,
  source_domain TEXT NOT NULL DEFAULT 'vibegraph.rehanquantlab.com',
  categories_json TEXT NOT NULL,
  custom_inquiry TEXT,
  areas_json TEXT NOT NULL,
  custom_area TEXT,
  help_choices_json TEXT NOT NULL,
  custom_help TEXT,
  name TEXT NOT NULL,
  email TEXT NOT NULL,
  email_normalized TEXT NOT NULL,
  organisation TEXT,
  message TEXT,
  privacy_notice_version TEXT NOT NULL,
  consent_timestamp TEXT NOT NULL,
  ack_status TEXT NOT NULL DEFAULT 'pending',
  ack_provider TEXT,
  ack_message_id TEXT,
  ack_error TEXT,
  notify_status TEXT NOT NULL DEFAULT 'pending',
  notify_error TEXT,
  retention_class TEXT NOT NULL DEFAULT 'standard_inquiry',
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  deleted_at TEXT
);

CREATE TABLE IF NOT EXISTS consent_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  subject_email_hash TEXT NOT NULL,
  event_type TEXT NOT NULL,
  scope TEXT NOT NULL,
  privacy_notice_version TEXT,
  reference_id TEXT,
  metadata_json TEXT,
  created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS rate_limits (
  bucket_key TEXT PRIMARY KEY,
  count INTEGER NOT NULL DEFAULT 1,
  window_start_ms INTEGER NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS security_events (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  event_type TEXT NOT NULL,
  route TEXT NOT NULL,
  severity TEXT NOT NULL,
  ip_hash TEXT NOT NULL,
  reason_code TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS legal_holds (
  hold_id TEXT PRIMARY KEY,
  target_table TEXT NOT NULL,
  target_ref TEXT NOT NULL,
  reason_code TEXT NOT NULL,
  authorized_by TEXT NOT NULL,
  review_due_at TEXT NOT NULL,
  active INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL,
  released_at TEXT
);

CREATE TABLE IF NOT EXISTS desk_inquiry_meta (
  reference_id TEXT PRIMARY KEY,
  status TEXT NOT NULL DEFAULT 'new',
  priority TEXT NOT NULL DEFAULT 'normal',
  assigned_to TEXT,
  follow_up_at TEXT,
  internal_note TEXT,
  updated_by TEXT NOT NULL,
  updated_at TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  FOREIGN KEY (reference_id) REFERENCES inquiries(reference_id) ON DELETE CASCADE
);

-- VibeGraph-specific structured audit log (180-day self-retention; zero PII / raw IPs / message bodies)
CREATE TABLE IF NOT EXISTS vibegraph_audit_events (
  audit_id TEXT PRIMARY KEY,
  reference_id TEXT NOT NULL,
  actor TEXT NOT NULL,
  action TEXT NOT NULL,
  from_state TEXT,
  to_state TEXT,
  outcome TEXT NOT NULL,
  detail_code TEXT,
  created_at TEXT NOT NULL,
  expires_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_vg_inquiries_created ON inquiries(created_at);
CREATE INDEX IF NOT EXISTS idx_vg_inquiries_ref ON inquiries(reference_id);
CREATE INDEX IF NOT EXISTS idx_vg_audit_ref ON vibegraph_audit_events(reference_id);
CREATE INDEX IF NOT EXISTS idx_vg_audit_expires ON vibegraph_audit_events(expires_at);
CREATE INDEX IF NOT EXISTS idx_vg_sec_expires ON security_events(expires_at);
