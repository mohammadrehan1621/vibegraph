/**
 * VibeGraph — Generation I Public Website Worker Entrypoint
 * Handles `/api/contact` and `/api/health` with fail-closed RQL security controls,
 * and delegates all other requests to Cloudflare Workers Static Assets (`ASSETS`).
 */

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  first<T = Record<string, unknown>>(colName?: string): Promise<T | null>;
  run(): Promise<{ success: boolean; meta?: { changes?: number } }>;
}

interface D1DatabaseLike {
  prepare(query: string): D1PreparedStatementLike;
  batch(statements: D1PreparedStatementLike[]): Promise<unknown[]>;
}

export interface VibeGraphEnv {
  ASSETS: { fetch(request: Request): Promise<Response> };
  VIBEGRAPH_DB?: D1DatabaseLike;
  TELEMETRY_HMAC_SECRET?: string;
  TURNSTILE_SECRET_KEY?: string;
  ENVIRONMENT?: string;
  ALLOWED_ORIGINS?: string;
  EMAIL_PROVIDER?: string;
}

const SOURCE_DOMAIN = 'vibegraph.rehanquantlab.com';
const PRIVACY_VERSION = '2026-12-24';
const MAX_REQUEST_BYTES = 16_384;
const RATE_LIMIT_MAX = 5;
const RATE_LIMIT_WINDOW_MS = 10 * 60_000;
const encoder = new TextEncoder();

const SECURITY_HEADERS: Record<string, string> = {
  'Strict-Transport-Security': 'max-age=31536000; includeSubDomains; preload',
  'X-Content-Type-Options': 'nosniff',
  'X-Frame-Options': 'DENY',
  'Referrer-Policy': 'strict-origin-when-cross-origin',
  'Permissions-Policy': 'geolocation=(), microphone=(), camera=()',
};

function jsonResponse(body: Record<string, unknown>, status = 200, extra: Record<string, string> = {}): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      ...SECURITY_HEADERS,
      ...extra,
    },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', encoder.encode(input));
  return Array.from(new Uint8Array(buf), (b) => b.toString(16).padStart(2, '0')).join('');
}

async function hmacSha256Hex(secret: string, input: string): Promise<string> {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, encoder.encode(input));
  return Array.from(new Uint8Array(sig), (b) => b.toString(16).padStart(2, '0')).join('');
}

function cleanStr(val: unknown, max: number): string {
  return typeof val === 'string' ? val.trim().slice(0, max) : '';
}

function cleanArr(val: unknown, maxItems = 12, maxLen = 120): string[] {
  if (!Array.isArray(val)) return [];
  return val
    .filter((x): x is string => typeof x === 'string')
    .map((s) => s.trim().slice(0, maxLen))
    .filter(Boolean)
    .slice(0, maxItems);
}

function addDaysIso(days: number): string {
  return new Date(Date.now() + days * 86_400_000).toISOString();
}

function generateVgRef(): string {
  const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
  const rand = new Uint8Array(4);
  crypto.getRandomValues(rand);
  const hex = Array.from(rand, (b) => b.toString(16).padStart(2, '0')).join('').toUpperCase();
  return `RQL-VG-${d}-${hex}`;
}

function isAllowedOrigin(origin: string | null, env: VibeGraphEnv): boolean {
  if (!origin) return true;
  const extra = (env.ALLOWED_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  const allowed = new Set<string>([
    'https://vibegraph.rehanquantlab.com',
    'https://www.vibegraph.rehanquantlab.com',
    ...extra,
  ]);
  if (env.ENVIRONMENT !== 'production' && /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)) {
    return true;
  }
  return allowed.has(origin);
}

async function verifyTurnstile(token: string, clientIp: string | null, env: VibeGraphEnv): Promise<{ ok: true } | { ok: false; reason: string }> {
  const secret = env.TURNSTILE_SECRET_KEY?.trim();
  if (!secret) {
    return { ok: false, reason: 'turnstile_unconfigured' };
  }
  if (!token) {
    return { ok: false, reason: 'turnstile_missing' };
  }
  const form = new FormData();
  form.append('secret', secret);
  form.append('response', token);
  if (clientIp) form.append('remoteip', clientIp);

  try {
    const res = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
      method: 'POST',
      body: form,
    });
    if (!res.ok) return { ok: false, reason: 'turnstile_http_error' };
    const data = (await res.json()) as { success?: boolean; hostname?: string; action?: string };
    if (!data.success) return { ok: false, reason: 'turnstile_failed' };
    if (env.ENVIRONMENT === 'production') {
      if (!data.hostname || data.hostname !== SOURCE_DOMAIN) {
        return { ok: false, reason: 'turnstile_hostname_mismatch' };
      }
      if (!data.action || data.action !== 'vibegraph_contact') {
        return { ok: false, reason: 'turnstile_action_mismatch' };
      }
    }
    return { ok: true };
  } catch {
    return { ok: false, reason: 'turnstile_network_error' };
  }
}

