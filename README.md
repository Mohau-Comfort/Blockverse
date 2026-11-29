# BLOCKVERSE

Explore the economy. Follow the money. Understand the technology.

BLOCKVERSE is a browser-only educational lab inspired by a university Computer Science 3A supply-chain project. **BLOCKVERSE Academy** pairs lessons and assessments with the graph, finance, blockchain and global economy simulators.

## Run locally

Use Node.js 22.13+ on the 22.x line or Node.js 24+. Node.js 20.19+ on the 20.x line is also compatible with the toolchain.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite.

The favicon loader prepares the workspaces, Academy and map assets before opening the welcome page. Choose **Enter the simulator** for the interactive overview. Shared links such as `/#/academy` open directly after preparation. Rendering and individual simulations still start on demand.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Run ESLint, including React Hooks rules |
| `npm run typecheck` | Check strict TypeScript |
| `npm test` | Test settings, geography, graph algorithms, blockchain, finance and the world economy |
| `npm run build` | Check TypeScript and create the static `dist/` output |
| `npm run preview` | Serve the production build locally |

## Foundation

- `src/app` contains the responsive shell, routed overview, previews, About page, and versioned learning settings.
- `src/data` contains the typed mode registry and the six scenario hubs. Hub roles are fictional. Geographic coordinates are approximate city-centre reference points, and currency codes indicate the local currency.
- `src/components/globe` contains the lazily loaded Three.js and React Three Fiber scene, pure projection helpers, and the interactive 2D map.
- `src/engine/graph` contains the TypeScript adjacency-list graph, binary min-heap, algorithms, virtual-time propagation, and trace playback.
- `src/engine/blockchain` contains the Web Crypto primitives, account ledger, signed mempool, PoW chain, network replicas, and isolated PoS and security models.
- `src/engine/finance` contains the institutional ledgers, credit and policy rules, FX and settlement rails, tax and treasury models, and scenario clock.
- `src/engine/economics` contains country profiles, commodity production, GDP and CPI accounting, fiscal and labour dynamics, and trade orchestration. `src/features/economics` connects the engine to the existing layout, globe and event console.
- `src/features/cryptocurrency` and `src/workers` contain the wallet and explorer UI, propagation visualisation, and explicitly started mining worker.
- `src/features/algorithms` contains the graph editor, geographic and abstract views, and Developer Mode.
- `src/lessons` contains the curriculum, assessments, glossary, scenario adapters, role criteria, reference registry and versioned progress. `src/features/academy` contains the Academy and contextual learning interfaces.
- `src/styles` contains the theme, mobile navigation, and reduced-motion styles.
- `src/assets/geography` contains the bundled geographic layers. Interface icons come from Lucide under the ISC license.

Use the city inspector to view hub coordinates and incoming and outgoing demo connections. Beginner and Advanced change the depth of the mode previews. The learning level is stored locally when storage is available. Session reset restores the default level, resets the current workspace, and clears the event console.

## Holographic Earth

- Drag to orbit and scroll or pinch to zoom. With the globe focused, use the arrow keys to orbit, + or − to zoom, and Home to reset the camera. Select a visible marker or use the city inspector to centre any of the six hubs.
- Toggle nodes, connections, country outlines, and auto-rotation independently. The console keeps the latest 24 globe interactions. Reduced-motion preferences pause auto-rotation and travelling pulses. The 3D viewer uses WebGL 2 and falls back to the selectable 2D map if the view cannot initialise or loses its context. The 2D map is also available from the view switcher.
- The overview shows seven illustrative great-circle links and direction pulses. The laboratory uses the same globe to display graph availability, active execution edges, and computed paths.

### Geographic assets

