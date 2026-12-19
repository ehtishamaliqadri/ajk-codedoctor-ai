<?php
/**
 * AJK CodeDoctor AI — Local Rate Limiter
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Core;

final class RateLimiter
{
    public function __construct(
        private readonly string $storageDir,
        private readonly int $maxRequestsPerMinute = 60
    ) {
        if (!is_dir($this->storageDir)) {
            @mkdir($this->storageDir, 0750, true);
        }
    }

    public function allow(string $clientKey): bool
    {
        $hash = hash('sha256', $clientKey);
        $file = rtrim($this->storageDir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . 'rl_' . $hash . '.json';
        $now = time();
        $windowStart = $now - 60;

        $timestamps = [];
        if (is_file($file)) {
            $raw = @file_get_contents($file);
            $decoded = is_string($raw) ? json_decode($raw, true) : null;
            if (is_array($decoded)) {
                $timestamps = array_values(array_filter(
                    $decoded,
                    static fn (mixed $ts): bool => is_int($ts) && $ts >= $windowStart
                ));
            }
        }

        if (count($timestamps) >= $this->maxRequestsPerMinute) {
            return false;
        }

        $timestamps[] = $now;
        @file_put_contents($file, json_encode($timestamps), LOCK_EX);
        return true;
    }
}
