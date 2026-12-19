<header class="page-header"><div><h1>Documentation</h1><p>CLI usage, architecture, and scanner limitations.</p></div></header>
<section class="card prose">
  <h2>CLI Usage</h2>
  <pre><code>php cli.php scan /path/to/project --mode=full --format=json --out=report.json</code></pre>
  <h2>Security Boundaries</h2>
  <p>AJK CodeDoctor AI never executes scanned PHP files, never runs project Composer scripts, binds to <code>127.0.0.1</code> by default, and redacts secret values from `.env` and reports.</p>
</section>
