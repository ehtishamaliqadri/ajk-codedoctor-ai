<?php
/**
 * AJK CodeDoctor AI — SQLite PDO Connection & Schema Bootstrap
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Database;

final class SqliteConnection
{
    private \PDO $pdo;

    public function __construct(string $dbPath, string $schemaPath)
    {
        $dir = dirname($dbPath);
        if (!is_dir($dir)) {
            @mkdir($dir, 0750, true);
        }

        $this->pdo = new \PDO('sqlite:' . $dbPath, null, null, [
            \PDO::ATTR_ERRMODE => \PDO::ERRMODE_EXCEPTION,
            \PDO::ATTR_DEFAULT_FETCH_MODE => \PDO::FETCH_ASSOC,
            \PDO::ATTR_EMULATE_PREPARES => false,
        ]);

        $this->pdo->exec('PRAGMA foreign_keys = ON;');
        $this->pdo->exec('PRAGMA journal_mode = WAL;');

        if (is_file($schemaPath)) {
            $sql = file_get_contents($schemaPath);
            if (is_string($sql) && $sql !== '') {
                $this->pdo->exec($sql);
            }
        }
    }

    public function pdo(): \PDO
    {
        return $this->pdo;
    }
}
