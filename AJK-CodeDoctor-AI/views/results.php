<?php use AjkCodeDoctor\Core\Response; ?>
<header class="page-header">
  <div>
    <h1>Scan Results</h1>
    <p><?= $scan ? Response::escape((string) $scan['project_label']) . ' · ' . Response::escape((string) $scan['scan_mode']) : 'Select a scan from history.' ?></p>
  </div>
  <?php if ($scan): ?>
    <div class="actions">
      <a href="/export?id=<?= urlencode((string) $scan['id']) ?>&amp;format=json" class="btn-secondary">Export JSON</a>
      <a href="/export?id=<?= urlencode((string) $scan['id']) ?>&amp;format=csv" class="btn-secondary">Export CSV</a>
      <a href="/export?id=<?= urlencode((string) $scan['id']) ?>&amp;format=html" class="btn-primary">Export HTML</a>
    </div>
  <?php endif; ?>
</header>

<?php if (!$scan): ?>
  <section class="card empty-state"><p>Scan record not found.</p></section>
<?php else: $s = $scan['summary']; ?>
  <section class="stats-grid">
    <div class="card"><span class="label">Files Examined</span><strong class="metric"><?= (int) $s['files_examined'] ?></strong></div>
    <div class="card"><span class="label">Passed</span><strong class="metric"><?= (int) $s['passed_count'] ?></strong></div>
    <div class="card"><span class="label">Failed</span><strong class="metric"><?= (int) $s['failed_count'] ?></strong></div>
    <div class="card"><span class="label">Warnings</span><strong class="metric"><?= (int) $s['warning_count'] ?></strong></div>
  </section>
  <section class="card">
    <table class="data-table">
      <thead><tr><th>Status</th><th>Severity</th><th>Check</th><th>File</th><th>Description</th><th>Suggested Fix</th></tr></thead>
      <tbody>
        <?php foreach ($scan['findings'] as $f): ?>
          <tr>
            <td><?= Response::escape((string) $f['status']) ?></td>
            <td><?= Response::escape((string) $f['severity']) ?></td>
            <td><?= Response::escape((string) $f['check_name']) ?></td>
            <td><code><?= Response::escape((string) $f['file_path']) ?><?= $f['line_number'] !== null ? ':' . (int) $f['line_number'] : '' ?></code></td>
            <td><?= Response::escape((string) $f['error_description']) ?></td>
            <td><?= Response::escape((string) $f['suggested_fix']) ?></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </section>
<?php endif; ?>
