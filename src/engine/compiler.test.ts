import { describe, expect, it } from 'vitest';
import { compileGraph } from './compiler';
import { INITIAL_EDGES, INITIAL_NODES, NODE_CATALOG } from '../data/nodeCatalog';
import type { Node } from '@xyflow/react';
import type { SkillNodeData } from '../data/nodeCatalog';

describe('compileGraph', () => {
  it('returns a warning when canvas is empty', () => {
    const res = compileGraph([], [], 'EmptyApp');
    expect(res.warnings.length).toBeGreaterThan(0);
    expect(res.agentsMd).toContain('EmptyApp');
  });

  it('compiles starter graph into all 4 formats with zero conflicts', () => {
    const res = compileGraph(INITIAL_NODES, INITIAL_EDGES, 'Acme SaaS');
    expect(res.warnings).toEqual([]);
    expect(res.agentsMd).toContain('# Acme SaaS — AGENTS.md');
    expect(res.cursorRules).toContain('# Acme SaaS — .cursorrules');
    expect(res.claudeMd).toContain('# CLAUDE.md — Acme SaaS');
    expect(res.skillMd).toContain('name: acme-saas');
  });

  it('detects incompatible stack conflicts', () => {
    const nextTpl = NODE_CATALOG.find((n) => n.id === 'stack-nextjs')!;
    const rustTpl = NODE_CATALOG.find((n) => n.id === 'stack-rust-egui')!;
    const nodes: Node<SkillNodeData>[] = [
      {
        id: '1',
        type: 'skillNode',
        position: { x: 0, y: 0 },
        data: { ...nextTpl, templateId: nextTpl.id, strictMode: true },
      },
      {
        id: '2',
        type: 'skillNode',
        position: { x: 100, y: 0 },
        data: { ...rustTpl, templateId: rustTpl.id, strictMode: true },
      },
    ];
    const res = compileGraph(nodes, [], 'ConflictApp');
    expect(res.warnings.length).toBe(1);
    expect(res.warnings[0]).toContain('Conflict:');
  });
});
