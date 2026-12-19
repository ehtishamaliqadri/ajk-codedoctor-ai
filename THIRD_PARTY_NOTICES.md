# Third-Party Notices & Open-Source Attributions

AJK CodeDoctor AI incorporates or adapts the following third-party software and open-source references. Ownership of each third-party component remains strictly with its respective copyright holders.

---

## Runtime Dependencies (`package.json`)

| Package | Version Range | License | Purpose |
| :--- | :--- | :--- | :--- |
| `express` | `^4.21.2` | MIT | HTTP server, REST API routing, static asset serving |
| `jszip` | `^3.10.2` | MIT OR GPL-3.0-or-later (used under MIT) | Hardened in-memory ZIP extraction and release archive export |
| `lucide-react` | `^0.546.0` | ISC | Vector UI iconography |
| `react` | `^19.0.1` | MIT | Frontend user interface library |
| `react-dom` | `^19.0.1` | MIT | React DOM renderer |
| `sql.js` | `^1.17.0` | MIT | SQLite compiled to WebAssembly (fallback when native `node:sqlite` is absent, e.g., Electron) |

## Key Build & Packaging Tooling (`devDependencies`)

| Package | Version Range | License | Purpose |
| :--- | :--- | :--- | :--- |
| `vite` | `^8.3.0` | MIT | Frontend bundler & dev server |
| `tailwindcss` / `@tailwindcss/vite` | `^4.3.3` | MIT | Utility-first CSS framework |
| `typescript` | `^7.0.2` | Apache-2.0 | Static type checking |
| `esbuild` | `^0.28.0` | MIT | Electron main/preload bundling |
| `tsx` | `^4.21.0` | MIT | TypeScript runtime execution |
| `electron` | `^45.8.2` | MIT | Cross-platform desktop runtime |
| `electron-builder` | `^26.18.0` | MIT | Windows / Linux / macOS desktop packaging |
| `autoprefixer` | `^10.4.21` | MIT | PostCSS vendor prefixing |

## Referenced Open-Source Methodology

### BeyondSEO (`https://github.com/beyondtahir/beyondseo`)
- **License:** MIT License
- **Attribution:** SEO/AEO/GEO audit discipline mapping, conservative evidence-based reputation principles, honest measurement boundaries, and 30/60/90-day remediation structures in `server/seo-intel/` are inspired by and aligned with the MIT-licensed BeyondSEO project concepts. All server/UI code in AJK CodeDoctor AI is implemented natively in TypeScript/React.

## Optional External Services (Not Bundled)

- **Google PageSpeed Insights API / CrUX:** Optional; requires user-supplied API key configured server-side.
- **Google Gemini / OpenAI / Anthropic / Research APIs:** Optional; requires administrator-configured credentials.
- **Playwright / Chromium:** Optional; not bundled in the web release archive. Must be installed separately on the host if headless JavaScript rendering is required.
