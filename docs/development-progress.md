# Development progress

| Milestone | Status | Delivered |
| --- | --- | --- |
| 1. Project Foundation | Complete | Responsive shell, eight mode previews, city dataset, learning settings, event console, and static build |
| 2. Holographic Earth | Complete | WebGL 2 Earth, local Natural Earth geography, six selectable hubs, seven demo connections, camera and layer controls, and an interactive 2D fallback |
| 3. Computer Science Laboratory | Complete | Graph editor, stable min-heap, Dijkstra, BFS, DFS, reachability, deterministic broadcast and playback, geographic and abstract views, Developer Mode |
| 4. Blockchain engine | Upcoming | Canonical hashes, wallet signatures, local mining, and replicas |

Milestone 2 keeps the viewer independent of the simulation engines. The city inspector and event console describe demo topology and user interactions. The remaining roadmap is in the [README](../README.md).

Milestone 2 passed lint, strict type checking, 13 unit tests, and the production build. Chrome desktop and mobile smoke tests covered orbit and zoom, layer toggles, city selection, reduced motion, and both unavailable and lost WebGL contexts. Rendering paused when the viewer scrolled offscreen. Vite reported a size warning for the lazy 3D chunk at approximately 257 kB gzip. Broader browser and physical-device verification remains part of the release milestone.

Milestone 3 uses a single graph per lab workspace for the engine, inspector, globe, 2D map, and abstract diagram. The laboratory uses a fictional weighted network and a deterministic virtual clock for message arrivals. See the README for complexity, graph limits, and playback semantics.

Milestone 3 passed lint, strict type checking, 37 tests, and the production build. Chrome desktop and mobile smoke tests covered the existing globe, metric-dependent routes, outages and restoration, broadcast, custom editing, Developer Mode, playback cancellation on navigation, and the 2D fallback. The existing Vite size warning for the lazy 3D chunk remains.
