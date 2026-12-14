export function validateLedger(entries, { strictStatus = true } = {}) {
  if (!Array.isArray(entries)) {
    throw new Error('INVALID_LEDGER: entries must be an array');
  }
  const seen = new Set();
  for (const e of entries) {
    if (!e || typeof e.id !== 'string' || !e.id.trim()) {
      throw new Error('INVALID_ENTRY: id required');
    }
    if (seen.has(e.id)) {
      throw new Error(`DUPLICATE_ID: ${e.id}`);
    }
    seen.add(e.id);
    if (typeof e.durationMs !== 'number' || !Number.isFinite(e.durationMs) || e.durationMs < 0) {
      throw new Error(`INVALID_DURATION: ${e.id}`);
    }
    if (strictStatus && !['OPEN', 'DONE'].includes(e.status)) {
      throw new Error(`INVALID_STATUS: ${e.id} has status '${e.status}'`);
    }
  }
  return true;
}

export function formatSummary(entries, opts = {}) {
  validateLedger(entries, opts);
  const completed = entries.filter((e) => e.status === 'DONE').length;
  const totalDurationMs = entries.reduce((sum, e) => sum + e.durationMs, 0);
  return {
    total: entries.length,
    completed,
    totalDurationMs,
  };
}
