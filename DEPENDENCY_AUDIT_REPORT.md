# Dependency Audit Report & SBOM Summary — AJK CodeDoctor AI

**Founder & Original Developer:** Ehtisham Ali Qadri  
**Copyright © 2026 Ehtisham Ali Qadri. All Rights Reserved.**

---

## 1. Runtime vs. Build-Time Dependency Separation

`electron-builder.yml` excludes `node_modules/**` (`!node_modules/**`) from the packaged desktop `app.asar`. Only Vite's tree-shaken frontend bundle (`dist/`) and esbuild's CJS Electron bundles (`dist-electron/main.cjs`, `preload.cjs`, `sql-wasm.wasm`) ship in production desktop builds.

### Direct Runtime Dependencies (`dependencies`)

| Package | Version | Purpose | Vulnerability Advisories (`bun audit`) |
| --- | --- | --- | --- |
| `express` | `4.22.3` | Local web mode REST API server (`server.ts`) | **0 advisories** |
| `jszip` | `3.10.2` | In-memory ZIP extraction & release export | **0 advisories** |
| `lucide-react` | `0.546.0` | UI SVG icons (tree-shaken by Vite) | **0 advisories** |
| `react` / `react-dom` | `19.0.1` | Desktop & web workbench UI | **0 advisories** |
| `sql.js` | `1.17.0` | Pure-WASM SQLite engine for Electron desktop history | **0 advisories** |

### Development / Build-Time Dependencies (`devDependencies`)

- `bun audit` flagged **26 advisories** (21 high, 5 moderate: `tar@7.5.24`, `glob@7.2.3`, `minimatch`, `semver`) located **solely** inside build-time `devDependencies` (`electron > @electron/get` and `electron-builder > app-builder-lib > dmg-builder`).
- None of those build-time packages ship inside `dist/`, `dist-electron/`, or `release/win-unpacked/resources/app.asar`, nor do they process untrusted end-user input at runtime.

## 2. Software Bill of Materials (SBOM)

A machine-readable CycloneDX v1.5 SBOM covering all 23 declared npm + Composer components (with exact installed versions from `node_modules`) is generated via `npx tsx scripts/generate-sbom.ts` and committed at **`/SBOM.cdx.json`**.
