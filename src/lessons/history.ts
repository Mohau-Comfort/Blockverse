import type { EducationalReference } from './types'

interface HistoricalScenario {
  readonly id: string; readonly title: string; readonly context: string; readonly assumptions: string
  readonly reference?: string; readonly launch: { readonly path: string; readonly label: string }
}

export const historicalSources: readonly EducationalReference[] = [
  { id: 'fed-crisis', title: 'The Great Recession and Its Aftermath', publisher: 'Federal Reserve History',
    url: 'https://www.federalreservehistory.org/essays/great-recession-and-its-aftermath', topics: ['Financial crisis', 'Liquidity'] },
  { id: 'fed-oil', title: 'Oil Shock of 1973–74', publisher: 'Federal Reserve History',
    url: 'https://www.federalreservehistory.org/essays/oil-shock-of-1973-74', topics: ['Oil', 'Supply shock'] },
  { id: 'imf-zimbabwe', title: 'Zimbabwe’s 2009 Article IV Consultation', publisher: 'International Monetary Fund',
    url: 'https://www.imf.org/external/pubs/ft/scr/2009/cr09139.pdf', topics: ['Hyperinflation', 'Currency'] },
  { id: 'nyfed-chains', title: 'A New Barometer of Global Supply Chain Pressures (2022)', publisher: 'Federal Reserve Bank of New York',
    url: 'https://libertystreeteconomics.newyorkfed.org/2022/01/a-new-barometer-of-global-supply-chain-pressures/', topics: ['COVID-19', 'Supply chains'] },
  { id: 'wb-electricity', title: 'South Africa economic outlook (2023)', publisher: 'World Bank',
    url: 'https://documents1.worldbank.org/curated/en/099550204132331586/pdf/IDU0f2bdab130c9c904ff40bd3f0d5cf3cf3b775.pdf', topics: ['Electricity', 'South Africa'] },
  { id: 'wto-tensions', title: 'World Trade Statistical Review (2019)', publisher: 'World Trade Organization',
    url: 'https://www.wto.org/english/res_e/statis_e/wts2019_e/wts2019_e.pdf', topics: ['Trade tensions', 'Tariffs'] },
]

export const histories: readonly HistoricalScenario[] = [
  { id: 'crisis', title: 'Financial crisis and the Great Recession', context: 'Mortgage-related losses contributed to financial market stress in 2007. The U.S. downturn intensified in 2008 amid severe financial disruption.',
    reference: 'fed-crisis', assumptions: 'One fictional bank experiences a run and a loan loss. The exercise isolates liquidity, equity and customer obligations from wider recession effects.',
    launch: { path: '/academy/challenges/bank-manager', label: 'Manage the fictional bank' } },
  { id: 'oil', title: 'The 1973–74 oil shock', context: 'The oil embargo added supply and price pressure to an already difficult economic environment.',
    reference: 'fed-oil', assumptions: 'The simulation uses a South African electricity constraint as an analogy for a scarce input. It uses an invented starting economy and changes only model policy after the shock.',
    launch: { path: '/academy/compare/rates', label: 'Compare responses to an energy shock' } },
  { id: 'zimbabwe', title: 'Zimbabwe’s hyperinflation', context: 'Zimbabwe experienced hyperinflation in 2008. Foreign currencies were increasingly used and a multicurrency system followed in 2009.',
    reference: 'imf-zimbabwe', assumptions: 'The exercise applies moderate model inflation to fictional savings to isolate purchasing power. Its price path is intentionally much smaller than the historical episode.',
    launch: { path: '/academy/lesson/real-wealth', label: 'Compare nominal and real savings' } },
  { id: 'pandemic', title: 'Supply chain disruption during COVID-19', context: 'Researchers at the New York Fed combined transport costs and manufacturing survey data to track pandemic-era supply chain pressures.',
    reference: 'nyfed-chains', assumptions: 'One fictional rail hub is unavailable. Two suppliers face different inventories, costs and routes for the same retailer order.',
    launch: { path: '/academy/compare/routes', label: 'Compare disrupted routes' } },
  { id: 'south-africa-power', title: 'South African electricity constraints', context: 'The World Bank’s 2023 country outlook describes scheduled power cuts disrupting businesses and raising operating costs.',
    reference: 'wb-electricity', assumptions: 'The model restricts electricity capacity for three months and measures production, CPI and employment. All model values and decisions are invented.',
    launch: { path: '/academy/lesson/energy-and-output', label: 'Run the electricity exercise' } },
  { id: 'trade-tension', title: 'Trade tensions in 2018', context: 'The WTO reported that higher tariffs and uncertainty were among several pressures on trade and output in 2018.',
    reference: 'wto-tensions', assumptions: 'The model compares customs duties on one fictional platinum shipment with a fixed assumption for exporter concessions and buyer demand.',
    launch: { path: '/academy/compare/tariffs', label: 'Compare import duties' } },
  { id: 'bitcoin', title: 'The emergence of Bitcoin', context: 'A design for Bitcoin was published in 2008, followed by the network’s launch in 2009. The timing alone does not establish a single cause.',
    reference: 'nist-chain', assumptions: 'The BLOCK exercise uses disposable wallets and a teaching protocol with different signature and consensus details.',
    launch: { path: '/academy/lesson/signed-and-verified', label: 'Verify a fictional BLOCK transfer' } },
  { id: 'sovereign', title: 'Fictional sovereign debt stress', context: 'This scenario is invented. It illustrates competing fiscal objectives during high debt-service costs.',
    assumptions: 'Use a toy borrowing rule, a fixed starting treasury and a three-month spending horizon. Review delivered public services and the budget balance together.',
    launch: { path: '/academy/challenges/minister', label: 'Set a fictional spending plan' } },
]
