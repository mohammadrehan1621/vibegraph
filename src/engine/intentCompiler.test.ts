import { describe, expect, it } from 'vitest';
import {
  answerNode,
  assessNecessity,
  compileEngineeringPrompt,
  decomposeIntent,
  detectCycle,
  importProjectJson,
  recalibrateOnChange,
  rejectNode,
} from './intentCompiler';

describe('Intent Compiler Shared Integration & Website Architecture', () => {
  it('supports Scenarios A-E, recalibration, and deterministic compilation', () => {
    const gA = decomposeIntent('Build me a portfolio website');
    expect(gA.nodes.find((n) => n.nodeId === 'q-site-type')?.status).toBe('INFERRED');
    expect(assessNecessity(gA).engineeringReady).toBe(false);

    answerNode(gA, 'q-site-type', 'portfolio');
    answerNode(gA, 'q-auth-payments', 'None (static)');
    expect(assessNecessity(gA).engineeringReady).toBe(true);

    const { staleNodes } = recalibrateOnChange(gA, 'q-site-type', 'e-commerce');
    expect(staleNodes).toEqual(['q-auth-payments', 'q-hosting']);
    expect(assessNecessity(gA).engineeringReady).toBe(false);

    answerNode(gA, 'q-auth-payments', 'OAuth2 only');
    expect(assessNecessity(gA).classification).toBe('BLOCKED_CONTRADICTION');

    answerNode(gA, 'q-auth-payments', 'PCI-DSS / Stripe Checkout + OAuth2');
    answerNode(gA, 'q-hosting', 'Cloudflare Pages / Static Edge');
    expect(assessNecessity(gA).engineeringReady).toBe(true);

    const p1 = compileEngineeringPrompt(gA);
    const p2 = compileEngineeringPrompt(gA);
    expect(p1).toEqual(p2);

    const gE = decomposeIntent('Build a cryogenic telemetry controller', {
      domainPackage: { domainId: 'cryo-telemetry' },
    });
    expect(gE.nodes.some((n) => n.nodeId === 'q-domain-expert' && n.untrustedData)).toBe(true);
  });

  it('rejects empty intentions, invalid options, cycles, missing deps, and invalid imports', () => {
    expect(() => decomposeIntent('   ')).toThrow(/non-empty/);
    const gB = decomposeIntent('Build me a business website');
    expect(() => answerNode(gB, 'q-site-type', 'banana')).toThrow(/Invalid option/);
    expect(
      detectCycle([
        { nodeId: 'a', status: 'UNRESOLVED', value: null, dependsOn: ['b'] },
        { nodeId: 'b', status: 'UNRESOLVED', value: null, dependsOn: ['a'] },
      ])
    ).toBe(true);

    rejectNode(gB, 'q-hosting');
    expect(gB.nodes.find((n) => n.nodeId === 'q-hosting')?.status).toBe('REJECTED');

    expect(() => importProjectJson('{bad')).toThrow(/Invalid JSON/);
    expect(() => importProjectJson(JSON.stringify({ nodes: [] }))).toThrow(/non-empty/);
    expect(() =>
      importProjectJson(JSON.stringify({ nodes: [{ nodeId: 'a', dependsOn: ['missing'] }] }))
    ).toThrow(/Missing dependency/);
    expect(() =>
      importProjectJson(JSON.stringify({ domain: 'UNSUPPORTED_NON_WEBSITE', nodes: [{ nodeId: 'a' }] }))
    ).toThrow(/capability boundary/);
  });
});
