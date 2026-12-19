<?php use AjkCodeDoctor\Core\Response; ?>
<header class="page-header">
  <div>
    <h1>Scan History</h1>
    <p>Stored locally in SQLite without saving project source code or secrets.</p>
  </div>
  <?php if (!empty($history)): ?>
    <form method="post" action="/history/clear" onsubmit="return confirm('Clear all scan history?');">
      <input type="hidden" name="csrf_token" value="<?= Response::escape($csrf_token) ?>">
      <button type="submit" class="btn-secondary">Clear All History</button>
    </form>
  <?php endif; ?>
</header>
<section class="card">
  <?php if (empty($history)): ?>
    <p>No scan history entries yet.</p>
  <?php else: ?>
    <table class="data-table">
      <thead><tr><th>Project</th><th>Mode</th><th>Files</th><th>Failed</th><th>Warnings</th><th>Date</th><th>Actions</th></tr></thead>
      <tbody>
        <?php foreach ($history as $row): ?>
          <tr>
            <td><?= Response::escape((string) $row['project_label']) ?></td>
            <td><?= Response::escape((string) $row['scan_mode']) ?></td>
            <td><?= (int) $row['files_examined'] ?></td>
            <td><?= (int) $row['failed_count'] ?></td>
            <td><?= (int) $row['warning_count'] ?></td>
            <td><?= Response::escape((string) $row['created_at']) ?></td>
            <td class="actions">
              <a href="/results?id=<?= urlencode((string) $row['id']) ?>">Open</a>
              <form method="post" action="/history/delete" style="display:inline">
                <input type="hidden" name="csrf_token" value="<?= Response::escape($csrf_token) ?>">
                <input type="hidden" name="scan_id" value="<?= Response::escape((string) $row['id']) ?>">
                <button type="submit" class="btn-link">Delete</button>
              </form>
            </td>
          </tr>
        <?php endforeach; ?>
      </tbody>
    </table>
  <?php endif; ?>
</section>
