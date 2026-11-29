import type { ModeId } from '../data/modes'

export function explainRecentEvent(mode: ModeId, event: string) {
  if (mode === 'money-network' && /settled and reconciled/i.test(event)) {
    return 'The sandbox reports a settled instruction. Its correspondent journals have been posted. Payment messaging and final settlement are separate stages.'
  }
  if (mode === 'banking' && /added equal loan assets and deposits/.test(event)) {
    return 'The loan posting increased a bank asset and the corresponding deposit liability. The posting by itself leaves bank equity unchanged.'
  }
  if ((mode === 'global-trade' || mode === 'banking') && /policy announced/.test(event)) {
    return 'This event records a policy announcement. Look for activation on the model clock before looking for any change in lending or demand.'
  }
  if (mode === 'global-trade' && /shock scheduled/.test(event)) {
    return 'The scenario registered a shock. Advance the month before comparing production, prices and employment with earlier readings.'
  }
  if (mode === 'global-trade' && /delivered and settled/.test(event)) {
    return 'The shipment reached delivery and its payment settled. The same invoice contributes to the exporter and importer accounts at this close.'
  }
  return null
}
