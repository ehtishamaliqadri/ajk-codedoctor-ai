# SEO, Entity & Visibility Admin Guide

**Access Path:** Navigate to `/workbench` in browser runtime and select **SEO & Visibility** in the left navigation rail. *(Hidden automatically in the offline Windows Electron Desktop build.)*

---

## 1. Initial Setup & Authentication

1. **First-Run Claim:** If `AJK_ADMIN_PASSCODE` environment variable is empty, the panel prompts you to claim an initial passcode (`>= 8` characters). The backend stores a salted `crypto.scryptSync` hash inside `storage/seo/seo.sqlite` (`admin_auth` table).
2. **Production Secret Mode:** Set `AJK_ADMIN_PASSCODE` in your deployment environment secrets so authentication checks against `process.env.AJK_ADMIN_PASSCODE` using `crypto.timingSafeEqual`.
3. **Token Handling:** Sign-in issues a random 4-hour in-memory Bearer token held strictly in React component state (cleared on page refresh or Sign Out; never written to `localStorage` or URL parameters).

---

## 2. Admin Capabilities

- **Native SEO Audit:** Runs the BeyondSEO-inspired local crawler (`server/seo/seoAuditEngine.ts`) across `robots.txt`, `sitemap.xml`, `/workbench` privacy headers, and all 22 public routes. Supports 1-click **Export HTML** and **Export JSON**.
- **Pages & Metadata (22):** Customize `<title>`, `<meta description>`, OpenGraph tags, canonical override, or robots directive per route. Blocks accidental `noindex` on `/` unless explicitly confirmed.
- **Global & Brand Schema:** Set production `canonical_base_url`, GitHub repository slug, founder entity details (`Ehtisham Ali Qadri`), verified `sameAs` profile URLs, and `robots.txt` disallow rules.
- **Redirects (301/302):** Manage clean server redirects with automatic loop and cycle prevention.
- **Search Integrations:** Add Google Search Console verification, Bing `msvalidate.01`, GA4 Measurement ID (`G-...`), and IndexNow key tokens (no fabricated metrics when unconfigured).
