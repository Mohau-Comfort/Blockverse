# BLOCKVERSE

Explore the economy. Follow the money. Understand the technology.

BLOCKVERSE is a browser-only educational lab inspired by a university Computer Science 3A supply-chain project. **Milestone 3 adds the Computer Science Laboratory.** The overview includes the Holographic Earth, and the remaining modes preview planned missions.

## Run locally

Use Node.js 22.13+ on the 22.x line or Node.js 24+. Node.js 20.19+ on the 20.x line is also compatible with the toolchain.

```sh
npm ci
npm run dev
```

Open the local URL printed by Vite.

| Command | Purpose |
| --- | --- |
| `npm run lint` | Run ESLint, including React Hooks rules |
| `npm run typecheck` | Check strict TypeScript |
| `npm test` | Test settings, datasets, globe geometry, graph algorithms, propagation, and playback |
| `npm run build` | Check TypeScript and create the static `dist/` output |
| `npm run preview` | Serve the production build locally |

## Foundation

- `src/app` contains the responsive shell, routed overview, previews, About page, and versioned learning settings.
- `src/data` contains the typed mode registry and the six scenario hubs. Hub roles are fictional. Geographic coordinates are approximate city-centre reference points, and currency codes indicate the local currency.
- `src/components/globe` contains the lazily loaded Three.js and React Three Fiber scene, pure projection helpers, and the interactive 2D map.
- `src/engine/graph` contains the TypeScript adjacency-list graph, binary min-heap, algorithms, virtual-time propagation, and trace playback.
- `src/features/algorithms` contains the graph editor, geographic and abstract views, and Developer Mode.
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

## Static hosting

For Vercel or Netlify, use `npm run build` as the build command and `dist` as the output directory. Routes use URL fragments, such as `/#/modes/money-network`, so direct navigation and refresh work on static hosting without rewrite rules. The hosting provider is still open.

## Roadmap

See the [development progress log](docs/development-progress.md) for milestone details.

1. Project foundation (implemented)
2. Holographic Earth with geographic assets, accessible controls, and a 2D fallback (implemented)
3. Graph engine and Computer Science Laboratory (implemented)
4. Blockchain engine and explorer
5. Global Money Network and Corruption Lab
6. Economics and banking
7. Trade, supply chain, missions, and shared world
8. Public release verification and deployment
