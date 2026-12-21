<?php
/**
 * AJK CodeDoctor AI — Database Configuration
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

$defaultDbPath = dirname(__DIR__) . DIRECTORY_SEPARATOR . 'storage' . DIRECTORY_SEPARATOR . 'history' . DIRECTORY_SEPARATOR . 'codedoctor.sqlite';
$envDbPath = getenv('DB_PATH');
$dbPath = $envDbPath ? (dirname(__DIR__) . DIRECTORY_SEPARATOR . ltrim($envDbPath, '/\\')) : $defaultDbPath;

return [
    'driver' => 'sqlite',
    'path' => $dbPath,
    'schema_path' => dirname(__DIR__) . DIRECTORY_SEPARATOR . 'database' . DIRECTORY_SEPARATOR . 'schema.sql',
];
