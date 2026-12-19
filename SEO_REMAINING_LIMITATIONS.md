# Remaining SEO Limitations & External Dependencies

This report documents every technical and operational boundary that cannot be completed automatically within an unhosted local build (`http://127.0.0.1:3000`)—following BeyondSEO's evidence-led `measurement-boundaries.md` standard.

---

## 1. Pending External Domain & Search Engine Dependencies

| Dependency | Current State | Required Action |
| :--- | :--- | :--- |
| Public HTTPS Domain & Hosting | Running locally on `127.0.0.1:3000` | Deploy Node/Express (`npm start`) or PHP (`AJK-CodeDoctor-AI/website/`) on a public HTTPS domain and update `canonical_base_url`. |
| Google Search Console & Bing Verification | Ready via `GSC_VERIFICATION_TOKEN` / `BING_VERIFICATION_TOKEN` | Claim live domain property, paste verification tokens, and submit `/sitemap.xml`. |
| Google Analytics 4 (GA4) | Disabled until `G-...` ID configured | Create GA4 Web stream and configure `GA4_MEASUREMENT_ID` (public routes only). |
| GitHub Repository & Release Links | Empty by default (no placeholder URL rendered) | Set your real verified GitHub repository path inside **SEO & Visibility** -> **Global & Brand Schema** and add verified `sameAs` URLs for Ehtisham Ali Qadri. |
| Field Core Web Vitals (CrUX / PageSpeed) | Localhost timing measured only | Run live PageSpeed Insights / CrUX field measurement after public CDN/HTTPS deployment. |
| External Search Demand & Backlink Graph | Not integrated locally | Export keyword volume/rank reports from GSC, Ahrefs, or Semrush after public launch. |

---

## 2. Pre-Existing Baseline Codebase Observations

- **Standalone PHP vs. Node SSR Divergence:** The full Express server serves 22 canonical slash routes (`/php-code-analysis`, `/founder-ehtisham-ali-qadri`, etc.), whereas the lightweight PHP shared-hosting fallback (`AJK-CodeDoctor-AI/website/index.php`) handles 12 `?page=` routes unless Apache `mod_rewrite` / Nginx rewrite rules are configured to map clean paths.
- **Unsigned Windows Desktop Binaries:** Windows installers remain unbuilt in Linux environments and unsigned until built on Windows with an OV/EV Authenticode code-signing certificate configured in CI (`CODE_SIGNING_GUIDE.md`); documented transparently on `/download` and `/troubleshooting`.
