import type { LessonSection } from './types'

export const curriculumNotes: Readonly<Record<string, readonly LessonSection[]>> = {
  'cash-and-deposits': [
    { title: 'How a payment differs from spending power', body: 'A payment can settle on time while the recipient still receives fewer units of the other currency because of fees or the exchange-rate spread. Inflation changes how much those units buy over time. An exchange quote and a local price index measure different things.' },
  ],
  'real-wealth': [
    { title: 'Plan for large bills', body: 'A household with R12,000 after tax, R9,000 in regular costs and R1,000 of debt payments has R2,000 before irregular expenses. An unexpected R3,000 bill would exceed that month’s buffer by R1,000. Savings set aside in earlier months can cover the gap.' },
    { title: 'Compare borrowing and saving terms', body: 'A longer loan term can lower the monthly payment while raising the total interest. A fixed rate stays at the contracted rate during the fixed period. A variable rate can change. Investment returns can vary too, with different risks from a contractual savings rate.' },
  ],
  'loan-created-deposits': [
    { title: 'Follow the balance sheet after a withdrawal', body: 'A cash withdrawal reduces the bank’s deposit liability and its cash resources. A loan default can instead reduce asset value and equity. An emergency reserve loan gives the bank liquidity and adds a liability. New equity can help cover losses. Compare these separately when reading a bank’s position.' },
    { title: 'Why policy takes time', body: 'A new policy rate affects new funding and variable borrowing rates according to each contract and institution. Existing fixed-rate loans can keep the old terms. Borrowing or spending responses also depend on expectations, income and access to credit.' },
  ],
  'signed-and-verified': [
    { title: 'Forks, stake and custody', body: 'Two valid blocks can arrive at peers in different orders. The sandbox follows verified cumulative work and validates an alternative before adopting it. The separate proof-of-stake lab uses weighted voting with locked stake. Losing a private key can remove control of funds, and a token’s operational or market risks can persist even when each record verifies.' },
    { title: 'What a Merkle proof proves', body: 'A proof lets you check whether particular data was included under a known root. The verifier must already trust the root for that claim. It still needs the ledger and consensus rules to assess confirmation and separate evidence to assess claims about the physical world.' },
  ],
  'energy-and-output': [
    { title: 'Read growth, inflation and public debt together', body: 'Output can grow even if some industries shrink. A recession is a broad decline in activity, so an isolated monthly change in the sandbox is only one signal. A government can buy more services or collect less tax during a slowdown. If its outflows exceed receipts, borrowing can finance the gap and create future servicing costs.' },
  ],
  'landed-cost': [
    { title: 'Follow a supply chain', body: 'A manufacturer turns inputs into output, a warehouse buffers stock and a distributor joins demand to available shipments. Less stock ties up less cash, while fewer reserves make disruptions harder to absorb. A route with lower freight cost can take longer. Compare financial costs with delivery and inventory objectives.' },
    { title: 'Trade restrictions and dependencies', body: 'A tariff changes the cost of a permitted import. A quota limits quantities and a restriction can block a covered transaction. If a factory relies on the affected input, delivery delays can hold up output. Different currencies can be used to settle different contracts. Reserve holdings provide financial capacity under the supplier and settlement rules that still apply.' },
  ],
  'audit-evidence': [
    { title: 'Agree controls before authorising payments', body: 'Separate who approves the purchase, who records delivery and who pays the invoice. A payment can match a fabricated invoice exactly. Reconcile the register against independent receiving records, preserve both records and distinguish a discrepancy from evidence about intent.' },
  ],
  'reroute-a-network': [
    { title: 'Choose the traversal for the question', body: 'A BFS queue returns the closest vertices by number of edges in an unweighted network. DFS uses a stack or recursion and can explore reachability without giving shortest routes. Dijkstra orders work by weighted distance. A broadcast forwards a message to peers and may receive duplicates, so it usually needs a rule for suppressing repeat relays.' },
  ],
}
