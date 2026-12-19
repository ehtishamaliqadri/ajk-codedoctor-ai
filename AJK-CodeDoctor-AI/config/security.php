<?php
/**
 * AJK CodeDoctor AI — Security Limits & Hardening Configuration
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

return [
    'bind_localhost_only' => true,
    'allowed_hosts' => ['127.0.0.1', 'localhost', '::1'],
    'max_archive_size_bytes' => 50 * 1024 * 1024, // 50 MB
    'max_project_size_bytes' => 100 * 1024 * 1024, // 100 MB
    'max_file_size_bytes' => 2 * 1024 * 1024, // 2 MB per file
    'max_file_count' => 5000,
    'max_compression_ratio' => 100, // ZIP bomb protection
    'rate_limit_requests_per_minute' => 60,
    'cli_command_timeout_seconds' => 15,
    'session_cookie_httponly' => true,
    'session_cookie_samesite' => 'Strict',
];
