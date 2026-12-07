import type { Edge, Node } from '@xyflow/react';
import type { NodeCategory, SkillNodeData } from '../data/nodeCatalog';

export interface ImportResult {
  nodes: Node<SkillNodeData>[];
  edges: Edge[];
  dedupedCount: number;
  conflicts: string[];
}

const CONFLICT_PAIRS: [RegExp, RegExp, string][] = [
  [/\buse tailwind\b/i, /\bno tailwind\b|\bavoid tailwind\b/i, 'Tailwind usage conflict'],
  [/\bstrict\b.*\btypescript\b|\bno any\b/i, /\ballow any\b|\bdisable strict\b/i, 'TypeScript strictness conflict'],
  [/\bno external api\b|\boffline only\b/i, /\bopenai\b|\banthropic\b|\bgemini api\b/i, 'Offline vs External API conflict'],
  [/\bno python\b|\bzero[- ]python\b/i, /\buse python\b|\bfastapi\b/i, 'Zero-Python vs Python stack conflict'],
];

export function importMarkdownToPipeline(markdown: string): ImportResult {
  const lines = markdown.split(/\r?\n/);
  const sections: { title: string; rules: string[] }[] = [];
  let current = { title: 'Core Rules', rules: [] as string[] };

  for (const raw of lines) {
    const line = raw.trim();
    if (/^#{1,3}\s+/.test(line)) {
      if (current.rules.length > 0) sections.push(current);
      current = { title: line.replace(/^#{1,3}\s+/, '').trim(), rules: [] };
    } else if (/^[-*]\s+/.test(line)) {
      const rule = line.replace(/^[-*]\s+/, '').trim();
      if (rule) current.rules.push(rule);
    }
  }
  if (current.rules.length > 0) sections.push(current);

  // Deduplicate rules globally
  const seen = new Set<string>();
  let dedupedCount = 0;
  const allRules: string[] = [];
  const cleanSections = sections
    .map((sec) => {
      const unique: string[] = [];
      for (const r of sec.rules) {
        const key = r.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
        if (seen.has(key)) {
          dedupedCount += 1;
        } else {
          seen.add(key);
          unique.push(r);
          allRules.push(r);
        }
      }
      return { title: sec.title, rules: unique };
    })
    .filter((s) => s.rules.length > 0);

  // Detect conflicts
  const joined = allRules.join('\n');
  const conflicts: string[] = [];
  for (const [a, b, label] of CONFLICT_PAIRS) {
    if (a.test(joined) && b.test(joined)) conflicts.push(label);
  }

  // Build CW Execution + ACW Checkpoint pairs
  const nodes: Node<SkillNodeData>[] = [];
  const edges: Edge[] = [];
  let idx = 0;

  cleanSections.forEach((sec, sIdx) => {
    const row = Math.floor(sIdx / 2);
    const colBase = (sIdx % 2) * 2;

    const cwId = `imp-${++idx}`;
    const cwCat: NodeCategory = sIdx === 0 ? 'project' : 'module';
    nodes.push({
      id: cwId,
      type: 'skillNode',
      position: { x: colBase * 270, y: row * 190 },
      data: {
        templateId: cwId,
        label: `CW ${sIdx + 1}: ${sec.title}`,
        category: cwCat,
        summary: `Imported Execution — ${sec.title}`,
        rules: sec.rules,
        antiPatterns: [],
        buildStep: `Execute ${sec.title} (${sec.rules.length} rules).`,
        strictMode: true,
      },
    });

    const acwId = `imp-${++idx}`;
    nodes.push({
      id: acwId,
      type: 'skillNode',
      position: { x: (colBase + 1) * 270, y: row * 190 },
      data: {
        templateId: acwId,
        label: `ACW ${sIdx + 1}: Checkpoint (${sec.title})`,
        category: 'production',
        summary: 'Imported ACW Highstakes Gate',
        rules: [`Verify ${sec.title} rules pass on disk before proceeding.`],
        antiPatterns: [],
        buildStep: `Gate & verify ${sec.title}.`,
        strictMode: true,
      },
    });

    edges.push({
      id: `e-${cwId}-${acwId}`,
      source: cwId,
      target: acwId,
      animated: true,
      style: { stroke: '#a78bfa', strokeWidth: 1.5 },
    });

    if (sIdx > 0) {
      const prevAcwId = `imp-${idx - 2}`;
      edges.push({
        id: `e-${prevAcwId}-${cwId}`,
        source: prevAcwId,
        target: cwId,
        animated: true,
        style: { stroke: '#a78bfa', strokeWidth: 1.5 },
      });
    }
  });

  return { nodes, edges, dedupedCount, conflicts };
}
