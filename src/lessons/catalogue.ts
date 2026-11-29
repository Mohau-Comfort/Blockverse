import type { EducationalReference, ExerciseId, LearningPath, Lesson, QuizQuestion } from './types'
import { curriculumNotes } from './curriculum'
import { historicalSources } from './history'

const option = (id: string, label: string) => ({ id, label })
const options = (...labels: string[]) => labels.map((label, index) => option(String(index + 1), label))
const single = (prompt: string, explanation: string, ...labels: string[]): QuizQuestion =>
  ({ id: 'concept', kind: 'single', prompt, explanation, options: options(...labels), correct: '1' })
const number = (prompt: string, explanation: string, correct: number): QuizQuestion =>
  ({ id: 'calculation', kind: 'number', prompt, explanation, correct, tolerance: 0.01 })

export const references: readonly EducationalReference[] = [
  { id: 'boe-money', title: 'Money creation in the modern economy (2014)', publisher: 'Bank of England',
    url: 'https://www.bankofengland.co.uk/quarterly-bulletin/2014/q1/money-creation-in-the-modern-economy', topics: ['Bank deposits', 'Credit', 'Monetary policy'] },
  { id: 'sec-compound', title: 'Compound Interest Calculator', publisher: 'U.S. Securities and Exchange Commission',
    url: 'https://www.investor.gov/financial-tools-calculators/calculators/compound-interest-calculator', topics: ['Compound interest', 'Savings'] },
  { id: 'nist-chain', title: 'Blockchain Technology Overview (2018)', publisher: 'NIST',
    url: 'https://www.nist.gov/publications/blockchain-technology-overview', topics: ['Hashes', 'Consensus', 'Distributed ledgers'] },
  { id: 'bea-gdp', title: 'The Expenditures Approach to Measuring GDP (2025)', publisher: 'U.S. Bureau of Economic Analysis',
    url: 'https://bea.gov/index.php/news/blog/2025-06-03/expenditures-approach-measuring-gdp', topics: ['GDP', 'Intermediate inputs'] },
  { id: 'bis-exchange', title: 'The global reach of currencies (2024)', publisher: 'Bank for International Settlements',
    url: 'https://www.bis.org/publications/qr-202406/international-finance-through-lens-bis-statistics-global-reach-currencies', topics: ['Currencies', 'Trade settlement'] },
  { id: 'oecd-procurement', title: 'Public procurement', publisher: 'OECD',
    url: 'https://www.oecd.org/en/topics/public-procurement.html', topics: ['Procurement', 'Accountability'] },
  { id: 'mit-dijkstra', title: 'Introduction to Algorithms, Lecture 13 (2020)', publisher: 'MIT OpenCourseWare',
    url: 'https://ocw.mit.edu/courses/6-006-introduction-to-algorithms-spring-2020/resources/lecture-13-dijkstra/', topics: ['Shortest paths', 'Dijkstra'] },
  ...historicalSources,
]

type LessonDraft = Pick<Lesson, 'id' | 'title' | 'mode' | 'minutes' | 'difficulty'> & {
  readonly path: string; readonly pathTitle: string; readonly description: string
  readonly objective: string; readonly prerequisite?: string; readonly terms: readonly string[]; readonly reference: string
  readonly intro: string; readonly context: string; readonly example: string; readonly conclusion: string; readonly advanced: string
  readonly exercise: ExerciseId; readonly instructions: readonly string[]; readonly completion: string
  readonly questions: readonly QuizQuestion[]
}

