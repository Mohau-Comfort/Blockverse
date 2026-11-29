export interface SimulationMode {
  id: string
  title: string
  shortTitle: string
  description: string
  advanced: string
  mission: string
}

export const modes = [
  {
    id: 'money-network',
    title: 'Global Money Network',
    shortTitle: 'Global Money Network',
    description: 'Follow a cross-border payment and see how fees, exchange rates, and settlement choices affect what arrives.',
    advanced: 'Compare routes using separate cost and time metrics, then examine conversion rounding and settlement rules.',
    mission: 'Send a simulated R10,000 from South Africa to Japan.',
  },
  {
    id: 'banking',
    title: 'Banking and Monetary Systems',
    shortTitle: 'Banking & Money',
    description: 'Explore how banks create deposits when they lend, and how repayments and policy decisions affect lending.',
    advanced: 'Track balance-sheet identities and examine the effects of liquidity and capital constraints.',
    mission: 'Stabilise a fictional economy while managing inflation and output.',
  },
  {
    id: 'inflation',
    title: 'Inflation and Wealth',
    shortTitle: 'Inflation & Wealth',
    description: 'See how changing prices affect what your savings can buy.',
    advanced: 'Compare nominal compounding with real purchasing power under explicit price-level assumptions.',
    mission: 'Preserve purchasing power over 20 simulated years.',
  },
  {
    id: 'blockchain',
    title: 'Cryptocurrency and Blockchain',
    shortTitle: 'Cryptocurrency',
    description: 'Follow fictional tokens from a signed payment to a confirmed block.',
    advanced: 'Inspect canonical transaction encoding, proof-of-work, propagation, and how independent replicas resolve forks.',
    mission: 'Operate a fictional cryptocurrency.',
  },
  {
    id: 'transparency',
    title: 'Corruption and Transparency',
    shortTitle: 'Corruption & Transparency',
    description: 'Trace payments from a fictional R100 million hospital budget and look for discrepancies.',
    advanced: 'Compare tamper evidence under centralised audit controls and independent validation, and identify claims that require external evidence.',
    mission: 'Investigate missing public funds and explain the evidence.',
  },
  {
    id: 'global-trade',
    title: 'Global Trade and Sanctions',
    shortTitle: 'Global Trade & Sanctions',
    description: 'Explore what happens to costs and availability when fictional economies restrict trade.',
    advanced: 'Trace how changes in permitted flows affect quantities, costs, production, and purchasing power.',
    mission: 'Observe how a trade restriction affects connected economies.',
  },
  {
    id: 'supply-chain',
    title: 'Supply Chain Management',
    shortTitle: 'Supply Chain',
    description: 'Trace a product from its manufacturer to a retailer and see how disruptions change its journey.',
    advanced: 'Compare weighted transport routes and verify ordered custody records under simplified assumptions.',
    mission: 'Deliver a product at minimum simulated cost while maintaining traceability.',
  },
  {
    id: 'computer-science',
    title: 'Computer Science Laboratory',
    shortTitle: 'Computer Science Lab',
    description: 'Explore how algorithms search networks, find routes, and react to changes in connectivity.',
    advanced: 'Inspect Dijkstra’s priority queue, BFS and DFS traversal steps, and deterministic playback.',
    mission: 'Restore connectivity to a disconnected network.',
  },
] as const satisfies readonly SimulationMode[]

export type ModeId = (typeof modes)[number]['id']
