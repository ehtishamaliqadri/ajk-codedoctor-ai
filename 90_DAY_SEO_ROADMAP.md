# 90-Day Organic Visibility & Authority Execution Roadmap — AJK CodeDoctor AI

**Owner:** Ehtisham Ali Qadri  
**Objective:** Transition AJK CodeDoctor AI from verified local technical readiness to indexed search visibility, developer citations, and measurable organic acquisition.

---

## Days 1–30: Deployment, Verification & Baseline Indexing

- **Week 1:** Provision public HTTPS hosting (`APP_URL` / `canonical_base_url`), set `AJK_ADMIN_PASSCODE`, configure verified GitHub repo slug (`github_repo`) and `social_profiles` (`sameAs`) for Ehtisham Ali Qadri.
- **Week 2:** Configure `GSC_VERIFICATION_TOKEN`, `BING_VERIFICATION_TOKEN`, `INDEXNOW_KEY`, and optional `GA4_MEASUREMENT_ID` (public routes only). Run the built-in **Native SEO Audit** against production and export the baseline audit archive.
- **Week 3:** Submit `/sitemap.xml` in Google Search Console and Bing Webmaster Tools; manually inspect `/`, `/founder-ehtisham-ali-qadri`, `/php-code-analysis`, `/laravel-code-analysis`, `/download`, and `/faq` via URL Inspection, plus validate `/workbench` `noindex` enforcement.
- **Week 4:** Run Google Rich Results Test and Schema Markup Validator on live `/`, `/founder-ehtisham-ali-qadri`, `/download`, and `/faq`; record initial CrUX / PageSpeed Insights field baseline.

---

## Days 31–60: Ecosystem Distribution & Technical Content Assets

- **Week 5:** Publish official GitHub release `v0.1.0` attaching `AJK-CodeDoctor-AI-v0.1.0.zip`, Windows portable bundle, `SHA256SUMS.txt`, and `cyclonedx-sbom.json`.
- **Week 6:** Register `AJK-CodeDoctor-AI/composer.json` on Packagist.org and submit open-source directory listings referencing canonical landing pages.
- **Week 7:** Publish engineering walkthroughs targeting high-intent queries (preventing Laravel HTTP 500 errors on cPanel; SQLi/XSS false-positive reduction) linking naturally to `/laravel-code-analysis` and `/security-vulnerability-detection`.
- **Week 8:** Review first month of GSC Search Performance queries (impressions, CTR, average position on branded & non-branded PHP/Laravel terms) and refine meta titles/descriptions in **SEO & Visibility** -> **Pages & Metadata**.

---

## Days 61–90: Authority Compounding & v0.2.0 Release Preparation

- **Week 9:** Audit internal click depth and broken links using the Native SEO Audit crawler after adding any new documentation pages.
- **Week 10:** Expand real-world PHP/Laravel fixture benchmarks and open-source community contributions (`CONTRIBUTING.md`) to earn organic technical citations.
- **Week 11:** Prepare signed Windows installer release (`v0.2.0`) if Authenticode certificate is provisioned, updating `/download`, `/changelog`, and `/release-notes` alongside IndexNow re-submission.
- **Week 12:** Conduct 90-day retrospective comparing GSC impressions, indexed pages (`22/22`), Packagist/GitHub referral downloads, and zero accidental indexing of `/workbench`.
