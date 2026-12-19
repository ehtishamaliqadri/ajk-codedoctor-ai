<?php use AjkCodeDoctor\Core\Response; ?>
<header class="page-header">
  <div>
    <h1>Dashboard</h1>
    <p>Intelligent Code Analysis, Bug Detection &amp; Deployment Readiness.</p>
  </div>
  <a href="/scan" class="btn-primary">New Scan</a>
</header>

<?php if (empty($history)): ?>
  <section class="card empty-state">
    <h2>No scans recorded yet</h2>
    <p>Select a local PHP or Laravel project folder or upload a ZIP archive to run your first deterministic diagnostic scan.</p>
    <a href="/scan" class="btn-primary">Start First Scan</a>
  </section>
<?php else:
  $totalScans = count($history);
  $totalFailed = array_sum(array_map(static fn ($r) => (int) $r['failed_count'], $history));
  $totalCrit = array_sum(array_map(static fn ($r) => (int) $r['critical_count'], $history));
  $totalFiles = array_sum(array_map(static fn ($r) => (int) $r['files_examined'], $history));
?>
  <section class="stats-grid">
    <div class="card"><span class="label">Total Scans</span><strong class="metric"><?= $totalScans ?></strong></div>
    <div class="card"><span class="label">Files Examined</span><strong class="metric"><?= $totalFiles ?></strong></div>
    <div class="card"><span class="label">Failed Checks</span><strong class="metric"><?= $totalFailed ?></strong></div>
    <div class="card"><span class="label">Critical Issues</span><strong class="metric"><?= $totalCrit ?></strong></div>
  </section>
  <section class="card">
    <h2>Recent Scans</h2>
    <table class="data-table">
      <thead><tr><th>Project</th><th>Mode</th><th>Files</th><th>Passed</th><th>Failed</th><th>Critical</th><th>Date</th><th>Action</th></tr></thead>
      <tbody>
        <?php foreach (array_slice($history, 0, 10) as $row): ?>
          <tr>
            <td><?= Response::escape((string) $row['project_label']) ?></td>
            <td><?= Response::escape((string) $row['scan_mode']) ?></td>
            <td><?= (int) $row['files_examined'] ?></td>
            <td><?= (int) $row['passed_count'] ?></td>
            <td><?= (int) $row['failed_count'] ?></td>
            <td><?= (int) $row['critical_count'] ?></td>
            <td><?= Response::escape((string) $row['created_at']) ?></td>
            <td><a href="/results?id=<?= urlencode((string) $row['id']) ?>">View Report</a></td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  </section>
<?php endif; ?>