const drafts: readonly LessonDraft[] = [
  {
    id: 'cash-and-deposits', title: 'How money moves', mode: 'money-network', path: 'money', pathTitle: 'Money Fundamentals',
    description: 'Follow cash, deposits and a fictional payment from South Africa to Japan.',
    minutes: 8, difficulty: 'introductory', objective: 'Distinguish cash from bank deposits and explain a currency conversion.',
    reference: 'boe-money', terms: ['deposit', 'exchange-rate', 'purchasing-power'],
    intro: 'Money gives people a unit for quoting prices, a way to pay and a way to carry purchasing power into the future. Fiat money is denominated in a currency whose unit is established through institutions rather than a promise to redeem it for a fixed quantity of a commodity.',
    context: 'Physical notes and commercial bank deposits are different claims. A deposit is an asset for you and a liability for your bank. A digital payment updates those claims through the institutions that settle it.',
    example: 'At an invented rate of 8 yen per rand, R100 converts to ¥800 before any fee or exchange-rate spread. A 1% spread lowers that amount to ¥792. Changing the rate changes what the recipient gets.',
    conclusion: 'The sending amount, fee and receiving amount can use different currencies. Check the units and whether the instruction has settled.',
    advanced: 'The model posts the principal and fee in the sender currency and funds the payout through a separate FX desk balance in the receiver currency. Reservation reduces available funds until the final state is known.',
    exercise: 'money', instructions: ['Quote a simulated ZAR payment to Aki in Japan.', 'Submit the quote and advance the financial clock to settlement.'], completion: 'A new correspondent payment settles with a positive amount credited in JPY.',
    questions: [single('What does your deposit represent on your bank’s balance sheet?', 'The bank owes the deposit to the customer, so it records a liability.', 'A liability', 'An asset', 'Equity'),
      number('At 8 yen per rand, how many yen does R100 buy before charges?', 'Multiply R100 by 8 JPY per ZAR.', 800)],
  },
  {
    id: 'real-wealth', title: 'Savings and purchasing power', mode: 'inflation', path: 'personal-finance', pathTitle: 'Personal Finance',
    description: 'Compare growth on a savings statement with the goods those savings can buy.',
    minutes: 10, difficulty: 'introductory', objective: 'Calculate simple and compound interest and interpret real purchasing power.',
    reference: 'sec-compound', terms: ['compound-interest', 'purchasing-power', 'progressive-tax', 'deposit'],
    intro: 'List income and essential expenses first. The remaining cash can fund emergency savings, debt payments or investments. Emergency savings make a sudden bill easier to handle without new debt.',
    context: 'Investment returns vary and can be negative. Diversifying spreads exposures without guaranteeing a return. Credit repayments cover interest and repay principal. With a progressive tax schedule, higher marginal rates apply only to income within the higher bands.',
    example: 'At 10% for two years, R1,000 becomes R1,200 with simple interest or R1,210 with yearly compounding. If prices rise 21% over the same period, the R1,210 buys what R1,000 bought initially.',
    conclusion: 'A larger rand balance can coexist with unchanged or lower purchasing power. Compare the same dates and account for fees, taxes and uncertainty when they apply.',
    advanced: 'For annual effective return r, constant annual inflation i and t years, real value = principal × ((1 + r) / (1 + i))ᵗ. The exercise uses the finance engine’s integer rounding and deterministic annual compounding without fees, contributions or taxes.',
    exercise: 'wealth', instructions: ['Project R1,000 at 10% return for two years.', 'Compare 0% inflation with positive inflation at the same return.'], completion: 'Two otherwise identical projections demonstrate lower real wealth under higher inflation.',
    questions: [number('How many rand does R1,000 grow to after two years at 10% compounded annually?', 'R1,000 × 1.10 × 1.10 = R1,210.', 1210), {
      id: 'risk', kind: 'multiple', prompt: 'Which can reduce inflation-adjusted savings outcomes?', options: options('Higher inflation', 'Higher account fees', 'A larger starting deposit with all else equal'),
      correct: ['1', '2'], explanation: 'Inflation erodes purchasing power and fees reduce the nominal balance. A larger opening deposit improves this illustration.' }],
  },
  {
    id: 'loan-created-deposits', title: 'A loan on both sides of the ledger', mode: 'banking', path: 'banking-policy', pathTitle: 'Banking and Monetary Policy',
    description: 'Trace deposit creation, bank capital, liquidity and delayed policy effects.',
    minutes: 12, difficulty: 'introductory', objective: 'Explain how a bank loan and the borrower’s new deposit appear together.',
    reference: 'boe-money', terms: ['deposit', 'double-entry', 'liquidity', 'policy-rate'], prerequisite: 'cash-and-deposits',
    intro: 'When a bank grants a loan and credits the borrower’s deposit, the loan is an asset and the deposit is a liability. The bank must still be able to honour payments and absorb losses.',
    context: 'A liquidity shortage concerns available cash or reserves when payments come due. A solvency problem concerns whether assets cover liabilities. Central-bank policy can influence funding costs and spending with delays. Crisis outcomes depend on the rules and obligations in place.',
    example: 'A R2,000 loan increases the loan asset and the customer deposit by R2,000 in this model. Bank equity is unchanged by this initial posting.',
    conclusion: 'A matching pair of ledger changes explains deposit creation. Capital, liquidity, affordability and expected repayment still matter.',
    advanced: 'The journal debits loans and credits the named deposit. Compare assets = liabilities + equity and inspect the toy lending constraints before drawing conclusions about the resulting liquidity.',
    exercise: 'banking', instructions: ['Open an empty fictional account for Naledi.', 'Issue a loan to that account, then trace the asset and deposit.'], completion: 'A new account and a loan with a matching deposit balance appear in balanced journals.',
    questions: [{ id: 'posting-order', kind: 'order', prompt: 'Order the loan workflow from first to last.',
      options: options('Show the higher deposit', 'Assess affordability', 'Post the loan and deposit'), correct: ['2', '3', '1'],
      explanation: 'Eligibility is checked before the journal posts. The resulting deposit is then visible.' },
      single('Which amount rises immediately alongside a new loan asset?', 'The bank creates a matching deposit liability.', 'The deposit liability', 'Equity', 'Physical notes in the vault')],
  },
  {
    id: 'signed-and-verified', title: 'From signature to verified block', mode: 'blockchain', path: 'blockchain', pathTitle: 'Blockchain and Cryptocurrency',
    description: 'Sign and relay fictional BLOCK, verify a block, and test a changed record.',
    minutes: 14, difficulty: 'intermediate', objective: 'Distinguish signing, network propagation, confirmation and validation.',
    reference: 'nist-chain', terms: ['signature', 'hash', 'consensus', 'stablecoin'],
    intro: 'A wallet controls signing keys. A signature authenticates a particular transaction against a public key. A block can commit to many transactions using a Merkle root and link to its predecessor using a hash.',
    context: 'Independent peers can receive blocks in different orders. Consensus rules describe what counts as valid and how competing branches are resolved. Proof of Work and Proof of Stake make different assumptions about participation. A stablecoin targets a value and can lose its peg.',
    example: 'After Alice signs a transfer of 1 fictional BLOCK, Bob sees a pending transaction when a peer receives it. Bob sees a confirmed balance only after accepting a valid block containing it.',
    conclusion: 'A valid signature establishes what a key authorised. A valid chain establishes what its rules accepted. Neither establishes a person’s identity or whether an off-chain claim is true.',
    advanced: 'The model uses ECDSA P-256, account nonces and a toy cumulative-work rule. A transaction commitment covers canonical signed bytes. A history change can break commitments even when it preserves visible transaction amounts.',
    exercise: 'blockchain', instructions: ['Create the disposable wallets.', 'Sign and relay a transfer, then mine and inspect the accepted block.', 'Modify its isolated copy and observe the validation result.'],
    completion: 'A signed transfer is confirmed on a replica and its altered history is rejected.',
    questions: [{ id: 'changed-block', kind: 'true-false', prompt: 'Changing a signed transfer amount preserves the original block’s transaction commitment.',
      options: [option('true', 'True'), option('false', 'False')], correct: 'false', explanation: 'A changed amount alters the committed transaction data. Independent validation rejects the inconsistent history.' },
      single('What changes when a peer accepts a valid block containing the transfer?', 'A pending transfer becomes part of the peer’s confirmed ledger history.', 'Confirmed ledger state', 'The signing key', 'The recipient’s identity')],
  },
  {
    id: 'energy-and-output', title: 'How an energy shock affects output', mode: 'global-trade', path: 'global-economy', pathTitle: 'The Global Economy',
    description: 'Compare two South African economies that start from the same simulated conditions.',
    minutes: 14, difficulty: 'intermediate', objective: 'Trace a supply disruption from energy to production, prices and employment.',
    reference: 'bea-gdp', terms: ['real-gdp', 'supply-shock', 'unemployment', 'policy-rate'],
    intro: 'GDP measures output produced over a period. Real GDP holds prices fixed in this model so production changes can be compared separately from price movements. Productivity measures output relative to inputs.',
    context: 'If a firm has less electricity available, it can produce fewer goods with the same labour and equipment. Governments can change purchases or taxes, while central banks can influence borrowing conditions. Their tools can affect other objectives and do not replace missing physical inputs.',
    example: 'If a factory produces 100 units both months but prices go from R10 to R12, nominal output rises from R1,000 to R1,200. Real output at the original price is still R1,000.',
    conclusion: 'Track production capacity, prices, hiring and trade separately. A deterioration in one indicator need not mean every other indicator moves in the same direction.',
    advanced: 'The model uses C + I + G + X − M, fixed base prices and a weighted CPI basket. Labour demand responds to real growth with a delay. Government borrowing is a financial flow rather than output.',
    exercise: 'economy', instructions: ['Compare a baseline with a South African electricity supply shock.', 'Choose an alternative interest rate and inspect the outcomes after three model months.'], completion: 'The shock branch shows an observed energy production change against the same opening economy.',
    questions: [number('At a base price of R10, what real value in rand do 100 units contribute when the current price is R12?', 'Use 100 × the fixed R10 base price.', 1000),
      single('Which measure uses the labour force as its denominator?', 'The unemployment rate divides unemployed people by the labour force.', 'The unemployment rate', 'GDP per capita', 'The price index')],
  },
  {
    id: 'landed-cost', title: 'The cost of an international shipment', mode: 'supply-chain', path: 'trade-and-supply', pathTitle: 'International Trade and Supply Chains',
    description: 'Trace commodity availability, landed costs, payment settlement and tariff trade-offs.',
    minutes: 12, difficulty: 'intermediate', objective: 'Separate freight, insurance, customs duty and the exporter’s invoice.',
    reference: 'bis-exchange', terms: ['tariff', 'exchange-rate', 'inventory', 'comparative-advantage'],
    intro: 'An export from one country is an import to another. Comparative advantage comes from differences in opportunity cost. Specialisation can reduce costs and create reliance on a narrow set of suppliers or routes.',
    context: 'A quote can bundle transport and insurance with an invoice and an import duty. Reserve currencies can make invoicing and funding easier across markets. Sanctions and export restrictions vary in scope, and transit routes do not change the trading parties in this exercise.',
    example: 'A R100 invoice with R9 freight, R1 insurance and R5 duty costs R115 before bank charges. Who legally pays the duty and who bears its economic cost are separate questions.',
    conclusion: 'Stock leaves available inventory at dispatch. The sandbox recognises both trade entries on settlement and delivery. The domestic outcome depends on exposure and the alternatives available.',
    advanced: 'The model combines a nonnegative weighted transport graph, bigint currency conversion and correspondent banking settlement. It reserves inventory and funds and posts a paired trade entry when the shipment arrives.',
    exercise: 'trade', instructions: ['Compare low and higher duties for South African platinum.', 'Dispatch the higher-duty order and advance to settlement.'], completion: 'A shipment settles and the importer and exporter record matching invoice values.',
    questions: [number('How many rand is the landed cost of R100 invoice, R9 freight, R1 insurance and R5 duty?', 'Add the four quoted amounts. The answer is R115.', 115),
      single('Which amount is held outside available stock after dispatch?', 'The exporter retains ownership while the goods are in transit, but cannot sell those same units again.', 'Goods in transit', 'Future sales tax', 'The bank’s deposit liability')],
  },
  {
    id: 'audit-evidence', title: 'Follow the hospital budget', mode: 'transparency', path: 'governance', pathTitle: 'Governance and Transparency',
    description: 'Reconcile a fictional public project and distinguish a discrepancy from evidence of tampering.',
    minutes: 13, difficulty: 'intermediate', objective: 'Check recorded payments against independently reported delivery quantities.',
    reference: 'oecd-procurement', terms: ['procurement', 'double-entry', 'hash'],
    intro: 'A public budget authorises spending. Procurement connects a documented need to a contract, an invoice, delivery and payment. Audit checks whether those records agree and investigates discrepancies.',
    context: 'Government revenue can fund public services. Weak controls can divert resources from those services and raise costs. Authorisation, independent evidence, reconciliation and inspections matter across both conventional databases and distributed records.',
    example: 'A fictional R100 million hospital budget has R60 million booked for construction and R20 million for equipment. An independent receiving note confirms only R15 million of equipment. The shortfall is a discrepancy that needs investigation.',
    conclusion: 'A reconciled budget explains where recorded money went. A matching hash shows that recorded data matches a commitment. Separate evidence establishes what was delivered.',
    advanced: 'Compare a conventional authorised journal with an independently saved Merkle commitment. Changing a stored record breaks that commitment. A false input included in the original commitment still verifies.',
    exercise: 'audit', instructions: ['Open the fictional hospital accounts and reconcile them with delivery evidence.', 'Compare a changed invoice with an independently saved commitment.', 'Record the finding supported by the books and receiving note.'],
    completion: 'Journal, delivery and commitment checks support the selected audit finding.',
    questions: [{ id: 'evidence', kind: 'scenario', prompt: 'The payment reconciles and the commitment verifies, but fewer items arrived. What does the evidence support?',
      options: options('Investigate a delivery discrepancy', 'Declare the recipient guilty of fraud', 'Treat the goods as delivered'), correct: '1',
      explanation: 'A delivery shortfall supports further inquiry. Payment and integrity checks alone cannot establish intent.' },
      number('R20 million of equipment was paid for and R15 million was independently received. What is the gap in millions of rand?', 'Subtract verified delivery value from the amount paid.', 5)],
  },
  {
    id: 'reroute-a-network', title: 'Find a route after a network failure', mode: 'computer-science', path: 'computer-science', pathTitle: 'Computer Science and Algorithms',
    description: 'Follow a weighted route, take a node offline and inspect the algorithm’s trace.',
    minutes: 11, difficulty: 'introductory', objective: 'Explain why a weighted shortest path can change after a node becomes unavailable.',
    reference: 'mit-dijkstra', terms: ['graph', 'priority-queue', 'dijkstra', 'consensus'],
    intro: 'A graph contains vertices and edges. An adjacency list stores reachable neighbours for each vertex. BFS explores by hop count and DFS follows one branch before backtracking. Dijkstra uses accumulated nonnegative edge weights.',
    context: 'Payment routing can look for the lowest cost or delay. A distributed network can instead broadcast a message to many peers. These tasks use graphs but answer different questions.',
    example: 'A → B → D costs 2 + 2 = 4. A → C → D costs 3 + 3 = 6. If B goes offline, the latter route remains reachable and is now cheapest.',
    conclusion: 'The route only optimises the selected edge weights and the given topology. It cannot infer that an offline node or hidden link is available.',
    advanced: 'BLOCKVERSE uses an adjacency list and a lazy binary min-heap with stale-entry checks. The bound is O(V + E log(E + 1)) time including the heap operations and the adjacency-list scan.',
    exercise: 'graph', instructions: ['Run Dijkstra on the initial four-node network.', 'Take B offline and rerun the same route.'], completion: 'The algorithm finds both routes and the second route excludes the offline node.',
    questions: [single('Which edge weights can this Dijkstra exercise accept?', 'Dijkstra relies on the fact that extending a path cannot lower its total weight.', 'Nonnegative weights, including zero', 'Only positive prime numbers', 'Negative weights if the graph is directed'),
      number('What is the cost of A → C → D when each leg costs 3?', 'Dijkstra adds the two weights for the selected metric.', 6)],
  },
]

