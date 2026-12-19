<?php
/**
 * AJK CodeDoctor AI — Secret Redaction Helper
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Helpers;

final class SecretRedactor
{
    private const SECRET_KEYS = [
        'APP_KEY',
        'DB_PASSWORD',
        'DB_PASS',
        'PASSWORD',
        'SECRET',
        'API_KEY',
        'TOKEN',
        'PRIVATE_KEY',
        'AWS_SECRET_ACCESS_KEY',
        'STRIPE_SECRET',
        'MAIL_PASSWORD',
        'REDIS_PASSWORD',
        'JWT_SECRET',
    ];

    public static function redactValue(string $key, string $value): string
    {
        if ($value === '') {
            return '[EMPTY]';
        }
        $upper = strtoupper($key);
        foreach (self::SECRET_KEYS as $sensitive) {
            if (str_contains($upper, $sensitive)) {
                return '[REDACTED]';
            }
        }
        return '[REDACTED_VALUE]';
    }

    public static function redactText(string $text): string
    {
        $patterns = [
            '/-----BEGIN [A-Z0-9 ]*PRIVATE KEY-----[\s\S]*?-----END [A-Z0-9 ]*PRIVATE KEY-----/i' => '[REDACTED_PRIVATE_KEY]',
            '/(password|passwd|pwd|secret|api_key|apikey|token|app_key|db_password|db_pass|auth_token|private_key|jwt_secret)\s*([=:])\s*([\'"]?)([^\s\'";,]{3,})\3/i' => '$1$2$3[REDACTED]$3',
            '/\b(Bearer\s+)[A-Za-z0-9._\-]{12,}/i' => '$1[REDACTED_TOKEN]',
            '/([a-z]+:\/\/[^:\s\/@]+:)([^@\s]+)(@)/i' => '$1[REDACTED]$3',
            '/(sk_live_|pk_live_|AIza|ghp_|github_pat_|xoxb-|xoxp-|AKIA)[A-Za-z0-9_\-]{8,}/' => '[REDACTED_TOKEN]',
        ];

        foreach ($patterns as $pattern => $replacement) {
            $result = preg_replace($pattern, $replacement, $text);
            if (is_string($result)) {
                $text = $result;
            }
        }

        return $text;
    }
}
