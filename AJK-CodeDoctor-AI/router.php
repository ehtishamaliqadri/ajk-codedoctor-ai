<?php
/**
 * AJK CodeDoctor AI — PHP Built-in Server Router (Hardened Asset Confinement)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * Launch: php -S 127.0.0.1:8080 router.php
 */

declare(strict_types=1);

$uri = urldecode((string) (parse_url((string) ($_SERVER['REQUEST_URI'] ?? '/'), PHP_URL_PATH) ?: '/'));
$assetsRoot = realpath(__DIR__ . DIRECTORY_SEPARATOR . 'assets');

if ($uri !== '/' && str_starts_with($uri, '/assets/') && $assetsRoot !== false) {
    $candidate = realpath(__DIR__ . DIRECTORY_SEPARATOR . ltrim(str_replace('/', DIRECTORY_SEPARATOR, $uri), DIRECTORY_SEPARATOR));
    if (
        $candidate !== false
        && is_file($candidate)
        && str_starts_with($candidate, rtrim($assetsRoot, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR)
    ) {
        $ext = strtolower(pathinfo($candidate, PATHINFO_EXTENSION));
        $mime = match ($ext) {
            'css' => 'text/css; charset=UTF-8',
            'js' => 'application/javascript; charset=UTF-8',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'jpg', 'jpeg' => 'image/jpeg',
            default => 'application/octet-stream',
        };
        header('Content-Type: ' . $mime);
        header('X-Content-Type-Options: nosniff');
        readfile($candidate);
        return true;
    }
    http_response_code(404);
    header('Content-Type: text/plain; charset=UTF-8');
    echo 'Asset not found.';
    return true;
}

require __DIR__ . DIRECTORY_SEPARATOR . 'index.php';
