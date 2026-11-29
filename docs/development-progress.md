# Development progress

| Milestone | Status | Delivered |
| --- | --- | --- |
| 1. Project Foundation | Complete | Responsive shell, eight mode previews, city dataset, learning settings, event console, and static build |
| 2. Holographic Earth | Complete | WebGL 2 Earth, local Natural Earth geography, six selectable hubs, seven demo connections, camera and layer controls, and an interactive 2D fallback |
| 3. Computer Science Laboratory | Complete | Graph editor, stable min-heap, Dijkstra, BFS, DFS, reachability, deterministic broadcast and playback, geographic and abstract views, Developer Mode |
| 4. Blockchain engine and BLOCK lab | Complete | Web Crypto wallets and signatures, ledger and mempool, worker mining, independent replicas, fork choice and reorganisation, explorer and Merkle proofs, isolated security and stake exercises |
| 5. Financial systems | Upcoming | Global Money Network and Corruption Lab |

Milestone 2 keeps the viewer independent of the simulation engines. The city inspector and event console describe demo topology and user interactions. The remaining roadmap is in the [README](../README.md).

Milestone 2 passed lint, strict type checking, 13 unit tests, and the production build. Chrome desktop and mobile smoke tests covered orbit and zoom, layer toggles, city selection, reduced motion, and both unavailable and lost WebGL contexts. Rendering paused when the viewer scrolled offscreen. Vite reported a size warning for the lazy 3D chunk at approximately 257 kB gzip. Broader browser and physical-device verification remains part of the release milestone.

Milestone 3 uses a single graph per lab workspace for the engine, inspector, globe, 2D map, and abstract diagram. The laboratory uses a fictional weighted network and a deterministic virtual clock for message arrivals. See the README for complexity, graph limits, and playback semantics.

Milestone 3 passed lint, strict type checking, 37 tests, and the production build. Chrome desktop and mobile smoke tests covered the existing globe, metric-dependent routes, outages and restoration, broadcast, custom editing, Developer Mode, playback cancellation on navigation, and the 2D fallback. The existing Vite size warning for the lazy 3D chunk remains.

Milestone 4 uses fictional, disposable sessions. Proof of Work uses independent replicas and validates cumulative work. Proof of Stake demonstrates signed one-slot quorum and slashing on a separate chain. The README documents base units, issuance rules, virtual transport, and the mining and session limits.

Milestone 4 passed lint, strict type checking, all 70 tests, and the production build. Chrome verified signed transfers, the production mining worker and cancellation, globe relays, the explorer and Merkle proofs, security experiments, consensus switching, stake quorum and slashing, mobile layout, and Algorithms Lab playback. Vite still reports the existing size warning for the lazy 3D chunk.
