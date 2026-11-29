# BLOCKVERSE — Master Project Instructions

Version 1.0 | React + Vite + TypeScript | Browser-only educational simulation

## 1. Agent mandate

Build BLOCKVERSE, an interactive global economy, finance, blockchain and computer science playground. Act as a disciplined implementation engineer. Follow this specification, inspect existing code before changing it, preserve working features, and implement one milestone at a time. Do not silently change architecture or invent requirements. Ask only when a material ambiguity blocks implementation. Report assumptions, changed files, verification results and outstanding issues. Never claim tests passed unless executed. Do not implement the entire roadmap in one turn unless explicitly requested.

## 2. Product vision

Tagline: Explore the economy. Follow the money. Understand the technology.

Create a futuristic financial command centre with the educational depth of an interactive laboratory and the engagement of a strategy game. Users should learn how money moves, how banks and economies operate, how blockchain works, and where distributed systems can improve transparency. Let users experiment and draw conclusions rather than promoting cryptocurrency as universally superior.

Audience: curious beginners, students, developers and people interested in finance. Provide plain-English beginner explanations and optional advanced mathematics, algorithms and source-code explanations. Use South African examples (ZAR, Johannesburg) alongside international examples. No financial expertise required.

## 3. Non-negotiable constraints

- React, Vite and TypeScript (strict mode); no JavaScript-only rewrite.
- No backend, database, authentication, paid APIs, real wallets, real funds or blockchain network connections.
- All simulation logic executes locally in the browser. Optional versioned localStorage for settings and progress only; provide reset and graceful handling of corrupt storage.
- Use fictional balances, exchange rates, network metrics and economic scenarios, clearly labelled as simulated. Never imply live market data.
- Proposed stack: Three.js, React Three Fiber, three-globe where compatible, Tailwind CSS, Motion, Zustand, React Router, Vitest, Web Crypto API. Verify compatible versions and avoid redundant dependencies. Use npm unless an existing lockfile dictates otherwise.
- Static deployment to Vercel or Netlify; support direct navigation via SPA fallback or an explicitly documented alternative.
- No secret keys, personal financial information, tracking or external runtime services required. Bundle licensed geographic assets locally and document attribution.
- Desktop-first command centre with responsive mobile layout, keyboard controls, reduced-motion support and a usable 2D fallback for unavailable WebGL.

## 4. Legacy project context

The original Computer Science 3A project was a Java/JavaFX Supply Chain Management application. Main.java launched the UI; Home.java constructed weighted graphs and mined blocks when client names were entered; Graph.java represented vertices, edges and cost/path pairs; childVertex.java drew circles; Arrow.java drew directional links; Block.java implemented SHA-256, nonce mining and hash-link validation; CommonStyle.java and Toast.java supported presentation.

Use this as inspiration, not a literal port. The supplied graph code did not contain an actual Dijkstra implementation. Implement it independently. Improve the original chain validation to check proof-of-work and transaction rules, and separate UI from domain logic. Do not publish legacy files containing student identifiers or third-party code without permission and license review. Preserve attribution where applicable.

## 5. Visual and interaction specification