async function handleContactPost(request: Request, env: VibeGraphEnv): Promise<Response> {
  if (!isAllowedOrigin(request.headers.get('Origin'), env)) {
    return jsonResponse({ ok: false, code: 'forbidden_origin', error: 'Cross-origin request rejected.' }, 403);
  }
  const ct = request.headers.get('Content-Type') ?? '';
  if (!ct.toLowerCase().includes('application/json')) {
    return jsonResponse({ ok: false, code: 'unsupported_media_type', error: 'Expected application/json.' }, 415);
  }
  const raw = await request.text();
  if (encoder.encode(raw).byteLength > MAX_REQUEST_BYTES) {
    return jsonResponse({ ok: false, code: 'payload_too_large', error: 'Request payload exceeds size limit.' }, 413);
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(raw) as Record<string, unknown>;
  } catch {
    return jsonResponse({ ok: false, code: 'invalid_json', error: 'Invalid JSON request body.' }, 400);
  }

  // Passive honeypot
  if (cleanStr(body.website, 100).length > 0) {
    return jsonResponse({ ok: false, code: 'validation_rejected', error: 'Submission rejected.' }, 400);
  }

  const categories = cleanArr(body.categories);
  const customInquiry = cleanStr(body.customInquiry, 200);
  const areas = cleanArr(body.areas);
  const customArea = cleanStr(body.customArea, 200);
  const helpChoices = cleanArr(body.helpChoices);
  const customHelp = cleanStr(body.customHelp, 300);
  const name = cleanStr(body.name, 120);
  const email = cleanStr(body.email, 200);
  const emailNormalized = email.toLowerCase();
  const organisation = cleanStr(body.organisation, 160);
  const message = cleanStr(body.message, 4000);
  const consent = body.consent === true;
  const privacyVersion = cleanStr(body.privacyNoticeVersion, 32) || PRIVACY_VERSION;
  const turnstileToken = cleanStr(body.turnstileToken, 2048);

  if (!consent) {
    return jsonResponse({ ok: false, code: 'consent_required', error: 'Explicit Privacy Policy & DPDP consent is required.' }, 400);
  }
  if ((categories.length === 0 && !customInquiry) || !name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(emailNormalized)) {
    return jsonResponse({ ok: false, code: 'validation_error', error: 'Please provide topic, name, and a valid email address.' }, 400);
  }

  if (!env.VIBEGRAPH_DB) {
    return jsonResponse({ ok: false, code: 'db_unconfigured', error: 'Database binding is unavailable.' }, 503);
  }

  // Keyed HMAC pseudonymization (fail-closed in production)
  const clientIp = request.headers.get('CF-Connecting-IP');
  const hmacSecret = env.TELEMETRY_HMAC_SECRET?.trim();
  if (env.ENVIRONMENT === 'production' && (!hmacSecret || hmacSecret.length < 16)) {
    return jsonResponse({ ok: false, code: 'security_unconfigured', error: 'Server telemetry protection is unconfigured.' }, 503);
  }
  const ipHash = hmacSecret && hmacSecret.length >= 16
    ? await hmacSha256Hex(hmacSecret, `contact|${(clientIp ?? 'unknown').slice(0, 64)}`)
    : await sha256Hex(`dev|contact|${(clientIp ?? 'unknown').slice(0, 64)}`);

  // Fixed-window rate limit
  const nowMs = Date.now();
  const nowIso = new Date(nowMs).toISOString();
  const bucketKey = `vg-contact:${ipHash.slice(0, 32)}`;
  const existingLimit = await env.VIBEGRAPH_DB
    .prepare('SELECT count, window_start_ms FROM rate_limits WHERE bucket_key = ?')
    .bind(bucketKey)
    .first<{ count: number; window_start_ms: number }>();
  if (existingLimit && nowMs - existingLimit.window_start_ms < RATE_LIMIT_WINDOW_MS && existingLimit.count >= RATE_LIMIT_MAX) {
    return jsonResponse({ ok: false, code: 'rate_limited', error: 'Too many requests. Please wait before trying again.' }, 429);
  }
  const nextCount = existingLimit && nowMs - existingLimit.window_start_ms < RATE_LIMIT_WINDOW_MS ? existingLimit.count + 1 : 1;
  const nextStart = existingLimit && nowMs - existingLimit.window_start_ms < RATE_LIMIT_WINDOW_MS ? existingLimit.window_start_ms : nowMs;
  await env.VIBEGRAPH_DB
    .prepare('INSERT INTO rate_limits (bucket_key, count, window_start_ms, updated_at) VALUES (?, ?, ?, ?) ON CONFLICT(bucket_key) DO UPDATE SET count = excluded.count, window_start_ms = excluded.window_start_ms, updated_at = excluded.updated_at')
    .bind(bucketKey, nextCount, nextStart, nowIso)
    .run();

  // Server-side Turnstile verification
  const tv = await verifyTurnstile(turnstileToken, clientIp, env);
  if (!tv.ok) {
    return jsonResponse({ ok: false, code: tv.reason, error: 'Human verification failed or is unconfigured.' }, 403);
  }

  // Deterministic idempotency (prevent accidental double-submit within same day)
  const dayBucket = nowIso.slice(0, 10);
  const idempotencyKey = await sha256Hex(
    `${SOURCE_DOMAIN}|${dayBucket}|${emailNormalized}|${categories.join(',')}|${customInquiry}|${message.slice(0, 500)}`
  );
  const dup = await env.VIBEGRAPH_DB
    .prepare('SELECT reference_id, ack_status FROM inquiries WHERE idempotency_key = ? LIMIT 1')
    .bind(idempotencyKey)
    .first<{ reference_id: string; ack_status: string }>();
  if (dup) {
    return jsonResponse({ ok: true, duplicate: true, referenceId: dup.reference_id, ackStatus: dup.ack_status }, 200);
  }

  const refId = generateVgRef();
  const auditId = `VGA-${crypto.randomUUID()}`;
  const emailHash = await sha256Hex(`email|${emailNormalized}`);
  const inquiryExpires = addDaysIso(365);
  const auditExpires = addDaysIso(180);
  const ackStatus = env.EMAIL_PROVIDER === 'cloudflare' ? 'pending' : 'restricted_provider_none';

  await env.VIBEGRAPH_DB.batch([
    env.VIBEGRAPH_DB
      .prepare(
        `INSERT INTO inquiries
         (reference_id, idempotency_key, source_domain, categories_json, custom_inquiry, areas_json, custom_area,
          help_choices_json, custom_help, name, email, email_normalized, organisation, message,
          privacy_notice_version, consent_timestamp, ack_status, notify_status, retention_class, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
      )
      .bind(
        refId,
        idempotencyKey,
        SOURCE_DOMAIN,
        JSON.stringify(categories),
        customInquiry || null,
        JSON.stringify(areas),
        customArea || null,
        JSON.stringify(helpChoices),
        customHelp || null,
        name,
        email,
        emailNormalized,
        organisation || null,
        message || null,
        privacyVersion,
        nowIso,
        ackStatus,
        'restricted_provider_none',
        'standard_inquiry',
        nowIso,
        inquiryExpires
      ),
    env.VIBEGRAPH_DB
      .prepare(
        `INSERT INTO consent_events (subject_email_hash, event_type, scope, privacy_notice_version, reference_id, metadata_json, created_at)
         VALUES (?, 'contact_consent_granted', 'vibegraph_contact_inquiry', ?, ?, ?, ?)`
      )
      .bind(emailHash, privacyVersion, refId, JSON.stringify({ source_domain: SOURCE_DOMAIN }), nowIso),
    env.VIBEGRAPH_DB
      .prepare(
        `INSERT INTO desk_inquiry_meta (reference_id, status, priority, updated_by, updated_at, expires_at)
         VALUES (?, 'new', 'normal', 'system:vibegraph-intake', ?, ?)`
      )
      .bind(refId, nowIso, inquiryExpires),
    env.VIBEGRAPH_DB
      .prepare(
        `INSERT INTO vibegraph_audit_events (audit_id, reference_id, actor, action, from_state, to_state, outcome, detail_code, created_at, expires_at)
         VALUES (?, ?, 'public:contactdesk', 'inquiry_created', NULL, 'new', 'ok', 'persisted_atomic', ?, ?)`
      )
      .bind(auditId, refId, nowIso, auditExpires),
  ]);

  return jsonResponse({ ok: true, referenceId: refId, ackStatus, sourceDomain: SOURCE_DOMAIN }, 201);
}

export default {
  async fetch(request: Request, env: VibeGraphEnv): Promise<Response> {
    const url = new URL(request.url);
    const path = url.pathname.replace(/\/+$/, '') || '/';

    if (path === '/api/health') {
      return jsonResponse({
        ok: true,
        service: 'vibegraph',
        sourceDomain: SOURCE_DOMAIN,
        dbBound: Boolean(env.VIBEGRAPH_DB),
        turnstileConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
        hmacConfigured: Boolean(env.TELEMETRY_HMAC_SECRET && env.TELEMETRY_HMAC_SECRET.length >= 16),
        emailProvider: env.EMAIL_PROVIDER ?? 'none',
      });
    }

    if (path === '/api/contact') {
      if (request.method !== 'POST') {
        return jsonResponse({ ok: false, code: 'method_not_allowed', error: 'Only POST is supported.' }, 405, { Allow: 'POST' });
      }
      return handleContactPost(request, env);
    }

    const assetRes = await env.ASSETS.fetch(request);
    if (/\.(json|jsonld)$/i.test(path)) {
      const ct = (assetRes.headers.get('content-type') || '').toLowerCase();
      if (ct.includes('text/html')) {
        return jsonResponse({ ok: false, error: 'Resource not found.' }, 404);
      }
    }
    return assetRes;
  },
};
