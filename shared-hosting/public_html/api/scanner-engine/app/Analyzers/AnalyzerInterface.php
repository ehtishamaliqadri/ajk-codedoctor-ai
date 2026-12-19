<?php
/**
 * AJK CodeDoctor AI — Analyzer Module Contract
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

interface AnalyzerInterface
{
    public function getName(): string;

    /**
     * @param array<string, mixed> $projectContext
     * @return list<ScanResult>
     */
    public function analyze(array $projectContext): array;
}
