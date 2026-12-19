<?php
/**
 * AJK CodeDoctor AI — Security Hardening Tests (ZIP Slip, Path Traversal, Secret Redaction)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Tests\Security;

use AjkCodeDoctor\Helpers\ArchiveHelper;
use AjkCodeDoctor\Helpers\PathHelper;
use AjkCodeDoctor\Helpers\SecretRedactor;
use PHPUnit\Framework\TestCase;

final class SecurityProtectionTest extends TestCase
{
    public function testBlocksPathTraversalOutsideBase(): void
    {
        $base = dirname(__DIR__) . '/Fixtures/valid-php';
        $this->assertFalse(PathHelper::isPathInsideBase($base, $base . '/../../etc/passwd'));
    }

    public function testBlocksZipSlipArchive(): void
    {
        if (!class_exists(\ZipArchive::class)) {
            $this->markTestSkipped('ext-zip not enabled.');
        }

        $zipPath = sys_get_temp_dir() . '/zipslip_' . bin2hex(random_bytes(4)) . '.zip';
        $zip = new \ZipArchive();
        $zip->open($zipPath, \ZipArchive::CREATE);
        $zip->addFromString('../../evil.php', '<?php echo 1;');
        $zip->close();

        $helper = new ArchiveHelper();
        $res = $helper->extractSafely($zipPath, sys_get_temp_dir());
        $this->assertFalse($res['ok']);
        $this->assertStringContainsString('ZIP Slip', (string) ($res['error'] ?? ''));
        @unlink($zipPath);
    }

    public function testRedactsSecretsInReports(): void
    {
        $text = 'DB_PASSWORD=SuperSecret123! API_KEY=sk_live_abcdefgh12345';
        $redacted = SecretRedactor::redactText($text);
        $this->assertStringNotContainsString('SuperSecret123!', $redacted);
        $this->assertStringNotContainsString('sk_live_abcdefgh12345', $redacted);
    }
}
