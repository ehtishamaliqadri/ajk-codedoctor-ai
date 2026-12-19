<?php
declare(strict_types=1);

require __DIR__ . '/src/Calculator.php';

$calc = new \ValidSample\Calculator();
echo htmlspecialchars((string) $calc->add(2, 3), ENT_QUOTES, 'UTF-8');
