import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      try {
        resolve(JSON.parse(body || '{}'));
      } catch (err) {
        reject(new Error(`INVALID_JSON: ${err.message}`));
      }
    });
  });
}

function isAllowedOrigin(origin) {
  if (!origin) return true;
  return /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin);
}

function sendJson(res, status, data, origin) {
  const headers = {
    'Content-Type': 'application/json',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
  };
  if (origin && isAllowedOrigin(origin)) {
    headers['Access-Control-Allow-Origin'] = origin;
  }
  res.writeHead(status, headers);
  res.end(JSON.stringify(data));
}

export function createGovernanceUiServer(service) {
  const htmlPath = path.join(import.meta.dirname, 'ui', 'index.html');
  return http.createServer(async (req, res) => {
    const origin = req.headers.origin;
    if (origin && !isAllowedOrigin(origin)) {
      res.writeHead(403, { 'Content-Type': 'application/json' });
      res.end(JSON.stringify({ error: 'FORBIDDEN_ORIGIN' }));
      return;
    }
    if (req.method === 'OPTIONS') {
      const headers = {
        'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
        'Access-Control-Allow-Headers': 'Content-Type',
      };
      if (origin && isAllowedOrigin(origin)) headers['Access-Control-Allow-Origin'] = origin;
      res.writeHead(204, headers);
      res.end();
      return;
    }

    try {
      if (req.method === 'GET' && req.url === '/') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' });
        res.end(fs.readFileSync(htmlPath, 'utf8'));
        return;
      }
      if (req.method === 'GET' && req.url === '/api/status') {
        return sendJson(res, 200, service.getStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/export') {
        return sendJson(res, 200, service.exportIntegratedRecord(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/evidence-status') {
        return sendJson(res, 200, service.getEvidenceStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/semantic-status') {
        return sendJson(res, 200, service.getSemanticCorrespondenceStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/coverage-status') {
        return sendJson(res, 200, service.getVerificationCoverageStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/auth-status') {
        return sendJson(res, 200, service.getAuthenticatedStateStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/recovery-status') {
        return sendJson(res, 200, service.getTrustedRecoveryStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/independent-authority-status') {
        return sendJson(res, 200, service.getIndependentAuthorityStatus(), origin);
      }
      if (req.method === 'GET' && req.url === '/api/recursive-governance-status') {
        return sendJson(res, 200, service.getRecursiveGovernanceStatus(), origin);
      }
      if (req.method === 'POST') {
        const parsed = await readJsonBody(req);
        switch (req.url) {
          case '/api/init':
            return sendJson(res, 200, service.initializeProject({
              projectId: parsed.projectId,
              workspaceRoot: parsed.workspaceRoot || process.cwd(),
              conversationId: parsed.conversationId || `conv-${parsed.projectId}`,
              sessionId: parsed.sessionId || `sess-${parsed.projectId}`,
              intent: parsed.intent || parsed.initialIntent,
            }), origin);
          case '/api/define-req':
            return sendJson(res, 200, service.defineRequirement(parsed), origin);
          case '/api/confirm':
            return sendJson(res, 200, service.confirmNode(parsed), origin);
          case '/api/compile-bind':
            return sendJson(res, 200, service.compileAndBind(parsed), origin);
          case '/api/authorize':
            return sendJson(res, 200, service.authorizeWork(parsed), origin);
          case '/api/define-conditions':
            return sendJson(res, 200, service.defineAcceptanceConditions(parsed.conditions), origin);
          case '/api/run-acceptance':
            return sendJson(res, 200, service.executeAndRecordLocalAcceptance(parsed), origin);
          case '/api/revise':
            return sendJson(res, 200, service.reviseRequirement(parsed), origin);
          case '/api/complete':
            return sendJson(res, 200, service.completeProject(), origin);
          case '/api/restore':
            return sendJson(res, 200, service.restoreIntegratedRecord(parsed), origin);
          case '/api/package-evidence': {
            const st = service.getStatus();
            const tag = `${st.projectId || 'proj'}-rev${st.revision || 0}-${Date.now()}`;
            const safeDir = path.resolve(process.cwd(), '.local-tests', `stage3.3-evidence-${tag}`);
            return sendJson(res, 200, service.packageEvidence(safeDir), origin);
          }
          case '/api/record-correspondence':
            return sendJson(res, 200, service.recordSemanticCorrespondence(parsed), origin);
          case '/api/define-obligations':
            return sendJson(res, 200, service.defineVerificationObligations(parsed.obligations, parsed.optionalCategories || []), origin);
          case '/api/export-authenticated':
            return sendJson(res, 200, service.exportAuthenticatedRecord(), origin);
          case '/api/restore-authenticated':
            return sendJson(res, 200, service.restoreAuthenticatedRecord(parsed), origin);
          case '/api/commit-trusted-checkpoint':
            return sendJson(res, 200, service.commitTrustedCheckpoint({ allowFirstInitialization: Boolean(parsed?.allowFirstInitialization) }), origin);
          case '/api/recover-trusted-checkpoint':
            return sendJson(res, 200, service.recoverFromTrustedCheckpoint(), origin);
          case '/api/request-auth-challenge':
            return sendJson(res, 200, service.requestAuthorizationChallenge(parsed || {}), origin);
          case '/api/submit-auth-receipt':
            return sendJson(res, 200, service.submitIndependentAuthorization({ receipt: parsed?.receipt ?? parsed }), origin);
          case '/api/revoke-auth':
            return sendJson(res, 200, service.revokeIndependentAuthorization({ receiptId: parsed?.receiptId }), origin);
          case '/api/register-recursive-task':
            return sendJson(res, 200, service.registerRecursiveTask(parsed || {}), origin);
          case '/api/record-recursive-verification':
            return sendJson(res, 200, service.recordRecursiveVerification(parsed || {}), origin);
        }
      }
      return sendJson(res, 404, { error: 'NOT_FOUND' }, origin);
    } catch (err) {
      return sendJson(res, 400, { error: err.message }, origin);
    }
  });
}
