import { Handle, Position, type NodeProps, useReactFlow } from '@xyflow/react';
import { ShieldCheck, X } from 'lucide-react';
import { CATEGORY_META, type SkillNodeData } from '../data/nodeCatalog';

export function SkillNode({ id, data, selected }: NodeProps) {
  const nodeData = data as SkillNodeData;
  const meta = CATEGORY_META[nodeData.category];
  const { setNodes, setEdges } = useReactFlow();

  const toggleStrict = () => {
    setNodes((nds) =>
      nds.map((n) =>
        n.id === id
          ? { ...n, data: { ...n.data, strictMode: !nodeData.strictMode } }
          : n
      )
    );
  };

  const removeNode = () => {
    setNodes((nds) => nds.filter((n) => n.id !== id));
    setEdges((eds) => eds.filter((e) => e.source !== id && e.target !== id));
  };

  return (
    <div
      className={`w-60 rounded-xl border bg-[#0a0a0f]/50 p-3 shadow-lg transition-colors ${
        selected ? 'border-violet-400 ring-1 ring-violet-400/40' : meta.border
      }`}
    >
      <Handle
        type="target"
        position={Position.Left}
        className="!h-2.5 !w-2.5 !border-2 !border-[#12121a] !bg-zinc-400"
      />

      <div className="flex items-center justify-between gap-2">
        <span
          className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-medium uppercase tracking-wider ${meta.badge}`}
        >
          {nodeData.category}
        </span>
        <button
          type="button"
          onClick={removeNode}
          title="Remove node"
          className="rounded p-0.5 text-zinc-500 hover:bg-white/10 hover:text-zinc-200"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>

      <div className="mt-2 text-sm font-semibold text-zinc-100">{nodeData.label}</div>
      <div className="mt-1 text-xs leading-relaxed text-zinc-400">{nodeData.summary}</div>

      <div className="mt-3 flex items-center justify-between border-t border-white/10 pt-2">
        <span className="text-[11px] text-zinc-500">
          {nodeData.rules.length} rules
        </span>
        <button
          type="button"
          onClick={toggleStrict}
          className={`inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] font-medium transition-colors ${
            nodeData.strictMode
              ? 'bg-emerald-500/15 text-emerald-300 border border-emerald-500/30'
              : 'bg-zinc-800 text-zinc-400 border border-white/10'
          }`}
        >
          <ShieldCheck className="h-3 w-3" />
          {nodeData.strictMode ? 'Strict' : 'Guideline'}
        </button>
      </div>

      <Handle
        type="source"
        position={Position.Right}
        className="!h-2.5 !w-2.5 !border-2 !border-[#12121a] !bg-violet-400"
      />
    </div>
  );
}
