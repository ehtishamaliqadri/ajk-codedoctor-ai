<?php
/**
 * AJK CodeDoctor AI — Web & Local API Routes
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

use AjkCodeDoctor\Core\Csrf;
use AjkCodeDoctor\Core\Request;
use AjkCodeDoctor\Core\Response;
use AjkCodeDoctor\Core\Router;
use AjkCodeDoctor\Helpers\ArchiveHelper;
use AjkCodeDoctor\Helpers\PathHelper;
use AjkCodeDoctor\Validation\InputValidator;

return static function (Router $router, array $container): void {
    $renderView = static function (string $view, array $data = []) use ($container): void {
        $data['csrf_token'] = Csrf::token();
        $data['app_version'] = (string) $container['config']->get('app.version', '0.1.0');
        extract($data, EXTR_SKIP);
        ob_start();
        require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'views' . DIRECTORY_SEPARATOR . $view . '.php';
        $content = (string) ob_get_clean();
        require dirname(__DIR__) . DIRECTORY_SEPARATOR . 'views' . DIRECTORY_SEPARATOR . 'layout.php';
    };

    $router->get('/', static function () use ($container, $renderView): void {
        $history = $container['history']->listAll();
        $renderView('dashboard', ['history' => $history, 'activePage' => 'dashboard']);
    });

    $router->get('/scan', static function () use ($renderView): void {
        $renderView('scan', ['activePage' => 'scan', 'error' => null]);
    });

    $router->post('/scan', static function (Request $req) use ($container, $renderView): void {
        if (!Csrf::verify((string) $req->post('csrf_token', ''))) {
            Response::html('<h1>403 Invalid CSRF Token</h1>', 403);
            return;
        }

        $mode = InputValidator::validateScanMode((string) $req->post('scan_mode', 'full'));
        $label = InputValidator::sanitizeProjectLabel((string) $req->post('project_label', 'Local Project'));
        $localPath = trim((string) $req->post('local_path', ''));
        $tempExtracted = null;

        if (!empty($_FILES['project_zip']['tmp_name'])) {
            $helper = new ArchiveHelper(
                (int) $container['config']->get('security.max_archive_size_bytes', 52428800),
                (int) $container['config']->get('security.max_project_size_bytes', 104857600),
                (int) $container['config']->get('security.max_file_count', 5000),
                (int) $container['config']->get('security.max_compression_ratio', 100)
            );
            $res = $helper->extractSafely((string) $_FILES['project_zip']['tmp_name'], (string) $container['config']->get('app.temp_path'));
            if (!$res['ok']) {
                $renderView('scan', ['activePage' => 'scan', 'error' => $res['error'] ?? 'ZIP extraction failed.']);
                return;
            }
            $tempExtracted = (string) $res['path'];
            $scanDir = $tempExtracted;
        } else {
            $validDir = InputValidator::validateDirectoryPath($localPath);
            if ($validDir === null) {
                $renderView('scan', ['activePage' => 'scan', 'error' => 'Please enter a valid existing local directory path or upload a ZIP archive.']);
                return;
            }
            $scanDir = $validDir;
        }

        try {
            $report = $container['scanner']->runScan($scanDir, $label, $mode);
            header('Location: /results?id=' . urlencode((string) $report['id']));
            exit;
        } finally {
            if ($tempExtracted !== null) {
                PathHelper::safeDeleteDirectory($tempExtracted, (string) $container['config']->get('app.temp_path'));
            }
        }
    });

    $router->get('/results', static function (Request $req) use ($container, $renderView): void {
        $id = (string) $req->query('id', '');
        $scan = $id !== '' ? $container['history']->findById($id) : null;
        $renderView('results', ['activePage' => 'results', 'scan' => $scan]);
    });

    $router->get('/history', static function () use ($container, $renderView): void {
        $renderView('history', ['activePage' => 'history', 'history' => $container['history']->listAll()]);
    });

    $router->post('/history/delete', static function (Request $req) use ($container): void {
        if (!Csrf::verify((string) $req->post('csrf_token', ''))) {
            Response::html('403 Invalid CSRF Token', 403);
            return;
        }
        $id = (string) $req->post('scan_id', '');
        if ($id !== '') {
            $container['history']->deleteById($id);
        }
        header('Location: /history');
        exit;
    });

    $router->post('/history/clear', static function (Request $req) use ($container): void {
        if (!Csrf::verify((string) $req->post('csrf_token', ''))) {
            Response::html('403 Invalid CSRF Token', 403);
            return;
        }
        $container['history']->clearAll();
        header('Location: /history');
        exit;
    });

    $router->get('/export', static function (Request $req) use ($container): void {
        $id = (string) $req->query('id', '');
        $format = strtolower((string) $req->query('format', 'json'));
        $scan = $id !== '' ? $container['history']->findById($id) : null;
        if ($scan === null) {
            Response::html('Scan not found', 404);
            return;
        }
        if ($format === 'html') {
            Response::download($container['reports']->toHtml($scan), $id . '.html', 'text/html; charset=UTF-8');
        } elseif ($format === 'csv') {
            Response::download($container['reports']->toCsv($scan), $id . '.csv', 'text/csv; charset=UTF-8');
        } else {
            Response::download($container['reports']->toJson($scan), $id . '.json', 'application/json; charset=UTF-8');
        }
    });

    $router->get('/docs', static function () use ($renderView): void {
        $renderView('docs', ['activePage' => 'docs']);
    });

    $router->get('/about', static function () use ($renderView): void {
        $renderView('about', ['activePage' => 'about']);
    });
};
