<?php
/**
 * AJK CodeDoctor AI — Security Limits & Hardening Configuration
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

$maxArchiveMb = (int) (getenv('MAX_ARCHIVE_SIZE_MB') ?: 50);
$maxProjectMb = (int) (getenv('MAX_PROJECT_SIZE_MB') ?: 100);
$maxFileKb = (int) (getenv('MAX_FILE_SIZE_KB') ?: 2048);
$maxFileCount = (int) (getenv('MAX_FILE_COUNT') ?: 5000);

return [
    'bind_localhost_only' => true,
    'allowed_hosts' => ['127.0.0.1', 'localhost', '::1'],
    'max_archive_size_bytes' => $maxArchiveMb * 1024 * 1024,
    'max_project_size_bytes' => $maxProjectMb * 1024 * 1024,
    'max_file_size_bytes' => $maxFileKb * 1024,
    'max_file_count' => $maxFileCount,
    'max_compression_ratio' => 100, // ZIP bomb protection
    'rate_limit_requests_per_minute' => 60,
    'cli_command_timeout_seconds' => 15,
    'session_cookie_httponly' => true,
    'session_cookie_samesite' => 'Strict',
];
