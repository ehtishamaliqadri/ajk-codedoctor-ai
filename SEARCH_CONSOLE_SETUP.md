# Google Search Console & Bing Webmaster Setup Guide

**Current Status:** `Pending External Verification` — ready for 1-step activation once AJK CodeDoctor AI is deployed on a live public domain.

---

## 1. Google Search Console (GSC)

1. Deploy the Express + Vite server (`npm run build && npm start`) or standalone PHP website (`AJK-CodeDoctor-AI/website/`) on your verified HTTPS domain.
2. Open `/workbench` -> **SEO & Visibility** -> **Global & Brand Schema** and set **Canonical Base Origin URL** to your exact live domain (e.g., `https://ajkcodedoctor.com`).
3. In Google Search Console, add your domain or URL prefix property and choose the **HTML tag** verification method.
4. Copy only the `content="..."` token value and enter it in either:
   - `GSC_VERIFICATION_TOKEN` environment variable, OR
   - `/workbench` -> **SEO & Visibility** -> **Search Integrations** -> **Google Search Console**.
5. Save settings, click **Verify** in GSC (which inspects SSR `<meta name="google-site-verification" ...>` served by `server/seo/ssrHtml.ts`), and submit:
   - `https://<your-domain>/sitemap.xml`
6. Confirm via GSC URL Inspection that `/workbench` returns `noindex` and is excluded from indexing.

---

## 2. Bing Webmaster Tools & IndexNow

1. Copy your Bing `<meta name="msvalidate.01" content="..." />` token into `BING_VERIFICATION_TOKEN` or **Search Integrations**.
2. Optionally set a 32-character alphanumeric `INDEXNOW_KEY`; Express automatically serves `https://<your-domain>/<INDEXNOW_KEY>.txt` with `text/plain` content matching the key.
