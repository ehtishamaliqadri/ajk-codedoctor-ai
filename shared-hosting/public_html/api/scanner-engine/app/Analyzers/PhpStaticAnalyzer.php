<?php
/**
 * AJK CodeDoctor AI — PHP Tokenizer & Static Bug Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Analyzers;

use AjkCodeDoctor\Core\ScanResult;

final class PhpStaticAnalyzer implements AnalyzerInterface
{
    private const SUPERGLOBALS = [
        '$GLOBALS', '$_SERVER', '$_GET', '$_POST', '$_FILES',
        '$_COOKIE', '$_SESSION', '$_REQUEST', '$_ENV', '$this',
    ];

    public function getName(): string
    {
        return 'PhpStaticAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $phpFiles = $projectContext['php_files'] ?? [];
        $rootPath = (string) ($projectContext['root_path'] ?? '');
        $declaredFunctions = [];
        $declaredClasses = [];

        foreach ($phpFiles as $file) {
            $fullPath = (string) $file['path'];
            $relPath = (string) $file['relative_path'];
            $code = @file_get_contents($fullPath);
            if (!is_string($code) || $code === '') {
                continue;
            }

            try {
                $tokens = @token_get_all($code, TOKEN_PARSE);
            } catch (\ParseError) {
                continue; // Handled by PhpSyntaxAnalyzer
            }

            $results = array_merge(
                $results,
                $this->analyzeTokens($tokens, $code, $relPath, $rootPath, $declaredFunctions, $declaredClasses)
            );
        }

        // Optional PHPStan integration if installed locally inside tool vendor
        $phpstanBin = dirname(__DIR__, 2) . DIRECTORY_SEPARATOR . 'vendor' . DIRECTORY_SEPARATOR . 'bin' . DIRECTORY_SEPARATOR . 'phpstan';
        if (!is_file($phpstanBin) || empty($phpFiles)) {
            $results[] = new ScanResult(
                'PHP-STAN-INFO',
                'PHPStan Deep Static Analysis',
                'PHP Static Analysis',
                ScanResult::STATUS_SKIPPED,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'PHPStan binary not detected in vendor/bin; tokenizer rules ran instead.',
                'Deep type-inference checks require PHPStan installed via Composer.',
                'Run `composer install` in AJK CodeDoctor AI to enable PHPStan level-based analysis.',
                ScanResult::VERIFICATION_UNVERIFIED,
                $this->getName()
            );
        }

        return $results;
    }

    /**
     * @param list<mixed> $tokens
     * @param array<string, string> $declaredFunctions
     * @param array<string, string> $declaredClasses
     * @return list<ScanResult>
     */
    private function analyzeTokens(
        array $tokens,
        string $code,
        string $relPath,
        string $rootPath,
        array &$declaredFunctions,
        array &$declaredClasses
    ): array {
        $findings = [];
        $count = count($tokens);
        $assignedVars = [];
        $usedVars = [];
        $currentFunction = null;
        $braceDepth = 0;
        $functionStartDepth = null;
        $functionReturnType = null;
        $functionHasReturn = false;
        $functionStartLine = 0;
        $justReturnedAtDepth = null;

        for ($i = 0; $i < $count; $i++) {
            $tok = $tokens[$i];

            if (!is_array($tok)) {
                if ($tok === '{') {
                    $braceDepth++;
                } elseif ($tok === '}') {
                    if ($currentFunction !== null && $braceDepth === $functionStartDepth) {
                        if ($functionReturnType !== null && !in_array(strtolower($functionReturnType), ['void', 'never'], true) && !$functionHasReturn) {
                            $findings[] = new ScanResult(
                                'PHP-STAT-RET',
                                'Missing Return Statement',
                                'PHP Bug Detection',
                                ScanResult::STATUS_FAIL,
                                ScanResult::SEVERITY_HIGH,
                                $relPath,
                                $functionStartLine,
                                sprintf('Function `%s()` declares return type `%s` without a return statement.', $currentFunction, $functionReturnType),
                                'Executing a function with a non-void return type that reaches the end without returning throws a TypeError in PHP.',
                                'Add an explicit return statement matching the declared return type on all execution paths.',
                                ScanResult::VERIFICATION_CONFIRMED,
                                $this->getName()
                            );
                        }
                        $currentFunction = null;
                        $functionStartDepth = null;
                        $functionReturnType = null;
                        $functionHasReturn = false;
                    }
                    $braceDepth = max(0, $braceDepth - 1);
                    if ($justReturnedAtDepth !== null && $braceDepth < $justReturnedAtDepth) {
                        $justReturnedAtDepth = null;
                    }
                } elseif ($tok === '@') {
                    $line = $this->findNearbyLine($tokens, $i);
                    $findings[] = new ScanResult(
                        'PHP-STAT-SUPPRESS',
                        'Error Suppression Operator (@) Used',
                        'PHP Code Quality',
                        ScanResult::STATUS_WARNING,
                        ScanResult::SEVERITY_LOW,
                        $relPath,
                        $line,
                        'Error control operator `@` silences runtime warnings or errors.',
                        'Suppressing errors hides root causes, complicates debugging, and can mask failures in production.',
                        'Replace `@` with explicit validation, `file_exists()` checks, or `try/catch` handling.',
                        ScanResult::VERIFICATION_CONFIRMED,
                        $this->getName()
                    );
                }
                continue;
            }

            [$id, $text, $line] = $tok;

            if ($justReturnedAtDepth !== null && $braceDepth === $justReturnedAtDepth && !in_array($id, [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT, T_CLOSE_TAG], true)) {
                $findings[] = new ScanResult(
                    'PHP-STAT-UNREACH',
                    'Potentially Unreachable Code',
                    'PHP Bug Detection',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_MEDIUM,
                    $relPath,
                    $line,
                    'Statement appears immediately after an unconditional `return` or `throw` in the same block.',
                    'Code following an unconditional exit statement cannot execute.',
                    'Remove dead statements or move them before the return/throw statement.',
                    ScanResult::VERIFICATION_HEURISTIC,
                    $this->getName()
                );
                $justReturnedAtDepth = null;
            }

            if ($id === T_FUNCTION) {
                $fnName = $this->nextNonWhitespaceText($tokens, $i + 1);
                if ($fnName !== null && $fnName !== '(') {
                    if ($braceDepth === 0) {
                        $key = strtolower($fnName);
                        if (isset($declaredFunctions[$key])) {
                            $findings[] = new ScanResult(
                                'PHP-STAT-DUPFN',
                                'Duplicate Top-Level Function Declaration',
                                'PHP Bug Detection',
                                ScanResult::STATUS_FAIL,
                                ScanResult::SEVERITY_HIGH,
                                $relPath,
                                $line,
                                sprintf('Function `%s()` is also declared in `%s`.', $fnName, $declaredFunctions[$key]),
                                'Declaring two global functions with the same name causes a fatal Cannot redeclare function error if both files are loaded.',
                                'Wrap in a class/namespace or rename the duplicate function.',
                                ScanResult::VERIFICATION_HEURISTIC,
                                $this->getName()
                            );
                        } else {
                            $declaredFunctions[$key] = $relPath . ':' . $line;
                        }
                    }
                    $currentFunction = $fnName;
                    $functionStartDepth = $braceDepth + 1;
                    $functionStartLine = $line;
                    $functionHasReturn = false;
                    $functionReturnType = $this->extractReturnType($tokens, $i + 1);
                }
            } elseif ($id === T_CLASS) {
                $className = $this->nextNonWhitespaceText($tokens, $i + 1);
                if ($className !== null && $className !== '{') {
                    $key = strtolower($className);
                    if (isset($declaredClasses[$key]) && !str_contains($code, 'namespace ')) {
                        $findings[] = new ScanResult(
                            'PHP-STAT-DUPCLS',
                            'Duplicate Global Class Name',
                            'PHP Bug Detection',
                            ScanResult::STATUS_WARNING,
                            ScanResult::SEVERITY_MEDIUM,
                            $relPath,
                            $line,
                            sprintf('Unnamespaced class `%s` also appears in `%s`.', $className, $declaredClasses[$key]),
                            'Global classes without namespaces risk fatal class redeclaration collisions.',
                            'Add proper PSR-4 namespaces to all class declarations.',
                            ScanResult::VERIFICATION_HEURISTIC,
                            $this->getName()
                        );
                    } else {
                        $declaredClasses[$key] = $relPath . ':' . $line;
                    }
                }
            } elseif ($id === T_RETURN || $id === T_THROW) {
                if ($id === T_RETURN && $currentFunction !== null) {
                    $functionHasReturn = true;
                }
                $justReturnedAtDepth = $braceDepth;
            } elseif ($id === T_EVAL) {
                $findings[] = new ScanResult(
                    'PHP-STAT-EVAL',
                    'Dynamic Code Execution (eval)',
                    'PHP Bug Detection',
                    ScanResult::STATUS_FAIL,
                    ScanResult::SEVERITY_CRITICAL,
                    $relPath,
                    $line,
                    'Usage of `eval()` detected.',
                    '`eval()` executes arbitrary strings as PHP code, creating severe remote code execution risk and preventing static optimization.',
                    'Refactor to avoid `eval()` completely using structured callbacks, arrays, or templates.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            } elseif (in_array($id, [T_INCLUDE, T_INCLUDE_ONCE, T_REQUIRE, T_REQUIRE_ONCE], true)) {
                $next = $this->nextToken($tokens, $i + 1);
                if (is_array($next) && $next[0] === T_CONSTANT_ENCAPSED_STRING) {
                    $literal = trim($next[1], '\'"');
                    if ($literal !== '' && !str_contains($literal, 'vendor/autoload.php')) {
                        $candidate = dirname($rootPath . DIRECTORY_SEPARATOR . $relPath) . DIRECTORY_SEPARATOR . $literal;
                        $candidateRoot = $rootPath . DIRECTORY_SEPARATOR . ltrim($literal, '/\\');
                        if (!is_file($candidate) && !is_file($candidateRoot)) {
                            $findings[] = new ScanResult(
                                'PHP-STAT-INC',
                                'Potentially Missing Include/Require Target',
                                'PHP Bug Detection',
                                ScanResult::STATUS_WARNING,
                                ScanResult::SEVERITY_MEDIUM,
                                $relPath,
                                $line,
                                sprintf('Included literal path `%s` was not found relative to file or project root.', $literal),
                                'Missing require targets trigger fatal errors at runtime when the script executes.',
                                'Use `__DIR__` relative paths or Composer PSR-4 autoloading and verify the target file exists.',
                                ScanResult::VERIFICATION_HEURISTIC,
                                $this->getName()
                            );
                        }
                    }
                }
            } elseif ($id === T_VARIABLE) {
                if (in_array($text, self::SUPERGLOBALS, true)) {
                    continue;
                }
                $nextSig = $this->nextNonWhitespaceText($tokens, $i + 1);
                if ($nextSig === '=' || $nextSig === '+=') {
                    $assignedVars[$text] = true;
                } else {
                    $usedVars[$text] = $usedVars[$text] ?? $line;
                }
            }
        }

        // Check simple file-scope undefined variable heuristic in small scripts (skip templates/partials)
        if (!str_contains($code, 'namespace ') && !str_contains($relPath, 'views/') && !str_contains($relPath, 'resources/views/')) {
            foreach ($usedVars as $varName => $varLine) {
                if (!isset($assignedVars[$varName]) && !str_contains($code, 'function ') && !str_contains($code, 'extract(')) {
                    $findings[] = new ScanResult(
                        'PHP-STAT-UNDEFVAR',
                        'Potentially Undefined Variable',
                        'PHP Bug Detection',
                        ScanResult::STATUS_WARNING,
                        ScanResult::SEVERITY_MEDIUM,
                        $relPath,
                        $varLine,
                        sprintf('Variable `%s` appears to be read without a local assignment in this script.', $varName),
                        'Reading uninitialized variables produces PHP Undefined variable warnings (or null bugs) in PHP 8.2+.',
                        'Initialize the variable before reading it, or verify whether it is injected by an outer include.',
                        ScanResult::VERIFICATION_HEURISTIC,
                        $this->getName()
                    );
                    break;
                }
            }
        }

        // Check loose comparisons (==) on security-sensitive variables or booleans
        $lines = explode("\n", $code);
        foreach ($lines as $idx => $lineText) {
            if (preg_match('/\$(token|password|hash|role|is_admin|auth)\s*==(?!=)/i', $lineText) === 1) {
                $findings[] = new ScanResult(
                    'PHP-STAT-LOOSECMP',
                    'Suspicious Loose Comparison (==)',
                    'PHP Bug Detection',
                    ScanResult::STATUS_WARNING,
                    ScanResult::SEVERITY_HIGH,
                    $relPath,
                    $idx + 1,
                    'Loose equality (`==`) used with authentication or token variable.',
                    'PHP type juggling with `==` can cause unexpected truthy matches when comparing strings and numbers.',
                    'Use strict comparison (`===`) or `hash_equals()` for sensitive tokens.',
                    ScanResult::VERIFICATION_HEURISTIC,
                    $this->getName()
                );
            }
        }

        return $findings;
    }

    /**
     * @param list<mixed> $tokens
     */
    private function nextNonWhitespaceText(array $tokens, int $start): ?string
    {
        $total = count($tokens);
        for ($j = $start; $j < $total; $j++) {
            $t = $tokens[$j];
            if (is_array($t) && in_array($t[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                continue;
            }
            return is_array($t) ? $t[1] : (string) $t;
        }
        return null;
    }

    /**
     * @param list<mixed> $tokens
     */
    private function nextToken(array $tokens, int $start): mixed
    {
        $total = count($tokens);
        for ($j = $start; $j < $total; $j++) {
            $t = $tokens[$j];
            if (is_array($t) && in_array($t[0], [T_WHITESPACE, T_COMMENT, T_DOC_COMMENT], true)) {
                continue;
            }
            return $t;
        }
        return null;
    }

    /**
     * @param list<mixed> $tokens
     */
    private function extractReturnType(array $tokens, int $start): ?string
    {
        $total = count($tokens);
        $sawCloseParen = false;
        $sawColon = false;
        for ($j = $start; $j < min($total, $start + 80); $j++) {
            $t = $tokens[$j];
            if ($t === ')') {
                $sawCloseParen = true;
                continue;
            }
            if ($t === '{' || $t === ';') {
                break;
            }
            if ($sawCloseParen && $t === ':') {
                $sawColon = true;
                continue;
            }
            if ($sawColon && is_array($t) && !in_array($t[0], [T_WHITESPACE, T_COMMENT], true)) {
                return $t[1];
            }
        }
        return null;
    }

    /**
     * @param list<mixed> $tokens
     */
    private function findNearbyLine(array $tokens, int $index): ?int
    {
        for ($j = $index + 1; $j < count($tokens); $j++) {
            if (is_array($tokens[$j])) {
                return (int) $tokens[$j][2];
            }
        }
        return null;
    }
}
