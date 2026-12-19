<?php
/**
 * AJK CodeDoctor AI — Integration Tests (Full Scan, History, Reports)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Tests\Integration;

use AjkCodeDoctor\Core\Config;
use AjkCodeDoctor\Database\SqliteConnection;
use AjkCodeDoctor\Reports\ReportGenerator;
use AjkCodeDoctor\Scanner\FileScanner;
use AjkCodeDoctor\Scanner\ProjectScanner;
use AjkCodeDoctor\Scanner\ScanHistoryManager;
use AjkCodeDoctor\Scanner\ScanManager;
use PHPUnit\Framework\TestCase;

final class ScanWorkflowTest extends TestCase
{
    public function testFullScanPersistsToSqliteAndExportsReports(): void
    {
        $root = dirname(__DIR__, 2);
        $config = new Config($root . '/config');
        $tempDb = sys_get_temp_dir() . '/ajk_test_' . bin2hex(random_bytes(4)) . '.sqlite';
        $db = new SqliteConnection($tempDb, $root . '/database/schema.sql');
        $history = new ScanHistoryManager($db);
        $reports = new ReportGenerator();
        $manager = new ScanManager(new ProjectScanner(new FileScanner(), $config), $history, $reports, $config);

        $report = $manager->runScan(dirname(__DIR__) . '/Fixtures/laravel-sample', 'Laravel Test Fixture', 'full');
        $this->assertSame('COMPLETED', $report['status']);
        $this->assertGreaterThan(0, $report['summary']['files_examined']);

        $loaded = $history->findById($report['id']);
        $this->assertNotNull($loaded);

        $json = $reports->toJson($report);
        $csv = $reports->toCsv($report);
        $html = $reports->toHtml($report);

        $this->assertStringContainsString('Laravel Test Fixture', $json);
        $this->assertStringContainsString('Check ID', $csv);
        $this->assertStringContainsString('AJK CodeDoctor AI', $html);

        @unlink($tempDb);
    }

    public function testCancelledScanDoesNotMarkCompleted(): void
    {
        $root = dirname(__DIR__, 2);
        $config = new Config($root . '/config');
        $tempDb = sys_get_temp_dir() . '/ajk_cancel_' . bin2hex(random_bytes(4)) . '.sqlite';
        $db = new SqliteConnection($tempDb, $root . '/database/schema.sql');
        $history = new ScanHistoryManager($db);
        $manager = new ScanManager(new ProjectScanner(new FileScanner(), $config), $history, new ReportGenerator(), $config);

        $report = $manager->runScan(dirname(__DIR__) . '/Fixtures/valid-php', 'Cancel Test', 'full', [], null, static fn (): bool => true);
        $this->assertSame('CANCELLED', $report['status']);
        $this->assertEmpty($history->listAll());

        @unlink($tempDb);
    }
}
