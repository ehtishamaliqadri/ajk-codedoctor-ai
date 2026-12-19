<?php
/**
 * AJK CodeDoctor AI — Structured Scan Result Value Object
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Core;

final class ScanResult
{
    public const STATUS_PASS = 'PASS';
    public const STATUS_FAIL = 'FAIL';
    public const STATUS_WARNING = 'WARNING';
    public const STATUS_INFO = 'INFO';
    public const STATUS_SKIPPED = 'SKIPPED';
    public const STATUS_ERROR = 'ERROR';

    public const SEVERITY_CRITICAL = 'CRITICAL';
    public const SEVERITY_HIGH = 'HIGH';
    public const SEVERITY_MEDIUM = 'MEDIUM';
    public const SEVERITY_LOW = 'LOW';
    public const SEVERITY_INFO = 'INFO';

    public const VERIFICATION_CONFIRMED = 'CONFIRMED';
    public const VERIFICATION_HEURISTIC = 'HEURISTIC';
    public const VERIFICATION_UNVERIFIED = 'UNVERIFIED';

    public function __construct(
        public readonly string $checkId,
        public readonly string $checkName,
        public readonly string $category,
        public readonly string $status,
        public readonly string $severity,
        public readonly string $filePath,
        public readonly ?int $lineNumber,
        public readonly string $errorDescription,
        public readonly string $technicalExplanation,
        public readonly string $suggestedFix,
        public readonly string $verificationStatus,
        public readonly string $scannerName
    ) {
    }

    /**
     * @return array<string, mixed>
     */
    public function toArray(): array
    {
        return [
            'check_id' => $this->checkId,
            'check_name' => $this->checkName,
            'category' => $this->category,
            'status' => $this->status,
            'severity' => $this->severity,
            'file_path' => $this->filePath,
            'line_number' => $this->lineNumber,
            'error_description' => $this->errorDescription,
            'technical_explanation' => $this->technicalExplanation,
            'suggested_fix' => $this->suggestedFix,
            'verification_status' => $this->verificationStatus,
            'scanner_name' => $this->scannerName,
        ];
    }
}
