<?php
/**
 * AJK CodeDoctor AI — Configuration Registry
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Core;

final class Config
{
    /** @var array<string, mixed> */
    private array $items = [];

    public function __construct(string $configDir)
    {
        foreach (['app', 'database', 'security', 'scanner'] as $file) {
            $path = rtrim($configDir, DIRECTORY_SEPARATOR) . DIRECTORY_SEPARATOR . $file . '.php';
            if (is_file($path)) {
                $loaded = require $path;
                if (is_array($loaded)) {
                    $this->items[$file] = $loaded;
                }
            }
        }
    }

    public function get(string $key, mixed $default = null): mixed
    {
        $segments = explode('.', $key);
        $current = $this->items;

        foreach ($segments as $segment) {
            if (!is_array($current) || !array_key_exists($segment, $current)) {
                return $default;
            }
            $current = $current[$segment];
        }

        return $current;
    }
}
