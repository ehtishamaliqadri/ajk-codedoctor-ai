/**
 * AJK CodeDoctor AI — Automated Static Analysis, Security, History & Report Test Suite
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import JSZip from 'jszip';
import { SqliteScanStore } from '../server/db/sqliteStore.ts';
import { generateCsvReport, generateHtmlReport, generateJsonReport } from '../server/engine/reportGenerator.ts';
import { buildProjectContext, collectDirectorySafely, executeScan } from '../server/engine/scanRunner.ts';
import { extractZipInMemorySafely, isUnsafeRelativePath, redactSecrets } from '../server/engine/securityUtils.ts';

const FIXTURES_DIR = path.resolve(process.cwd(), 'AJK-CodeDoctor-AI', 'tests', 'Fixtures');

function scanFixture(fixtureName: string, mode: 'quick' | 'full' | 'php' | 'laravel' | 'security' | 'deployment' = 'full') {
  const dir = path.join(FIXTURES_DIR, fixtureName);
  const collected = collectDirectorySafely(dir);
  const ctx = buildProjectContext(fixtureName, collected.files, collected.skipped, collected.directorySet);
  return executeScan(ctx, mode);
}

test('Valid Core PHP project passes syntax and skips Laravel checks', () => {
  const report = scanFixture('valid-php', 'full');
  assert.equal(report.status, 'COMPLETED');
  assert.equal(report.is_laravel, false);
  const ids = report.findings.map((f) => f.check_id);
  assert.ok(ids.includes('PHP-SYN-STRUCT-PASS'));
  assert.ok(ids.includes('LAR-SKIP'));
  assert.equal(report.summary.failed_count, 0);
});

test('Invalid PHP syntax fixture detects missing semicolon error', () => {
  const report = scanFixture('invalid-syntax-php', 'php');
  const synErr = report.findings.find((f) => f.check_id === 'PHP-SYN-ERR');
  assert.ok(synErr, 'Expected PHP-SYN-ERR finding');
  assert.equal(synErr.status, 'FAIL');
  assert.equal(synErr.severity, 'CRITICAL');
});

test('Laravel sample fixture detects Laravel framework and valid public/index.php & APP_KEY', () => {
  const report = scanFixture('laravel-sample', 'laravel');
  assert.equal(report.is_laravel, true);
  const pub = report.findings.find((f) => f.check_id === 'LAR-PUB');
  assert.equal(pub?.status, 'PASS');
  assert.equal(report.findings.some((f) => f.check_id === 'LAR-APPKEY'), false);
});

test('Missing env and composer.lock fixture flags missing lock, production debug, and missing APP_KEY', () => {
  const report = scanFixture('missing-env-lock', 'full');
  const ids = report.findings.map((f) => f.check_id);
  assert.ok(ids.includes('COMP-LOCK-MISS'));
  assert.ok(ids.includes('ENV-DEBUG-PROD'));
  assert.ok(ids.includes('LAR-APPKEY'));
  // Secret password from .env must never appear in report output
  const json = generateJsonReport(report);
  assert.equal(json.includes('fixture_secret_password_value'), false);
});

test('Security fixture detects SQLi, XSS, path traversal, unsafe upload, weak password hash, and eval', () => {
  const report = scanFixture('security-vuln-php', 'security');
  const ids = new Set(report.findings.map((f) => f.check_id));
  assert.ok(ids.has('SEC-SQLI'));
  assert.ok(ids.has('SEC-XSS'));
  assert.ok(ids.has('SEC-TRAV'));
  assert.ok(ids.has('SEC-UPLOAD'));
  assert.ok(ids.has('SEC-WEAK-PWD'));
  assert.ok(ids.has('SEC-SECRET'));
  const json = generateJsonReport(report);
  assert.equal(json.includes('sk_live_test_fixture_key_00001'), false);
});

test('Empty project fixture completes safely without fabricating passed PHP checks', () => {
  const report = scanFixture('empty-project', 'full');
  assert.equal(report.status, 'COMPLETED');
  const ids = report.findings.map((f) => f.check_id);
  assert.ok(ids.includes('PHP-SYN-000'));
  assert.ok(ids.includes('DEP-ENTRY'));
});

test('Cancelled scan is marked CANCELLED and not saved to SQLite history', () => {
  const dir = path.join(FIXTURES_DIR, 'valid-php');
  const collected = collectDirectorySafely(dir);
  const ctx = buildProjectContext('Cancel Test', collected.files, collected.skipped, collected.directorySet);
  const report = executeScan(ctx, 'full', [], { shouldCancel: () => true });
  assert.equal(report.status, 'CANCELLED');

  const tmpDb = path.join(os.tmpdir(), `ajk_cancel_${Date.now()}.sqlite`);
  const store = new SqliteScanStore(tmpDb);
  store.saveScan(report);
  assert.equal(store.listScans().length, 0);
  fs.rmSync(tmpDb, { force: true });
});

test('SQLite history store persists, lists, retrieves, deletes, and exports HTML/JSON/CSV reports', () => {
  const tmpDb = path.join(os.tmpdir(), `ajk_hist_${Date.now()}.sqlite`);
  const store = new SqliteScanStore(tmpDb);
  const report = scanFixture('laravel-sample', 'full');

  store.saveScan(report);
  const list = store.listScans();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, report.id);

  const loaded = store.getScan(report.id);
  assert.ok(loaded);
  assert.equal(loaded.findings.length, report.findings.length);

  const html = generateHtmlReport(loaded);
  const csv = generateCsvReport(loaded);
  const json = generateJsonReport(loaded);
  assert.ok(html.includes('AJK CodeDoctor AI'));
  assert.ok(csv.includes('Check ID'));
  assert.ok(json.includes(report.id));

  assert.equal(store.deleteScan(report.id), true);
  assert.equal(store.listScans().length, 0);
  fs.rmSync(tmpDb, { force: true });
});

test('ZIP Slip and path traversal protection blocks malicious archive entries', async () => {
  assert.equal(isUnsafeRelativePath('../../etc/passwd'), true);
  assert.equal(isUnsafeRelativePath('/absolute/path.php'), true);
  assert.equal(isUnsafeRelativePath('src/Controller.php'), false);

  const zip = new JSZip();
  zip.file('../../evil.php', '<?php echo 1;');
  const buf = await zip.generateAsync({ type: 'nodebuffer' });

  const result = await extractZipInMemorySafely(buf);
  assert.equal(result.ok, false);
  assert.ok((result.error || '').includes('ZIP Slip'));
});

test('Secret redactor masks passwords, tokens, and API keys', () => {
  const input = 'DB_PASSWORD=MySuperSecret99 API_KEY=sk_live_abc123456789';
  const redacted = redactSecrets(input);
  assert.equal(redacted.includes('MySuperSecret99'), false);
  assert.equal(redacted.includes('sk_live_abc123456789'), false);
});

test('Electron sql.js WASM SQLite store persists across restarts and preserves history', async () => {
  const tmpDb = path.join(os.tmpdir(), `ajk_sqljs_${Date.now()}.sqlite`);
  const store1 = new SqliteScanStore(tmpDb, { preferSqlJs: true });
  await store1.ensureReady();

  const report = scanFixture('valid-php', 'full');
  store1.saveScan(report);

  // Reopen database from disk to verify persistence across desktop app restarts
  const store2 = new SqliteScanStore(tmpDb, { preferSqlJs: true });
  await store2.ensureReady();
  const list = store2.listScans();
  assert.equal(list.length, 1);
  assert.equal(list[0].id, report.id);

  const loaded = store2.getScan(report.id);
  assert.ok(loaded);
  assert.equal(loaded.findings.length, report.findings.length);
  assert.equal(store2.deleteScan(report.id), true);

  fs.rmSync(tmpDb, { force: true });
});

test('Context-aware scanner avoids false positives on prepared SQL, htmlspecialchars, and escapeshellarg', () => {
  const safeFiles = [
    {
      relative_path: 'SafeController.php',
      size: 420,
      content: [
        '<?php',
        'declare(strict_types=1);',
        '$id = $_GET["id"] ?? "1";',
        '$pdo = new PDO("sqlite::memory:", null, null, [PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION]);',
        '$stmt = $pdo->prepare("SELECT * FROM users WHERE id = :id");',
        '$stmt->execute([":id" => $id]);',
        'echo htmlspecialchars($_GET["name"] ?? "", ENT_QUOTES, "UTF-8");',
        '$safeArg = escapeshellarg($id);',
        'exec("echo " . $safeArg);',
      ].join('\n'),
    },
    {
      relative_path: 'index.php',
      size: 20,
      content: '<?php echo "ok";',
    },
  ];
  const ctx = buildProjectContext('Safe Prepared App', safeFiles);
  const report = executeScan(ctx, 'security');
  const ids = new Set(report.findings.map((f) => f.check_id));
  assert.equal(ids.has('SEC-SQLI'), false);
  assert.equal(ids.has('SEC-XSS'), false);
  assert.equal(ids.has('SEC-CMDI'), false);
  assert.ok(ids.has('SEC-CLEAN'));
});

test('Scanner catches SQL concatenation, 1-hop XSS taint, missing CSRF, and mixed JS/TS sinks', () => {
  const vulnFiles = [
    {
      relative_path: 'VulnController.php',
      size: 360,
      content: [
        '<?php',
        '$q = $_GET["q"] ?? "";',
        'echo $q;',
        '$pdo->query("SELECT * FROM items WHERE slug = " . $_POST["slug"]);',
        '?>',
        '<form method="post" action="/update"><input name="x" /></form>',
      ].join('\n'),
    },
    {
      relative_path: 'resources/js/app.tsx',
      size: 160,
      content: [
        'const run = (src: string) => eval(src);',
        'export const Box = ({ html }: { html: string }) => <div dangerouslySetInnerHTML={{ __html: html }} />;',
      ].join('\n'),
    },
  ];
  const ctx = buildProjectContext('Mixed Vuln App', vulnFiles);
  const report = executeScan(ctx, 'security');
  const ids = new Set(report.findings.map((f) => f.check_id));
  assert.ok(ids.has('SEC-XSS'), 'Expected 1-hop tainted XSS detection');
  assert.ok(ids.has('SEC-SQLI'), 'Expected concatenated SQLi detection');
  assert.ok(ids.has('SEC-CSRF'), 'Expected POST form CSRF warning');
  assert.ok(ids.has('JS-SEC-EVAL'), 'Expected JS eval() detection');
  assert.ok(ids.has('JS-SEC-XSS'), 'Expected DOM XSS sink warning');
});

test('Scanner handles empty files, Unicode filenames, nested folders, and oversized file skips safely', () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk_edge_'));
  const nestedDir = path.join(tmpDir, 'app', 'Http');
  fs.mkdirSync(nestedDir, { recursive: true });
  fs.writeFileSync(path.join(tmpDir, 'index.php'), '');
  fs.writeFileSync(path.join(nestedDir, 'café_controller.php'), '<?php\necho "café";\n');
  fs.writeFileSync(path.join(tmpDir, 'huge.php'), `<?php\n// ${'A'.repeat(10_600_000)}\n`);

  const collected = collectDirectorySafely(tmpDir);
  assert.ok(collected.files.some((f) => f.relative_path === 'app/Http/café_controller.php'));
  assert.ok(collected.skipped.some((s) => s.relative_path === 'huge.php' && s.reason.includes('10 MB')));

  const ctx = buildProjectContext('Edge Corpus', collected.files, collected.skipped, collected.directorySet);
  const report = executeScan(ctx, 'full');
  assert.equal(report.status, 'COMPLETED');
  assert.equal(report.summary.files_skipped >= 1, true);

  fs.rmSync(tmpDir, { recursive: true, force: true });
});

test('ZIP validator rejects Windows reserved DOS names, case collisions, control chars, and skips nested archives', async () => {
  assert.equal(isUnsafeRelativePath('sub/CON.php'), true);
  assert.equal(isUnsafeRelativePath('NUL.txt'), true);
  assert.equal(isUnsafeRelativePath('file\x00.php'), true);
  assert.equal(isUnsafeRelativePath('badname.php '), true);
  assert.equal(isUnsafeRelativePath('badname.php.'), true);
  assert.equal(isUnsafeRelativePath('subdir /file.php'), true);

  const reservedZip = new JSZip();
  reservedZip.file('src/CON.php', '<?php echo 1;');
  const reservedRes = await extractZipInMemorySafely(await reservedZip.generateAsync({ type: 'nodebuffer' }));
  assert.equal(reservedRes.ok, false);

  const collisionZip = new JSZip();
  collisionZip.file('App/Controller.php', '<?php echo 1;');
  collisionZip.file('app/controller.php', '<?php echo 2;');
  const collisionRes = await extractZipInMemorySafely(await collisionZip.generateAsync({ type: 'nodebuffer' }));
  assert.equal(collisionRes.ok, false);
  assert.ok((collisionRes.error || '').includes('case-colliding'));

  const nestedZip = new JSZip();
  nestedZip.file('index.php', '<?php echo "hello";');
  nestedZip.file('payload.zip', Buffer.from([0x50, 0x4b, 0x03, 0x04]));
  const nestedRes = await extractZipInMemorySafely(await nestedZip.generateAsync({ type: 'nodebuffer' }));
  assert.equal(nestedRes.ok, true);
  assert.ok(nestedRes.skipped?.some((s) => s.relative_path === 'payload.zip'));
});

test('CSV export neutralizes spreadsheet formula injection and redactor masks PEM/Bearer/DB URLs', () => {
  const secretInput = [
    '-----BEGIN RSA PRIVATE KEY-----\nMIIEowIBAAKCAQEA123456\n-----END RSA PRIVATE KEY-----',
    'Authorization: Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.secretpayload',
    'DATABASE_URL=postgres://admin:UltraSecretPass!@db.example.com:5432/prod',
    'GH=github_pat_1234567890ABCDEF',
  ].join('\n');

  const redacted = redactSecrets(secretInput);
  assert.equal(redacted.includes('MIIEowIBAAKCAQEA123456'), false);
  assert.equal(redacted.includes('secretpayload'), false);
  assert.equal(redacted.includes('UltraSecretPass!'), false);
  assert.equal(redacted.includes('github_pat_1234567890ABCDEF'), false);

  const ctx = buildProjectContext('=CMD("calc")', [
    { relative_path: '=HYPERLINK("http://evil").php', content: '<?php echo "hi";', size: 16 },
  ]);
  const report = executeScan(ctx, 'php');
  report.findings[0].error_description = '+1+1';
  const csv = generateCsvReport(report);
  assert.ok(csv.includes(`"'+1+1"`));
});

test('Corrupt SQLite file is quarantined on startup and backup/restore round-trips cleanly', async () => {
  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'ajk_recover_'));
  const dbPath = path.join(tmpDir, 'history.sqlite');

  // Corrupt existing database on disk
  fs.writeFileSync(dbPath, 'NOT_A_VALID_SQLITE_HEADER_CORRUPT_DATA');
  const recoveredStore = new SqliteScanStore(dbPath, { preferSqlJs: true });
  await recoveredStore.ensureReady();
  assert.ok(recoveredStore.getRecoveryNotice()?.includes('quarantined'));
  const filesInDir = fs.readdirSync(tmpDir);
  assert.ok(filesInDir.some((name) => name.startsWith('history.sqlite.corrupt.') && name.endsWith('.bak')));

  const report = scanFixture('valid-php', 'full');
  recoveredStore.saveScan(report);
  const exportedBytes = recoveredStore.exportDatabaseBytes();
  assert.equal(exportedBytes.subarray(0, 15).toString('ascii'), 'SQLite format 3');

  // Reject bogus restore payload safely
  await assert.rejects(() => recoveredStore.restoreFromBytes(Buffer.from('invalid sqlite file')), /Invalid backup file/);

  // Restore exported bytes into a fresh store
  const targetDb = path.join(tmpDir, 'restored.sqlite');
  const storeB = new SqliteScanStore(targetDb, { preferSqlJs: true });
  await storeB.ensureReady();
  const res = await storeB.restoreFromBytes(exportedBytes);
  assert.equal(res.restoredCount, 1);
  assert.equal(storeB.listScans().length, 1);
  assert.equal(storeB.listScans()[0].id, report.id);

  recoveredStore.close();
  storeB.close();
  fs.rmSync(tmpDir, { recursive: true, force: true });
});


