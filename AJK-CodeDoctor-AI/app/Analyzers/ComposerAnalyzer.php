<?php
/**
 * AJK CodeDoctor AI — Composer Dependency & Lock Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class ComposerAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'ComposerAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $root = (string) $projectContext['root_path'];
        $hasComposer = !empty($projectContext['has_composer_json']);
        $hasLock = !empty($projectContext['has_composer_lock']);

        if (!$hasComposer) {
            $results[] = new ScanResult(
                'COMP-NONE',
                'Composer Manifest Absence',
                'Composer & Dependencies',
                ScanResult::STATUS_INFO,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No `composer.json` found (ordinary Core PHP project).',
                'Composer is optional for Core PHP projects.',
                'Consider adopting Composer PSR-4 autoloading if the project grows.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
            return $results;
        }

        $raw = @file_get_contents($root . DIRECTORY_SEPARATOR . 'composer.json');
        $decoded = is_string($raw) ? json_decode($raw, true) : null;
        if (!is_array($decoded)) {
            $results[] = new ScanResult(
                'COMP-INVALID',
                'Malformed composer.json',
                'Composer & Dependencies',
                ScanResult::STATUS_FAIL,
                ScanResult::SEVERITY_CRITICAL,
                'composer.json',
                null,
                '`composer.json` contains invalid JSON syntax.',
                'Composer cannot install dependencies or generate autoloaders when composer.json is malformed.',
                'Validate `composer.json` JSON syntax.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
            return $results;
        }

        $results[] = new ScanResult(
            'COMP-VALID',
            'composer.json JSON Structure',
            'Composer & Dependencies',
            ScanResult::STATUS_PASS,
            ScanResult::SEVERITY_INFO,
            'composer.json',
            null,
            '`composer.json` parsed cleanly without executing project scripts.',
            'Script hooks inside composer.json were intentionally not executed for safety.',
            'No action required.',
            ScanResult::VERIFICATION_CONFIRMED,
            $this->getName()
        );

        if (!$hasLock) {
            $results[] = new ScanResult(
                'COMP-LOCK-MISS',
                'Missing composer.lock File',
                'Composer & Dependencies',
                ScanResult::STATUS_WARNING,
                ScanResult::SEVERITY_MEDIUM,
                'composer.lock',
                null,
                '`composer.lock` is missing.',
                'Without composer.lock, production deployments may resolve untested package versions.',
                'Commit `composer.lock` for application repositories to ensure deterministic builds.',
                ScanResult::VERIFICATION_CONFIRMED,
                $this->getName()
            );
        }

        // Wildcard or unstable version constraints
        $require = is_array($decoded['require'] ?? null) ? $decoded['require'] : [];
        foreach ($require as $pkg => $constraint) {
            if ($constraint === '*' || str_contains((string) $constraint, 'dev-')) {
                $results[] = new ScanResult(
                    'COMP-CONSTR',
                    'Unconstrained or Dev Dependency Version',
                    'Composer & Dependencies',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_MEDIUM,
                    'composer.json',
                    null,
                    sprintf('Package `%s` uses broad/dev constraint `%s`.', (string) $pkg, (string) $constraint),
                    'Unpinned constraints can introduce breaking or unstable dependencies on update.',
                    'Pin packages to semantic caret constraints (e.g., `^1.0`).',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        return $results;
    }
}
