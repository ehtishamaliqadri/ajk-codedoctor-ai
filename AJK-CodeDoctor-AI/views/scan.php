<?php use AjkCodeDoctor\Core\Response; ?>
<header class="page-header">
  <div>
    <h1>New Local Project Scan</h1>
    <p>Source code is inspected locally and never transmitted to external servers.</p>
  </div>
</header>

<?php if (!empty($error)): ?>
  <div class="alert-error"><?= Response::escape((string) $error) ?></div>
<?php endif; ?>

<form method="post" action="/scan" enctype="multipart/form-data" class="card form-stack">
  <input type="hidden" name="csrf_token" value="<?= Response::escape($csrf_token) ?>">
  <label>
    <span>Project Label</span>
    <input type="text" name="project_label" placeholder="e.g. Storefront Laravel App" required>
  </label>
  <label>
    <span>Local Project Directory Path</span>
    <input type="text" name="local_path" placeholder="/path/to/your/php-project">
  </label>
  <label>
    <span>Or Upload Project ZIP Archive (Max 50 MB, ZIP Slip Protected)</span>
    <input type="file" name="project_zip" accept=".zip">
  </label>
  <label>
    <span>Scan Mode</span>
    <select name="scan_mode">
      <option value="full">Full Scan (All 14 Analyzers)</option>
      <option value="quick">Quick Scan (Syntax, Env, High-Risk Security)</option>
      <option value="php">PHP Scan (Syntax, Static Bugs, Version, Quality)</option>
      <option value="laravel">Laravel Scan (Structure, Env, Composer, Deployment)</option>
      <option value="security">Security Scan (OWASP Static Rules &amp; Permissions)</option>
      <option value="deployment">Deployment Scan (cPanel / Apache / Nginx Readiness)</option>
    </select>
  </label>
  <button type="submit" class="btn-primary">Run Local Scan</button>
</form>
