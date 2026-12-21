<?php
/**
 * AJK CodeDoctor AI — Application Configuration
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

return [
    'name' => getenv('APP_NAME') ?: 'AJK CodeDoctor AI',
    'tagline' => 'Intelligent Code Analysis, Bug Detection & Deployment Readiness.',
    'version' => getenv('APP_VERSION') ?: '0.1.0',
    'creator' => 'Ehtisham Ali Qadri',
    'host' => getenv('APP_HOST') ?: '127.0.0.1',
    'port' => (int) (getenv('APP_PORT') ?: 8080),
    'root_path' => dirname(__DIR__),
    'storage_path' => dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage',
    'reports_path' => getenv('REPORTS_PATH') ? (dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim(getenv('REPORTS_PATH'), '/\\')) : (dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'reports'),
    'temp_path' => getenv('TEMP_PATH') ? (dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim(getenv('TEMP_PATH'), '/\\')) : (dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'temp'),
    'ai_advisor_enabled' => filter_var(getenv('AI_ADVISOR_ENABLED') ?: false, FILTER_VALIDATE_BOOLEAN),
];
