# BLOCKVERSE

Explore the economy. Follow the money. Understand the technology.

BLOCKVERSE is a browser-only educational lab inspired by a university Computer Science 3A supply-chain project. **Milestone 1 is the application foundation.** The eight modes preview planned missions. Simulation engines and the interactive globe are upcoming.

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
| `npm test` | Test settings persistence and dataset invariants |
| `npm run build` | Check TypeScript and create the static `dist/` output |
| `npm run preview` | Serve the production build locally |

## Foundation

- `src/app` contains the responsive shell, routed overview, previews, About page, and versioned learning settings.
- `src/data` contains the typed mode registry and the six scenario hubs. Hub roles are fictional. Geographic coordinates are approximate city-centre reference points, and currency codes indicate the local currency.
- `src/styles` contains the theme, mobile navigation, and reduced-motion styles.
- `src/assets` bundles the Earth illustration generated with the built-in image generation tool. The artwork is illustrative and uses no external geographic dataset. Interface icons come from Lucide under the ISC license.

<details>
<summary>Earth illustration prompt</summary>

Wide landscape website artwork, 1536x1024. Single cinematic stylized 3D Earth as a financial command centre hologram, shown from space, Europe Africa and Asia visible, centered sphere around 75 percent of image height, fully in frame. A deeply dark navy #07111e nearly black background with subtle small dust stars and sparse faint technical circular guide rings, rendered in restrained cool teal and cyan. Fine cyan blue stipple sample points trace recognizable continents, dramatic subtle blue atmospheric rim light and realistically textured dark oceans, unusually crisp high-end editorial CGI. Focus entirely on the globe, pure visual asset with no lettering numbers visible text labels pins routes or interface, no bright background wash, edges fade into near-black navy.

</details>

Use the city inspector to view hub coordinates. Beginner and Advanced change the depth of the mode previews. The learning level is stored locally when storage is available. Reset restores the default level, Johannesburg selection, and expanded event console. Playback controls show as inactive until a simulation engine is available.

The foundation has no backend, accounts, real transactions, market feed, or runtime service calls.

The production build was smoke-tested in headless Chrome with desktop and mobile layouts, including direct links, keyboard controls, settings persistence, and reset. Broader cross-browser verification is scheduled for the public release milestone.

## Static hosting

For Vercel or Netlify, use `npm run build` as the build command and `dist` as the output directory. Routes use URL fragments, such as `/#/modes/money-network`, so direct navigation and refresh work on static hosting without rewrite rules. The hosting provider is still open.

## Roadmap

1. Project foundation (implemented)
2. Holographic Earth with geographic assets, accessible controls, and a 2D fallback
3. Graph engine and trace playback
4. Blockchain engine and explorer
5. Global Money Network and Corruption Lab
6. Economics and banking
7. Trade, supply chain, missions, and shared world
8. Public release verification and deployment