Made with Natural Earth. The bundled 2048×1024 equirectangular layers use the public-domain 1:110 million data from Natural Earth vector v5.1.2. The coarse outlines follow Natural Earth’s de facto boundary convention and are for geographic orientation. [Land polygons](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_land.geojson) · [Admin 0 country outlines](https://github.com/nvkelso/natural-earth-vector/blob/v5.1.2/geojson/ne_110m_admin_0_countries.geojson) · [Terms of use](https://www.naturalearthdata.com/about/terms-of-use/)

The app runs without a backend, accounts, real transactions, market feeds, or external runtime services.

## Computer Science Laboratory

Open **Computer Science Lab** from the navigation. The geographic workspace uses six fixed city locations with editable links, names, and availability. The custom workspace supports up to 18 vertices and 72 edges. Graphs can be directed or undirected. Parallel edges are identified by ID. Custom graphs also support self-loops.

- Choose Dijkstra, breadth-first search, depth-first search, or peer-to-peer broadcast. Run, pause, resume, or advance one event at a time. Developer Mode exposes live tables, both heap-backed queues, highlighted pseudocode, and the actual TypeScript source.
- The three weight metrics are independent. Latency uses milliseconds, distance uses kilometres, and fictional transaction cost uses integer ZAR cents. All graph weights are non-negative. Missing distances represent unreachable vertices.
- A broadcast forwards the first copy at each peer. Its virtual clock uses edge latency, and equal-time deliveries use insertion order. The lab plays one message at a time. Trace speed controls presentation. Changes to graph topology or run inputs invalidate the trace.
- Directed traversal follows outgoing edges. Weak components ignore direction. Both exclude offline vertices and disabled edges. Restore Network brings existing nodes and links back online. Reload Preset also reinstates original topology. Edits live in the current lab session.
- With `V` vertices and `E` edges, Dijkstra and a single broadcast take `O(V + E log(E + 1))` time using a stable, lazy binary heap. BFS and DFS take `O(V + E)` time. Each uses `O(V + E)` space including the emitted trace. Dijkstra skips stale entries and uses first discovery to break equal-cost ties.

## Cryptocurrency laboratory

Open **Cryptocurrency** from the navigation. Use Alice to send BLOCK to Bob, mine from an online replica, then check the explorer for signatures, the inclusion proof, and the new balances. Use **Network** to replay actual relays. Partition the network, mine from nodes on opposite sides, then reconnect and synchronise to see how a replica switches branches. **Security experiments** use disposable fixtures so experiments leave the live wallet session intact.

- BLOCK is fictional. One BLOCK equals 100 base units. Ledger arithmetic uses `bigint`, and canonical UTF-8 JSON arrays encode integer amounts and nonces as decimal strings under versioned domains. Genesis grants 1,000, 600, and 300 BLOCK to the three starter wallets. Each valid PoW block adds 25 BLOCK and passes the collected fees to its miner. Pending outgoing funds are reserved, and pending credits become available on confirmation. A fresh session generates new keys and a new network identifier. Given the configured addresses and network identifier, genesis is deterministic.
- Browser Web Crypto supplies SHA-256 and ECDSA P-256. Private signing keys are non-extractable and held in memory. Public addresses are hashes of the public keys under the lab’s address domain. Bitcoin uses different signature and transaction rules. [W3C Web Cryptography](https://www.w3.org/TR/webcrypto-2/) · [Bitcoin transaction guide](https://developer.bitcoin.org/devguide/transactions.html)
- PoW accepts one to three leading hexadecimal zeros. The inclusive target is `2^(256 − 4d) − 1` at difficulty `d`. Valid blocks add `16^d` work. Equal cumulative work favours the lexicographically smaller valid tip hash. Miner selection uses fee per transfer with a hash tie-break and applies account nonces in order. Each attempt is capped at 65,536 hashes. The session has at most 31 mined blocks, six transfers per block, and 24 pending transfers per replica. Virtual timestamps advance from the parent and network clock.
- Six independent replicas use bidirectional simulated hub links. The graph engine schedules message deliveries, and each receiving replica independently validates content. Reconnecting and synchronising exchanges full candidate histories and pending transfers. A reorganisation rebuilds accounts and revalidates orphaned and pending transfers. Routing, gossip, and chain selection are separate operations. The simulation uses a fixed topology snapshot during each broadcast.
- Proof of Stake starts an isolated genesis and implements one signed, empty-block proposal per slot. Locked stake weights seeded proposer selection and signed votes. Offline stake remains in the quorum denominator. A verified wrong-parent proposal is eligible for slashing. Finalisation adds a fixed 5 BLOCK proposer reward. Slashing burns the penalty. The exercise uses a local quorum model with no forked stake chains or peer relay, and its rules differ from production Ethereum. [Ethereum proof-of-stake documentation](https://ethereum.org/developers/docs/consensus-mechanisms/pos/)
- Laboratory wallets, network state, and experiment results are session-only. Leaving the lab, switching consensus, or using session reset clears the active sandbox and stops its worker. Use localhost or HTTPS for browser cryptography.

## Financial systems

The three finance modes share bank books, payments, policy, a virtual clock, and digital-rail inventories. Navigate between modes to inspect the same balances. A 30-day model month posts scheduled instalments, savings interest, and reserve remuneration once. Playback speed changes how quickly days elapse on screen. Resetting a seed restores the fictional starting state. The crisis exercise owns separate disposable books.

- **Global Money Network.** Quote and submit a transfer from Naledi in Johannesburg to Aki in Tokyo. At the baseline, the fastest messaging route quotes JPY 79,280 for ZAR 10,000 plus ZAR 11.65 in charges. Submitted instructions reserve funds. Virtual time drives the route, receipt, and settlement. Failures release holds. Retrying the same reference returns the existing receipt. Reversals use the original booked amounts and require available funds.
- **Banking and Monetary Systems.** Open accounts, move physical cash and deposits, fund loans, and inspect the payment schedule. The toy lending tests cover 35% affordability in matching currency, 12% equity to loans, an 8% liquid asset share, and a pricing margin. Central-bank policy activates after a configurable delay. Pressure scores are conditional scenario outputs. Reserve advances and repayments change the monetary base. QE and QT exchange existing ZAR government bonds for reserves at book value. Treasury collection, expenditures, bonds, and debt service use separate mirrored ledgers.
- **Inflation and Wealth.** Compare compounded price changes, purchasing power, and different household spending baskets. Compare loan terms, contractual savings projections, and investment outcomes using a seed, volatility and fees. Configurable fictional personal brackets, VAT, and flat-rate tax examples support both fiat and digital-asset events. These figures are invented for teaching. Applicable tax law and circumstances determine actual liabilities.

### Accounting and settlement assumptions

- Fiat journals use integer minor units and balance within one institutional currency ledger. Interest, conversion and tax round to the nearest minor unit with ties away from zero. The fixed payment rounds upward and the final instalment clears the residual. JPY uses whole yen. FX quotes share one ZAR reference, and the deliberately inconsistent triangle experiment is isolated.
- The correspondent model commits both currency legs against funded FX desk balances. The sender bank aggregates modeled route charges. Dijkstra chooses the illustrative route. Messaging and settlement have separate events and time assumptions. [Swift’s explanation of its messaging role](https://www.swift.com/about-us/who-we-are)
- Compass Exchange uses a fixed fictional ZAR/BLOCK price. A Web Worker mines a real signed BLOCK transfer for the separate comparison chain. Both fiat and BLOCK snapshots commit only after validation. Its local one-confirmation exercise has no mining subsidy and uses the existing BLOCK engine. Anchor is a separate reserve-backed simulation. Token transfers preserve units, and issuance and redemption move actual simulated ZAR deposits. A stress can change the market quote and reduce backing independently.
- Currency held by the public, commercial bank vaults, reserves, and deposits represent different claims. Toy broad money is outside-bank cash plus deposits. The simplified bank-run exercise uses funded insurance with a fictional ZAR 50,000 coverage limit and transfers the failed-bank claim to the fund. Reserve lending adds liquidity and debt. Funded recapitalisation raises equity. [Bank of England on money creation](https://www.bankofengland.co.uk/quarterly-bulletin/2014/q1/money-creation-in-the-modern-economy) · [Bank of England on asset purchases](https://www.bankofengland.co.uk/monetary-policy/quantitative-easing)
- Developer Mode exposes journal postings, reconciliation, trial balances, event history and the implementation. The finance modes cover standalone calculators and conditional policy examples. The world sandbox uses its market CPI to measure purchasing power.

## Global economy sandbox

Open **Global Trade & Sanctions**. Choose an economy, advance the 30-day virtual clock, and compare its output, prices and employment with the other 12 fictional profiles. The globe uses approximate city-centre coordinates and existing Natural Earth layers. Locations and currency names serve as geographic context. Populations, market prices, institutions, trade agreements, balances and policy outcomes are scenario inputs and outputs.

1. In **Markets**, compare the supply and demand curves, set price controls or edit a recipe. Apply a commodity shock and advance the clock to see the change in production, stock and prices.
2. In **Trade and restrictions**, quote a shipment of South African platinum to Japan. Inspect the logistics path and costs before dispatch. Advance to delivery to see paired exports and imports, then repeat with a tariff, quota or fictional restriction.
3. In **Policy and labour**, change taxes, purchases, transfers, hiring response or monetary settings. Germany and France share the model’s EUR policy rate and currency quote. The CPI shown in country indicators deflates the purchasing-power example.

### Model assumptions and limits

- **Production and GDP.** The engine posts monthly `C + I + G + X − M` using final uses and net inventory change. Intermediate inputs reduce inventory or available service output. Government purchases include public services and infrastructure inputs. Transfers, asset trades and loan issuance are financial flows. A fixed starting price for each product values real GDP. Nominal GDP uses closing model prices and a common ZAR reference. Bilateral trade uses the dispatch invoice and an inventory valuation adjustment that keeps trade prices from creating artificial production. GDP records a period’s output. Debt represents an outstanding stock. The model omits national wealth and the current account. [BEA expenditure approach](https://www.bea.gov/news/blog/2025-06-03/expenditures-approach-measuring-gdp)
- **Markets, prices and work.** Prices approach a bounded cost and demand anchor with a maximum 18% adjustment per month before binding price controls. Recipes consume intermediate goods in order and electricity cannot be carried forward. The fixed consumer basket weights wheat 18%, maize 14%, electricity 18%, transport 20% and housing 30%. Labour responses move gradually toward a target based on output growth and productivity. Unemployment is measured against the labour force. Recruitment gaps are a proxy for unfilled jobs and occupational matching is outside the model. [ILOSTAT labour force statistics](https://ilostat.ilo.org/databases/lfs/description/)
- **Trade and settlement.** The graph uses illustrative great-circle cost and latency weights. The importer reserves invoice funds and charges in its home currency. Goods leave available stock at dispatch and remain owned by the exporter in transit. Delivery, payment and both trade entries occur at the same monthly close. Rejected orders release the reservation and return stock. The world uses the existing finance engine, its own bank books and clock, and the blockchain engine’s SHA-256 and Merkle code for receipt commitments. A digest records a model receipt and cannot establish that physical goods were delivered. Trade diversion is tested by comparing permitted suppliers. The workspace uses manually booked orders and has no automatic global trade optimiser.
- **Tariffs, restrictions and reserves.** The importer pays quoted duties. The exporter concession, demand response and price effect are simplified assumptions. Restrictions act on the trade parties and can be scoped to products, sectors or banks. The food exemption affects fictional wheat and maize orders. A bilateral asset freeze restricts payments and leaves ownership intact. Exchange quotes use one ZAR reference and move by at most 7% per close under the floating rule. Managed settings use USD reserves to damp the movement. Currency depreciation changes a relative currency price. CPI measures the price of the domestic model basket. The USD is widely used for invoicing, reserves and funding. The sandbox also settles in other currencies. [United Nations humanitarian exemption resolution](https://mandates.un.org/mandate/S/RES/2664%282022%29) · [BIS on the international use of currencies](https://www.bis.org/publications/qr-202406/international-finance-through-lens-bis-statistics-global-reach-currencies)
- **Fiscal accounts and session scope.** The fiscal ledger uses local currency and double-entry postings. A GDP-based tax proxy, duties, public purchases, transfers and bond interest determine the budget balance. Cash shortfalls trigger funding at par. Surpluses retire principal. Debt-to-GDP uses the latest month annualised. Sovereign books model aggregate cash flows and have no bond market, debt maturity ladder or individual household counterparties. The world has a 120-month horizon and resets from the top bar. Other labs keep their own session.

## BLOCKVERSE Academy

Open **Academy** from the navigation or choose **Learn about this simulation** from a mode’s top bar. The optional tour can be skipped or resumed. The initial curriculum has one complete foundation lesson in each of the eight paths. Every lesson includes a worked example, an isolated engine exercise, an assessment and source links. Advanced adds model details. Developer adds implementation excerpts and event traces.

- **Learn by doing.** Send simulated ZAR to Japan, open a fictional account and issue a loan, compare inflation-adjusted savings, sign and confirm BLOCK, test an energy shock, book a trade, reconcile a hospital budget, or reroute around an offline graph node. Practical assessment items use verified engine outcomes. Closing a contextual lesson keeps the original workspace mounted. Automatic graph and finance playback resumes when the lesson closes.
- **Compare decisions.** Eight role challenges score documented objectives against simulated outcomes. The comparison lab uses independent case states for rate, tariff, fiscal, route, settlement, audit, saving and borrowing experiments. Historical readings link to verified sources and describe which parts of the examples are fictional.
- **Keep your progress locally.** The dashboard shows completed lessons, recent results and informal achievements. JSON export and validated import move educational records between browsers. Use **Reset progress** in Academy to clear them. Local progress has no automatic sync. Wallets, keys and simulation balances are excluded from progress files.
- **Scope.** The proposed 76-lesson expansion remains open. The hospital audit and supply-chain challenges are isolated Academy scenarios. The standalone Corruption and Transparency and Supply Chain Management routes remain previews. Historical material provides context for simplified exercises, and the scenarios do not provide financial advice or reproduce historical outcomes.

## Netlify deployment

Connect the repository to Netlify. [The build configuration](netlify.toml) uses Node 22, runs `npm run build`, and publishes `dist/`. For a manual deploy, run `npm ci` and `npm run build`, then upload `dist/`. Hash routes such as `/#/academy` work on refresh without a catch-all rewrite. [Netlify build configuration](https://docs.netlify.com/build/configure-builds/file-based-configuration/)

Vite copies [the security headers](public/_headers) into `dist/` for both deployment methods. The Content Security Policy limits scripts, styles, workers, and connections to the site origin and blocks framing. Keep HTTPS enabled for Web Crypto. The app requires no environment variables or credentials. Keep any deployment credentials out of the repository and browser bundle, and enable MFA on the accounts that manage the repo and site. [Netlify custom headers](https://docs.netlify.com/manage/routing/headers/)

## Roadmap

1. Project foundation (implemented)
2. Holographic Earth with geographic assets, accessible controls, and a 2D fallback (implemented)
3. Graph engine and Computer Science Laboratory (implemented)
4. Blockchain engine, explorer, and cryptocurrency laboratory (implemented)
5. Financial systems across Global Money Network, Banking and Monetary Systems, and Inflation and Wealth (implemented to the Milestone 5 brief)
6. Global economy sandbox, markets, trade settlement and policy experiments (implemented from the available brief)
7. Interactive Learning (verified initial Academy curriculum, challenges and comparisons)
8. Netlify configuration and pre-deployment checks (live deployment pending)
