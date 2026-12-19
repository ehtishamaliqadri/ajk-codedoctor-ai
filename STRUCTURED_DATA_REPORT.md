# Structured Data Report — Schema.org JSON-LD

**Generator Module:** `src/seo/schemaBuilder.ts` (`buildJsonLdDocument`) & `AJK-CodeDoctor-AI/website/index.php`  
**Google Search Central Alignment:** Follows 2025–2026 Schema.org guidelines with zero fabricated ratings, reviews, or download telemetry.

---

## 1. Schema Graph Structure

Every public page outputs a single validated `<script type="application/ld+json">` block containing an `@graph` graph with consistent `@id` linking:

| Node Type | `@id` Pattern | Emitted On | Key Grounded Properties |
| :--- | :--- | :--- | :--- |
| `Organization` | `<origin>/#organization` | `/`, `/about`, `/contact`, `/` fallback | `name`, `url`, `founder` -> `#person`, `logo` (`/icon.png`), optional verified `sameAs` |
| `Person` | `<origin>/founder-ehtisham-ali-qadri#person` | `/`, `/founder-ehtisham-ali-qadri` | `name: "Ehtisham Ali Qadri"`, `jobTitle: "Founder & Original Developer"`, `description`, `url`, optional `sameAs` |
| `WebSite` | `<origin>/#website` | `/` | `name`, `url`, `description`, `publisher`, `author`, `inLanguage: "en"` |
| `SoftwareApplication` | `<origin>/#software` | `/`, `/features`, `/about`, `/download`, `/windows-desktop-application`, `/release-notes`, etc. | `applicationCategory: "DeveloperApplication"`, `softwareVersion: "0.1.0"`, `operatingSystem`, MIT `license`, free `$0` `Offer`, zero fake `aggregateRating` |
| `TechArticle` / `WebPage` | Page URL | Technical documentation & feature guides vs general pages | `headline`/`name`, `description`, `url`, `author`, `publisher`, `about` |
| `FAQPage` | Blank node (`mainEntity`) | **Strictly `/faq` only** | Maps the 16 visible Q&A items on `/faq` cleanly without hidden content |
| `BreadcrumbList` | Blank node | All 22 routes | Links `Home` -> Current Page `navLabel` |

---

## 2. Explicit Compliance Guardrails

- **No Fabricated Social Proof:** `aggregateRating` and `review` fields are intentionally excluded until authentic user reviews exist on verified platforms.
- **No `FAQPage` Spam:** `FAQPage` is omitted on 21 non-FAQ pages and attached exclusively on `/faq`, matching visible DOM accordion entries.
- **XSS-Safe Script Escaping:** `escapeJsonForScript()` escapes `<`, `>`, and `&` as Unicode sequences inside `server/seo/ssrHtml.ts`.
