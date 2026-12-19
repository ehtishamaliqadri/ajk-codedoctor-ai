<?php
/**
 * AJK CodeDoctor AI — Isolated Future AI Integration Contract
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * NOTE: v0.1.0 operates 100% deterministically without paid AI APIs or external calls.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Services;

use AjkCodeDoctor\Core\ScanResult;

interface AiAdvisorInterface
{
    public function isEnabled(): bool;

    public function explainFinding(ScanResult $finding): ?string;

    public function suggestPatch(ScanResult $finding): ?string;
}
