<?php
/**
 * AJK CodeDoctor AI — Scanner Modes & Exclusions Configuration
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

return [
    'modes' => [
        'quick' => ['syntax', 'environment', 'security_high'],
        'full' => ['syntax', 'static', 'version', 'extensions', 'laravel', 'composer', 'environment', 'database', 'security', 'permissions', 'deployment', 'quality', 'errors'],
        'php' => ['syntax', 'static', 'version', 'extensions', 'quality', 'errors'],
        'laravel' => ['laravel', 'composer', 'environment', 'database', 'permissions', 'deployment'],
        'security' => ['security', 'environment', 'permissions'],
        'deployment' => ['deployment', 'version', 'extensions', 'composer', 'environment', 'database', 'permissions'],
        'custom' => [],
    ],
    'excluded_directories' => [
        '.git',
        'node_modules',
        'vendor',
        '.idea',
        '.vscode',
        'storage/framework/cache',
        'storage/framework/views',
        'storage/logs',
    ],
    'scannable_extensions' => [
        'php', 'phtml', 'inc', 'json', 'lock', 'env', 'example', 'htaccess', 'conf', 'yml', 'yaml', 'xml', 'sql', 'md'
    ],
    'minimum_recommended_php' => '8.2.0',
];
