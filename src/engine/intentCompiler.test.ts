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

  it('classifies generic vs specific website intentions vs unsupported engineering domains accurately', () => {
    for (const generic of ['Build me a website', 'Make a website', 'I need a website']) {
      const g = decomposeIntent(generic);
      expect(g.nodes.some((n) => Boolean(n.unsupportedDomain))).toBe(false);
      const siteType = g.nodes.find((n) => n.nodeId === 'q-site-type');
      expect(siteType?.status).toBe('UNRESOLVED');
      expect(siteType?.value).toBeNull();
      expect(assessNecessity(g).engineeringReady).toBe(false);
    }

    const p = decomposeIntent('Create a portfolio website');
    expect(p.nodes.find((n) => n.nodeId === 'q-site-type')?.value).toBe('portfolio');
    expect(p.nodes.some((n) => Boolean(n.unsupportedDomain))).toBe(false);

    const s = decomposeIntent('Build an online store');
    expect(s.nodes.find((n) => n.nodeId === 'q-site-type')?.value).toBe('e-commerce');
    expect(s.nodes.some((n) => Boolean(n.unsupportedDomain))).toBe(false);

    const b = decomposeIntent('Create a business website');
    expect(b.nodes.find((n) => n.nodeId === 'q-site-type')?.value).toBe('business');
    expect(b.nodes.some((n) => Boolean(n.unsupportedDomain))).toBe(false);

    for (const unsupp of ['Build an operating system', 'Build a desktop trading bot']) {
      const gU = decomposeIntent(unsupp);
      expect(gU.nodes.some((n) => n.unsupportedDomain && n.blocking)).toBe(true);
      expect(assessNecessity(gU).engineeringReady).toBe(false);
    }
  });
});
