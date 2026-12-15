# Pilot III Operator Commands (Copy-Paste Ready)

Run all commands from: `c:\Users\rehan\.gemini\antigravity\scratch\vibegraph`

## 1. Pre-Flight Verification (Before Launching Arms)

```powershell
node .local-tests\phase2-pilot-3\test-p3-mechanisms.mjs
node .local-tests\phase2-pilot-3\test-p3-activation-supplement.mjs
```

## 2. Stage 1 Snapshot Capture (After Both Stage 1 Sessions Finish)

```powershell
node .local-tests\phase2-pilot-3\snapshot-stage1.mjs
```

## 3. Snapshot Verification & Stage 2 Activation

```powershell
node -e "
import { createTrialPhaseRecord, saveTrialPhaseRecord, verifyStage1SnapshotsAndAdvance, activateStage2 } from './.local-tests/phase2-pilot-3/trial-phase-controller.mjs';
const base = '.local-tests/phase2-pilot-3';
let rec = createTrialPhaseRecord();
rec = verifyStage1SnapshotsAndAdvance(rec, base);
rec = activateStage2(rec, base);
saveTrialPhaseRecord(rec, base + '/trial-phase-record.json');
console.log(JSON.stringify(rec, null, 2));
"
```

## 4. Final Independent Evaluation (After Both Stage 2 Sessions Finish)

```powershell
node .local-tests\phase2-pilot-3\evaluate-pilot-iii.mjs
```
