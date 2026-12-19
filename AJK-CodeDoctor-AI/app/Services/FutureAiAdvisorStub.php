<?php
/**
 * AJK CodeDoctor AI — Future AI Advisor Stub (Disabled in v0.1.0)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Services;

use AjkCodeDoctor\Core\ScanResult;

final class FutureAiAdvisorStub implements AiAdvisorInterface
{
    public function isEnabled(): bool
    {
        return false;
    }

    public function explainFinding(ScanResult $finding): ?string
    {
        return null;
    }

    public function suggestPatch(ScanResult $finding): ?string
    {
        return null;
    }
}