Aim for 70% cinematic financial command centre, 30% educational game. Avoid generic template dashboards and excessive neon. Use dark navy (#07111e), holographic cyan (#35d9ed), emerald (#27c99a), coral (#f47778), muted blue-grey text and translucent panels. Maintain accessible contrast. Use a clean sans-serif UI and monospace for hashes, metrics and code.

Desktop layout: top bar with mode, simulation status, play/pause, speed, reset and help; left navigation with eight modes; central 3D globe or mode-specific workspace; right inspector with controls, metrics and explanations; bottom collapsible event console. On mobile, use tabs/drawers and a compact workspace. Do not obscure the globe with unnecessary cards.

Globe: rotating Earth with accurate geographic coordinates, orbit/zoom, selectable nodes, directional animated arcs, labels, hover/focus tooltips, country or city selection and visual legends. Start with Johannesburg, London, New York, Dubai, Singapore and Tokyo; expand deliberately. Distinguish payment routes, network propagation and trade routes. Arc animation must reflect actual engine events. Offline nodes and failed transactions have text/icon indicators, not colour alone. Include loading, empty, error and disconnected states.

Landing experience: short introduction, start simulation action, mode selection and beginner/advanced toggle. Provide guided missions and free experimentation. Each mode explains what happened, why it happened, assumptions and real-world limitations. Include an About page describing the university project origins without private identifiers.

## 6. Simulation modes and acceptance criteria

### 01 — Global Money Network
- Select sender, recipient, amount, settlement system and routing metric. Show fees, conversion, recipient amount and simulated settlement time before confirmation.
- Compare conventional correspondent banking and fictional blockchain settlement without claiming either is always faster or cheaper.
- Animate graph routes and transaction lifecycle: created, validated, pending, settled or rejected. Distinguish shortest-path payment routing from peer-to-peer blockchain broadcast.
- Mission: send R10,000 from South Africa to Japan.
- Acceptance: insufficient funds and unreachable routes are rejected; balances reconcile with fees; route and displayed costs match engine results; failed transfers do not debit balances.

### 02 — Banking and Monetary Systems
- Model central bank, commercial banks, depositors and borrowers with simplified balance sheets. Demonstrate deposit creation through lending, loan repayment, interest, liquidity and capital constraints.
- Allow policy-rate adjustments and scripted liquidity or recession scenarios. Explain that policy rates influence rather than mechanically determine lending and inflation.
- Mission: stabilise a fictional economy while managing inflation and output trade-offs.
- Acceptance: accounting identities hold after each operation; invalid lending is rejected; assumptions and causal limitations are visible.

### 03 — Inflation and Wealth
- Controls for money supply, real output, velocity assumptions, supply shocks, savings rate, investment return and time horizon.
- Start with a transparent quantity-theory illustration: P1/P0 = (M1/M0)*(V1/V0)/(Y1/Y0), optionally multiplied by an explicitly assumed shock factor. Real value = nominal value / price index ratio. Compound nominal savings with documented periodicity. Distinguish price level from inflation rate and nominal from real returns.
- Show charts, scenario comparisons and purchasing power in ZAR. Do not imply fixed supply guarantees stable purchasing power or investment returns.
- Mission: preserve purchasing power over 20 simulated years.
- Acceptance: baseline is reproducible; zero/negative invalid denominators are rejected; chart values match calculations; taxes and fees are either explicitly modelled or excluded with disclosure.

### 04 — Cryptocurrency and Blockchain
- Generate disposable simulated wallets; demonstrate public/private keys, signatures, balances, transaction fees, mempool, blocks, hashes, nonce and mining difficulty.
- Use Web Crypto SHA-256 and supported signing primitives (e.g. ECDSA P-256, explicitly not Bitcoin's exact signing scheme). Use canonical serialization and integer amounts. Never request real seed phrases.
- Simulate independent node ledger copies, propagation delays, consensus, forks and confirmation. Start with clearly documented toy proof-of-work; later compare toy proof-of-stake and permissioned voting. Do not present a hash chain as a complete decentralised protocol.
- Allow tampering, invalid signatures, replay/double-spend attempts and node outages within the fictional sandbox. Explain custody, key loss, volatility, stablecoin depegging, exchange risks, taxation and regulatory restrictions.
- Mission: operate a fictional cryptocurrency called BLOCK (working token name).
- Acceptance: invalid signatures, insufficient funds, duplicate transactions, invalid proof-of-work and broken hash links are rejected; honest replicas converge under documented assumptions; mining is cancellable and does not freeze the UI.

### 05 — Corruption and Transparency
- Fictional R100 million hospital construction budget. Trace allocations, contractor payments, supplier invoices and flagged discrepancies.
- Compare a centralised ledger with audit controls against a distributed ledger with independent validators. Allow record tampering, suspicious payments and false invoices in a controlled educational scenario.
- Show what cryptographic verification detects and what requires procurement oversight, identity verification or evidence of delivery. Do not equate an immutable record with truthful input or accuse real entities.
- Mission: investigate missing public funds and explain the evidence.
- Acceptance: modified historical records are detected under the specified trust model; legitimate but fraudulent-input records can remain cryptographically valid; budget reconciles; audit findings distinguish suspicion from proof.

### 06 — Global Trade and Sanctions
- Model fictional economies, imports, exports, tariffs, exchange rates, trade restrictions, reserve currencies and payment access.
- Allow restrictions on trade links and observe effects on availability, costs, output and purchasing power under documented assumptions. Use fictional scenarios rather than current sanctions lists. Explain legal compliance and humanitarian/economic trade-offs; no instructions for evading sanctions.
- Mission: observe how a trade restriction affects interconnected economies.
- Acceptance: blocked links cannot carry restricted simulated flows; trade balances and quantities reconcile; assumptions are visible; no claim that cryptocurrency removes legal obligations.

### 07 — Supply Chain Management
- Direct successor to the Java project: manufacturers, warehouses, ports, distributors and retailers as graph vertices; transport routes as weighted edges.
- Track product batches, ownership/custody events, route costs, delays and provenance hashes. Allow disruptions, missing records and counterfeit claims.
- Mission: deliver a product at minimum simulated transport cost while maintaining traceability.
- Acceptance: shortest route matches selected nonnegative metric; unavailable edges are excluded; custody history is ordered and verifiable; physical authenticity limitations are explained.

### 08 — Computer Science Laboratory
- Interactive graph editor with add/remove nodes and edges, directed/undirected graphs, nonnegative weights for Dijkstra, configurable start/end, and offline nodes.
- Implement Dijkstra using adjacency lists and a binary min-heap; expose queue state, visited nodes, relaxations, distances, predecessors and reconstructed path. Explain O((V+E) log V) for an indexed heap or O((V+E) log E) for a lazy duplicate-entry implementation; document actual implementation. Add BFS and DFS with step traces.
- Hash playground, block inspector, network broadcast and failure experiments. Advanced mode exposes actual implementation or accurately maintained excerpts.
- Mission: restore connectivity to a disconnected network.
- Acceptance: correct results for known graphs, disconnected nodes, ties, zero-weight edges and start=end; reject negative/invalid weights for Dijkstra; no stale edges after node deletion; deterministic step playback.

## 7. Shared World Sandbox (later milestone)

Combine modes only after independent engines are tested. Model several fictional countries with currency, population, production, resources, banks, government budgets and trade links. Use a deterministic virtual clock and seeded events. Allow play/pause, step, speed, reset and reproducible scenario presets. Connect supply disruption to output and prices through explicit rules; do not imply ledger architecture directly controls inflation. Track assumptions, units and causal links. Start with independent scenarios; shared cross-mode state is not required for MVP.

## 8. Architecture and domain contracts

Suggested structure (adapt to existing repo without needless restructuring):

```text
src/
  app/                 # router, providers, application shell
  components/          # globe, layout, charts, ui
  features/            # money-network, banking, economics, cryptocurrency,
                       # corruption, global-trade, supply-chain, algorithms
  engine/              # graph, blockchain, cryptography, banking, economics,
                       # trade, network, simulation
  workers/             # cancellable mining / expensive computation
  stores/              # Zustand state and actions
  hooks/               # React integration
  types/               # shared domain types
  data/                # fictional datasets and scenario presets
  lessons/             # explanations, assumptions and mission definitions
  utils/               # formatting and common helpers
  styles/
public/                # licensed local assets
```

Domain engines must not import React, Three.js or UI stores. Prefer pure functions and immutable updates; inject clocks and randomness for tests. Use explicit domain types and discriminated unions for events and transaction status. Suggested contracts: NetworkNode(id, name, latitude, longitude, online); NetworkEdge(id, from, to, latencyMs, feeMinor, capacity, enabled); RouteResult(path, totalWeight, steps); Transaction(id, sender, recipient, amountMinor, currency, feeMinor, nonce, signature); Block(index, timestamp, previousHash, transactions, nonce, difficulty, hash); SimulationEvent(id, tick, type, payload). Refine contracts per feature, not by speculative abstraction.

Represent money in integer minor units with safe-integer bounds or bigint where necessary; document rounding and serialization. Never mix currencies without explicit conversion. Use validated positive amounts, finite numeric inputs, unique IDs and explicit errors. Keep fees and latency as separate metrics; never sum incompatible units without a documented scoring model. For blockchain, use unambiguous canonical encoding, explicit genesis rules, hash recomputation, difficulty checks, signature verification, replay protection and deterministic balance application. Validate a candidate chain against its own history and consensus rules before adoption. Keep keys ephemeral and simulation-only.

Simulation event flow: user action -> validation -> engine state transition -> event queue -> store snapshot -> UI animation/console -> educational explanation. Animations never determine ledger state. Reset must cancel pending workers and events. Avoid real-time timers as the source of financial truth.

## 9. Educational accuracy and safety

Blockchain is tamper-evident under defined assumptions, not automatically incorruptible. Centralised systems can have strong controls. Distributed systems can fail through collusion, compromised keys or governance problems. Dijkstra is an educational routing algorithm, not a universal blockchain consensus mechanism. Cryptocurrency is not inherently anonymous, tax-free, inflation-proof or immune to restrictions. South African crypto gains/income may be taxable depending on circumstances; verify current SARS guidance before publishing specific legal claims. No personalised financial advice or tax/sanctions evasion guidance. Use authoritative dated sources for real-world claims (SARS, SARB, BIS, IMF, World Bank, protocol documentation); distinguish sources from toy-model assumptions. No invented citations. Keep a sources/assumptions section per lesson.

## 10. Implementation roadmap

1. Foundation: scaffold or inspect React/Vite/TS, establish routing, theme, shell, responsive layout, mode registry, fictional data, test scripts and README. Placeholder modes must be labelled coming soon.
2. Holographic Earth: geographic assets, interactive nodes, camera controls, arcs, accessibility and fallback.
3. Graph engine: graph operations, heap, Dijkstra, BFS/DFS, trace playback and unit tests.
4. Blockchain engine: canonical hashes, wallets/signatures, transaction validation, worker mining, independent replicas, explorer and tamper demo.
5. Financial systems: Global Money Network and Corruption Lab complete vertical slices; banking comparison, fees and settlement; integrate graph and blockchain engines. This is the first public MVP together with the Algorithms Lab and Blockchain Explorer.
6. Economics and banking: inflation/wealth, balance sheets, policy scenarios and charts.
7. Global trade, supply chain, missions and shared world sandbox; add progressive lessons and local progress.
8. Public release: cross-browser testing, performance, accessibility, documentation, source attribution and static deployment.

Do not build later milestones during an earlier task. If a prerequisite is missing, implement the smallest justified prerequisite and disclose it. Keep the roadmap updated with actual status, not invented completion.

## 11. Engineering and testing standards

- Strict TypeScript, no unjustified any, descriptive names, small cohesive modules, accessible semantic HTML, consistent formatting and linting. Prefer existing conventions over needless rewrites.
- Unit tests for graph algorithms, ledger invariants, cryptographic validation, monetary arithmetic, economics calculations and deterministic events. Add integration tests for transaction flow, resets and error states. Use browser smoke tests when tooling permits; do not claim visual verification without performing it.
- Test edge cases: disconnected graphs, invalid input, duplicate IDs, insufficient balance, tampered blocks, invalid signatures, replay, cancellation, rounding, corrupt localStorage and WebGL failure.
- Establish scripts for dev, build, lint, typecheck and test. Run relevant checks after each milestone and full checks before release. Vite build alone does not replace TypeScript checking.
- Avoid unnecessary re-renders, dispose Three.js resources, cap animation workload, lazy-load heavy modes and stop background work when appropriate. Prefer bundled assets and no unnecessary external calls.
- README: setup, commands, architecture, current features, limitations, model assumptions, attribution and deployment instructions. Document any unverified or deferred items.

## 12. Token-efficient agent workflow

Read this file and only relevant source files for the requested task. Do not repeatedly scan the entire repository, dump large files, regenerate working code, or repeat this specification in responses. Plan briefly, implement focused changes, verify and summarise. Do not add dependencies without a concrete need. Do not commit, push or deploy without user instruction. Keep responses concise: implemented changes, checks run/results, blockers/assumptions, next recommended task.

## 13. First task (when explicitly requested)

Implement milestone 1 only. Inspect the repository first. If empty, scaffold React + Vite + TypeScript in the existing project root without overwriting user files. Establish the dark responsive application shell, eight-mode navigation, overview screen, typed fictional city dataset, beginner/advanced setting, event-console placeholder and test/build scripts. Provide clearly labelled placeholders for unimplemented modes. Do not fake working blockchain or economic functionality. Add README and verify lint, typecheck, tests and production build where available. Stop after milestone 1 and report results.

## 14. Decisions pending confirmation

BLOCK token name, exact geographic assets, chart library, final hosting provider, open-source license and detailed economic model calibration are provisional. Default to simple reversible choices, document them, and seek approval before consequential changes. No implementation or tests are implied by this specification itself.
