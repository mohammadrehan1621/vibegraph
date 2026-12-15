import { PersistentGovernanceAuthority } from '../phase2-p2.5-v1.3/persistent-authority-v1.3.mjs';

export class LifecycleGovernanceAuthority extends PersistentGovernanceAuthority {
  reauthorizeConversation({ conversationId, newContractId, confirmation, expected }) {
    const binding = this.state.bindings[conversationId];
    if (!binding) throw new Error('UNKNOWN_CONVERSATION');
    const confRes = this.verifyOperatorConfirmation(confirmation, expected);
    if (!confRes.ok) throw new Error(`REAUTHORIZATION_DENIED:${confRes.reason}`);
    if (!newContractId) throw new Error('NEW_CONTRACT_ID_REQUIRED');
    binding.contractId = newContractId;
    binding.phase = 'AUTHORIZED';
    binding.contractValid = true;
    this._saveState();
    return { ...binding };
  }
}
