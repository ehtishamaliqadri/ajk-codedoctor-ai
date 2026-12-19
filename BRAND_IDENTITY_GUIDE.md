# Official Brand Identity Guide — AJK CodeDoctor AI

## 1. Canonical Brand & Entity Definitions

- **Official Product Name:** `AJK CodeDoctor AI` (always capitalize `AJK`, `CodeDoctor`, and `AI` consistently; avoid `Code Doctor` with a space in canonical titles).
- **Founder & Original Developer:** `Ehtisham Ali Qadri`
- **Official Product Category:** AI-Assisted Code Analysis, Bug Detection, Security Analysis and Software Quality Tool
- **Software License:** MIT License (`Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.`)
- **Initial Release Version:** `v0.1.0`

---

## 2. Attribution Rules & Boundaries

1. **Where Attribution Appears Naturally:**
   - Website Footer (`Created & Developed by Ehtisham Ali Qadri`)
   - `/about` and `/founder-ehtisham-ali-qadri` pages
   - Product Workbench sidebar & `About` view
   - Documentation headers (`README.md`, `CHANGELOG.md`, `RELEASE_NOTES.md`, `SECURITY.md`)
   - `Organization`, `Person`, and `SoftwareApplication` Schema.org JSON-LD (`founder`, `author`)
   - `<meta name="author" content="Ehtisham Ali Qadri" />` and `<meta name="publisher" content="AJK CodeDoctor AI" />`
2. **Strict Anti-Spam Guardrails:**
   - Never inject the founder's name unnaturally into unrelated technical paragraphs or code documentation just to inflate density.
   - Never claim Ehtisham Ali Qadri created third-party tools or libraries (e.g., BeyondSEO by Muhammad Tahir Ashraf, Electron, React, sql.js, JSZip, Express, PHPStan). Preserve all upstream notices cleanly.

---

## 3. Visual & UI Identity Tokens

- **Design Tokens:** Precision slate surfaces (`#f8fafc` light / `#020617` dark), cobalt trust primary (`#1d4ed8` / `#2563eb`), `Plus Jakarta Sans` display headings, `DM Sans` body copy, and `JetBrains Mono` technical/CLI snippets.
- **Application Icons (`build/icon.png`, `build/icon.ico`):** Generated deterministically via `scripts/generate-icon.ts` — cobalt shield emblem on deep slate background with medical/code cross mark, served at `/icon.png` and `/favicon.ico`.
