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
  if (mode === 'global-trade' && /^Inspected simulated hub:/.test(event)) {
    return 'The globe selected a country profile. The inspector shows the fictional economy for that location. Advance one month to obtain the first output and price readings.'
  }
  if (mode === 'global-trade' && /dispatched. Invoice reserved/.test(event)) {
    return 'The seller’s available inventory fell at dispatch and the payment was reserved. Delivery and settlement determine when the trade enters both countries’ accounts.'
  }
  if (mode === 'blockchain' && / rejected a (block|transaction)\./.test(event)) {
    return 'A receiving replica rejected the item under the rule named in the event. Check the validation code for the reason. Other replicas still validate their own history.'
  }
  if (mode === 'blockchain' && /adopted a new tip|reorganised its chain/.test(event)) {
    return 'The receiving replica validated and adopted a history under the toy cumulative-work rule. Its confirmed balances follow the accepted chain.'
  }
  if (mode === 'computer-science' && /^Improved .* via /.test(event)) {
    return 'The algorithm found a lower candidate cost through the named predecessor. That tentative value goes into the queue and can change before finalisation.'
  }
  if (mode === 'computer-science' && /^Skipped stale queue entry/.test(event)) {
    return 'The lazy heap can hold an older cost alongside an improved one. Dijkstra discards the older entry when it comes off the queue.'
  }
  if (mode === 'computer-science' && /was offline at/.test(event)) {
    return 'The simulated link could not deliver to an offline destination at its scheduled arrival. The topology and clock determine that delivery.'
  }
  return null
}