export const lessons: readonly Lesson[] = drafts.map((draft) => ({
  id: draft.id, title: draft.title, mode: draft.mode, minutes: draft.minutes, difficulty: draft.difficulty,
  objectives: [{ id: 'main', description: draft.objective }],
  prerequisites: draft.prerequisite ? [{ lesson: draft.prerequisite }] : [],
  terms: draft.terms, references: [draft.reference],
  sections: [
    { title: 'Introduction', body: draft.intro }, { title: 'Real-world context', body: draft.context },
    { title: 'Worked example', body: draft.example }, ...(curriculumNotes[draft.id] ?? []), { title: 'Summary', body: draft.conclusion },
    { title: 'Advanced explanation', body: draft.advanced },
  ],
  exercise: { id: draft.exercise, instructions: draft.instructions, completion: draft.completion },
  quiz: {
    id: draft.id + '-assessment', passPercent: 100,
    questions: [...draft.questions, { id: 'practical', kind: 'practical', prompt: 'Demonstrate the simulation objective.',
      exercise: draft.exercise, explanation: draft.completion }],
  },
}))

export const paths: readonly LearningPath[] = drafts.map((draft) => ({
  id: draft.path, title: draft.pathTitle, description: draft.description,
  courses: [{ id: draft.path + '-foundations', title: draft.pathTitle + ' Foundations', description: draft.description, lessons: [draft.id] }],
}))

export const lessonById = new Map(lessons.map((lesson) => [lesson.id, lesson]))
export const quizById = new Map(lessons.map(({ quiz }) => [quiz.id, quiz]))
export const modeLesson = new Map(lessons.map((lesson) => [lesson.mode, lesson]))
modeLesson.set('global-trade', lessonById.get('energy-and-output')!)
