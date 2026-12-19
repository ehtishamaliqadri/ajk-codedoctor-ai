<?php
/**
 * AJK CodeDoctor AI — Local Web UI Layout
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */
use AjkCodeDoctor\Core\Response;
?><!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>AJK CodeDoctor AI — Local Scanner</title>
  <link rel="stylesheet" href="/assets/css/app.css">
</head>
<body>
  <div class="shell">
    <aside class="sidebar">
      <div class="brand">
        <strong>AJK CodeDoctor AI</strong>
        <span>v<?= Response::escape($app_version) ?></span>
      </div>
      <nav class="nav">
        <a href="/" class="<?= ($activePage ?? '') === 'dashboard' ? 'active' : '' ?>">Dashboard</a>
        <a href="/scan" class="<?= ($activePage ?? '') === 'scan' ? 'active' : '' ?>">New Scan</a>
        <a href="/history" class="<?= ($activePage ?? '') === 'history' ? 'active' : '' ?>">Scan History</a>
        <a href="/docs" class="<?= ($activePage ?? '') === 'docs' ? 'active' : '' ?>">Documentation</a>
        <a href="/about" class="<?= ($activePage ?? '') === 'about' ? 'active' : '' ?>">About</a>
      </nav>
      <div class="sidebar-foot">
        <button type="button" id="themeToggle" class="btn-secondary">Toggle Theme</button>
        <p class="copyright">Created &amp; Developed by<br><strong>Ehtisham Ali Qadri</strong></p>
      </div>
    </aside>
    <main class="main-content">
      <?= $content ?>
      <footer class="footer">
        <span>Copyright &copy; 2026 Ehtisham Ali Qadri. All Rights Reserved.</span>
        <span>Local-only mode (127.0.0.1)</span>
      </footer>
    </main>
  </div>
  <script src="/assets/js/app.js"></script>
</body>
</html>
