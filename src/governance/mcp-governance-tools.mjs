export const MCP_GOVERNANCE_TOOLS = [
  { name: 'vg_gov_status', mode: 'READ_ONLY', description: 'Inspect current authoritative governance state' },
  { name: 'vg_gov_init', mode: 'STATE_CHANGING', description: 'Initialize project and discovery session' },
  { name: 'vg_gov_define_req', mode: 'STATE_CHANGING', description: 'Define structured requirement' },
  { name: 'vg_gov_confirm', mode: 'STATE_CHANGING', description: 'Confirm discovery node' },
  { name: 'vg_gov_compile_bind', mode: 'STATE_CHANGING', description: 'Compile deterministic contract and bind offline pipeline' },
  { name: 'vg_gov_authorize', mode: 'STATE_CHANGING', description: 'Record cooperative authorization' },
  { name: 'vg_gov_define_conditions', mode: 'STATE_CHANGING', description: 'Define mandatory acceptance conditions' },
  { name: 'vg_gov_run_acceptance', mode: 'STATE_CHANGING', description: 'Execute bounded local acceptance script' },
  { name: 'vg_gov_revise', mode: 'STATE_CHANGING', description: 'Revise requirement and invalidate prior authorization' },
  { name: 'vg_gov_complete', mode: 'STATE_CHANGING', description: 'Evaluate completion gate' },
  { name: 'vg_gov_export', mode: 'READ_ONLY', description: 'Export portable integrated record' },
  { name: 'vg_gov_restore', mode: 'STATE_CHANGING', description: 'Restore portable integrated record' }
];

export function invokeMcpGovernanceTool(service, toolName, args = {}) {
  const def = MCP_GOVERNANCE_TOOLS.find((t) => t.name === toolName);
  if (!def) throw new Error(`UNKNOWN_MCP_TOOL:${toolName}`);
  switch (toolName) {
    case 'vg_gov_status': return service.getStatus();
    case 'vg_gov_init': return service.initializeProject(args);
    case 'vg_gov_define_req': return service.defineRequirement(args);
    case 'vg_gov_confirm': return service.confirmNode(args);
    case 'vg_gov_compile_bind': return service.compileAndBind(args);
    case 'vg_gov_authorize': return service.authorizeWork(args);
    case 'vg_gov_define_conditions': return service.defineAcceptanceConditions(args.conditions);
    case 'vg_gov_run_acceptance': return service.executeAndRecordLocalAcceptance(args);
    case 'vg_gov_revise': return service.reviseRequirement(args);
    case 'vg_gov_complete': return service.completeProject();
    case 'vg_gov_export': return service.exportIntegratedRecord();
    case 'vg_gov_restore': return service.restoreIntegratedRecord(args);
    default: throw new Error(`UNHANDLED_MCP_TOOL:${toolName}`);
  }
}
