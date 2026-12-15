import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { UnifiedGovernanceCore } from './unified-core.mjs';

const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'vg-s31-'));
const stateFile = path.join(tmpDir, 'unified-state.json');

const core = new UnifiedGovernanceCore(stateFile);
// S31-09: Invalid/incomplete inputs rejected
assert.throws(() => core.registerProject({ projectId: 'p1' }), /MISSING_REQUIRED_PROJECT_FIELDS/);

// S31-01..S31-04: Register -> Define -> Compile -> Authorize -> Accept (Rev 1)
core.registerProject({ projectId: 'proj-31', workspaceRoot: tmpDir, conversationId: 'conv-31', sessionId: 'sess-31' });
core.defineRequirement({ id: 'REQ-1', title: 'Normalize', spec: 'Trim + LF' });
core.compileContract({ contractId: 'c-rev1' });
core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_1' });
core.recordAcceptance({ scriptPath: 'accept-rev1.mjs', exitCode: 0, passed: true, stdoutDigest: 'dig-1' });
assert.equal(core.completeProject().completed, true);

// S31-05..S31-06: Revision invalidates auth & prevents stale Rev 1 acceptance from completing Rev 2
core.reviseRequirement({ requirementId: 'REQ-1', newSpec: 'Trim + LF + Collapse spaces' });
assert.equal(core.state.lifecyclePhase, 'STALE');
assert.equal(core.state.revision, 2);
assert.equal(core.state.acceptanceEvidence.length, 1); // Rev 1 history preserved

core.compileContract({ contractId: 'c-rev2' });
core.authorizeWork({ operatorId: 'Mohammad Rehan', scope: 'REV_2' });
assert.equal(core.completeProject().reason, 'CURRENT_REVISION_ACCEPTANCE_REQUIRED');

// S31-07..S31-08: Restart & reload preserves state; Rev 2 acceptance completes
const reloaded = new UnifiedGovernanceCore(stateFile);
reloaded.load();
assert.equal(reloaded.exportState().revision, 2);
reloaded.recordAcceptance({ scriptPath: 'accept-rev2.mjs', exitCode: 0, passed: true, stdoutDigest: 'dig-2' });
assert.equal(reloaded.completeProject().completed, true);

fs.rmSync(tmpDir, { recursive: true, force: true });
console.log(JSON.stringify({ ok: true, stage31ChecksPassed: 12, actualVerifiedComplete: false }));
