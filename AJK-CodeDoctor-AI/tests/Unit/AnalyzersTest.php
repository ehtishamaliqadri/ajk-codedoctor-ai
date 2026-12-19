<?php
/**
 * AJK CodeDoctor AI — Unit Tests for Core Analyzers
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Tests\Unit;

use AjkCodeDoctor\Analyzers\ComposerAnalyzer;
use AjkCodeDoctor\Analyzers\EnvironmentAnalyzer;
use AjkCodeDoctor\Analyzers\LaravelAnalyzer;
use AjkCodeDoctor\Core\Config;
use AjkCodeDoctor\Scanner\FileScanner;
use AjkCodeDoctor\Scanner\ProjectScanner;
use AjkCodeDoctor\Security\SecurityAnalyzer;
use PHPUnit\Framework\TestCase;

final class AnalyzersTest extends TestCase
{
    private ProjectScanner $projectScanner;

    protected function setUp(): void
    {
        $config = new Config(dirname(__DIR__, 2) . '/config');
        $this->projectScanner = new ProjectScanner(new FileScanner(), $config);
    }

    public function testLaravelFixtureDetectsMissingAppKeyAndMissingLock(): void
    {
        $ctx = $this->projectScanner->buildContext(dirname(__DIR__) . '/Fixtures/missing-env-lock');
        $composerResults = (new ComposerAnalyzer())->analyze($ctx);
        $envResults = (new EnvironmentAnalyzer())->analyze($ctx);

        $ids = array_map(static fn ($r) => $r->checkId, array_merge($composerResults, $envResults));
        $this->assertContains('COMP-LOCK-MISS', $ids);
        $this->assertContains('ENV-DEBUG-PROD', $ids);
    }

    public function testSecurityAnalyzerFlagsVulnerablePatterns(): void
    {
        $ctx = $this->projectScanner->buildContext(dirname(__DIR__) . '/Fixtures/security-vuln-php');
        $results = (new SecurityAnalyzer())->analyze($ctx);
        $ids = array_map(static fn ($r) => $r->checkId, $results);

        $this->assertContains('SEC-SQLI', $ids);
        $this->assertContains('SEC-XSS', $ids);
        $this->assertContains('SEC-UPLOAD', $ids);
        $this->assertContains('SEC-TRAV', $ids);
    }

    public function testCorePhpSkipsLaravelChecks(): void
    {
        $ctx = $this->projectScanner->buildContext(dirname(__DIR__) . '/Fixtures/valid-php');
        $results = (new LaravelAnalyzer())->analyze($ctx);
        $this->assertSame('LAR-SKIP', $results[0]->checkId);
    }
}
