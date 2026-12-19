<?php
/**
 * AJK CodeDoctor AI — Local Web Entry Point
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

use AjkCodeDoctor\Core\Request;
use AjkCodeDoctor\Core\Response;
use AjkCodeDoctor\Core\Router;
use AjkCodeDoctor\Core\Session;

$container = require __DIR__ . DIRECTORY_SEPARATOR . 'bootstrap.php';

Session::start();
$request = new Request();

// Enforce localhost-only access by default
$remoteAddr = $request->clientIp();
$allowedHosts = (array) $container['config']->get('security.allowed_hosts', ['127.0.0.1', 'localhost', '::1']);
if (!in_array($remoteAddr, $allowedHosts, true)) {
    Response::html('<h1>403 Forbidden</h1><p>AJK CodeDoctor AI is bound to local-only access (127.0.0.1) by default.</p>', 403);
    exit;
}

if (!$container['rate_limiter']->allow($remoteAddr)) {
    Response::json(['error' => 'Rate limit exceeded. Please wait briefly before retrying.'], 429);
    exit;
}

$router = new Router();
$registerRoutes = require __DIR__ . DIRECTORY_SEPARATOR . 'routes' . DIRECTORY_SEPARATOR . 'web.php';
$registerRoutes($router, $container);
$router->dispatch($request);
