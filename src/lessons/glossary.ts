import { lessonById, lessons } from './catalogue'
import type { GlossaryTerm } from './types'

type TermDraft = readonly [id: string, term: string, definition: string, example: string, related: readonly string[], technical?: string]
const entries: readonly TermDraft[] = [
  ['deposit', 'Bank deposit', 'Money recorded in a bank account that the bank owes its customer.', 'A R2,000 loan adds a R2,000 deposit to the borrower’s account.', ['double-entry', 'liquidity'], 'The same balance is an asset of the customer and a liability of the commercial bank.'],
  ['exchange-rate', 'Exchange rate', 'How much of one currency can be exchanged for another.', 'At 8 JPY per ZAR, R100 buys ¥800 before charges.', ['tariff', 'purchasing-power'], 'Identify the base and quote units before multiplying.'],
  ['purchasing-power', 'Purchasing power', 'How many goods or services an amount can buy.', 'If a basket rises from R100 to R110, R100 buys about 91% of the basket.', ['compound-interest', 'real-gdp'], 'Real value equals nominal value divided by the price index relative to the base.'],
  ['compound-interest', 'Compound interest', 'Interest calculated on the balance including previously added interest.', 'R1,000 at 10% annually becomes R1,210 after two periods.', ['purchasing-power', 'deposit']],
  ['progressive-tax', 'Progressive taxation', 'A schedule that generally applies higher rates to higher slices of income.', 'A higher marginal rate applies to income above the bracket threshold.', ['procurement', 'purchasing-power']],
  ['double-entry', 'Double-entry accounting', 'Recording a financial event with equal total debits and credits.', 'Granting a loan debits loans and credits the borrower’s deposit.', ['deposit', 'procurement']],
  ['liquidity', 'Liquidity', 'Ability to meet payments as they come due.', 'A bank may hold long-term loans but need reserves to pay an obligation today.', ['deposit', 'policy-rate']],
  ['policy-rate', 'Policy rate', 'An interest rate used by a central bank to influence financial conditions.', 'The sandbox activates an announced rate after a two-month delay.', ['liquidity', 'supply-shock']],
  ['signature', 'Digital signature', 'Cryptographic evidence that the holder of a particular key signed particular data.', 'Changing the amount of a signed BLOCK transfer causes its verification to fail.', ['hash', 'consensus']],
  ['hash', 'Cryptographic hash', 'A fixed-length digest computed from data.', 'Changing an invoice changes its digest, which can be compared with an earlier commitment.', ['signature', 'procurement']],
  ['consensus', 'Consensus rules', 'Rules peers use to validate records and decide which history to follow.', 'The toy Proof of Work network prefers the valid history with greater cumulative work.', ['graph', 'hash']],
  ['stablecoin', 'Stablecoin', 'A token that aims to track a reference value.', 'A fictional cash-backed token can trade below its target if confidence falls.', ['exchange-rate', 'liquidity']],
  ['real-gdp', 'Real GDP', 'Output during a period measured with the effect of price changes removed.', '100 units at a fixed R10 reference price contribute R1,000 even when current prices rise.', ['unemployment', 'purchasing-power']],
  ['supply-shock', 'Supply shock', 'An unexpected event that changes how much producers can supply or how much producing costs.', 'An electricity constraint limits manufacturing runs in the simulated economy.', ['real-gdp', 'inventory']],
  ['unemployment', 'Unemployment rate', 'The share of the labour force that is unemployed.', '50 unemployed people in a labour force of 1,000 give a 5% unemployment rate.', ['real-gdp', 'supply-shock']],
  ['tariff', 'Tariff', 'A duty charged on covered imports.', 'A 5% duty on a R100 customs value adds R5 before any exporter concession.', ['exchange-rate', 'comparative-advantage']],
  ['inventory', 'Inventory', 'Goods held for sale or for use in production.', 'Platinum leaves available inventory when the exporter books it into a shipment.', ['supply-shock', 'tariff']],
  ['comparative-advantage', 'Comparative advantage', 'Ability to make a good while giving up less of another activity.', 'Two economies can benefit from specialising even if one is more productive in both industries.', ['tariff', 'inventory']],
  ['procurement', 'Public procurement', 'The process by which government bodies purchase goods, services or works.', 'A hospital project records an equipment contract, invoice, goods receipt and payment.', ['double-entry', 'hash']],
  ['graph', 'Graph', 'A set of vertices connected by edges.', 'Cities are vertices and transport links are edges.', ['dijkstra', 'priority-queue'], 'Adjacency lists index outgoing neighbours for traversal.'],
  ['priority-queue', 'Priority queue', 'A collection that returns the item with highest priority first.', 'Dijkstra removes the entry with the smallest accumulated cost.', ['graph', 'dijkstra']],
  ['dijkstra', 'Dijkstra’s algorithm', 'A way to find shortest paths when edge weights are nonnegative.', 'With node B offline, the simulator finds A → C → D.', ['priority-queue', 'graph']],
]
export const glossary: readonly GlossaryTerm[] = entries.map(([id, term, definition, example, related, technical]) => {
  const used = lessons.filter(({ terms }) => terms.includes(id)).map(({ id }) => id)
  return { id, term, definition, technical, example, related, lessons: used, mode: lessonById.get(used[0]!)!.mode }
})
export const termById = new Map(glossary.map((entry) => [entry.id, entry]))
