<?php
/**
 * AJK CodeDoctor AI — Static Security Vulnerability Analyzer
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 *
 * NOTE: Pattern-based static rules are heuristic indicators unless otherwise verified.
 * Detected secret values are NEVER exposed in findings or reports.
 */

declare(strict_types=1);

namespace AjkCodeDoctor\Security;

use AjkCodeDoctor\Analyzers\AnalyzerInterface;
use AjkCodeDoctor\Core\ScanResult;

final class SecurityAnalyzer implements AnalyzerInterface
{
    public function getName(): string
    {
        return 'SecurityAnalyzer';
    }

    public function analyze(array $projectContext): array
    {
        $results = [];
        $root = (string) ($projectContext['root_path'] ?? '');
        $phpFiles = $projectContext['php_files'] ?? [];

        // Check publicly exposed sensitive files in root/public
        $sensitivePublicPaths = ['public/.env', 'public/.git', 'public/phpinfo.php', 'public/composer.json', '.git/config'];
        foreach ($sensitivePublicPaths as $relSensitive) {
            $full = $root . DIRECTORY_SEPARATOR . str_replace('/', DIRECTORY_SEPARATOR, $relSensitive);
            if (file_exists($full) && str_starts_with($relSensitive, 'public/')) {
                $results[] = new ScanResult(
                    'SEC-PUB-SENS',
                    'Sensitive File Inside Web Root',
                    'Security Analysis',
                    ScanResult::STATUS_FAIL,
                    ScanResult::SEVERITY_CRITICAL,
                    $relSensitive,
                    null,
                    sprintf('Sensitive artifact `%s` exists inside `public/` web root.', $relSensitive),
                    'Files inside `public/` can be directly requested over HTTP if server rules do not block them.',
                    'Remove sensitive files from `public/` immediately.',
                    ScanResult::VERIFICATION_CONFIRMED,
                    $this->getName()
                );
            }
        }

        $rules = [
            [
                'id' => 'SEC-SQLI',
                'name' => 'Potential SQL Injection via Variable Interpolation or Concatenation',
                'severity' => ScanResult::SEVERITY_CRITICAL,
                'regex' => '/(?:->query|mysqli_query|mysql_query|DB::raw|whereRaw)\s*\(\s*(?:["\'][^"\']*\$(?:_GET|_POST|_REQUEST|[a-zA-Z_]\w*)|["\'][^"\']*["\']\s*\.\s*\$(?:_GET|_POST|_REQUEST|[a-zA-Z_]\w*))/i',
                'desc' => 'SQL query string appears to interpolate or concatenate PHP variables directly.',
                'tech' => 'Concatenating variables into raw SQL allows attackers to alter query structure unless strictly parameterized. (Heuristic pattern match; does not prove exploitability.)',
                'fix' => 'Use PDO or Laravel prepared statements (`$pdo->prepare(...)` with `?` or `:param` bindings).',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-XSS',
                'name' => 'Potential Cross-Site Scripting (XSS)',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/(?:echo|print)\s+\$_(?:GET|POST|REQUEST|COOKIE|SERVER)\b|\{!!\s*\$[^!]+!!\}/i',
                'desc' => 'Unescaped superglobal or raw Blade output `{!! !!}` detected.',
                'tech' => 'Outputting unescaped user input into HTML enables JavaScript execution in victim browsers. (Heuristic pattern match.)',
                'fix' => 'Escape output using `htmlspecialchars($val, ENT_QUOTES | ENT_SUBSTITUTE, \'UTF-8\')` or Blade `{{ $var }}`.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-CMDI',
                'name' => 'Potential OS Command Injection',
                'severity' => ScanResult::SEVERITY_CRITICAL,
                'regex' => '/\b(?:exec|shell_exec|system|passthru|proc_open|popen)\s*\([^)]*\$[a-zA-Z_]\w*/i',
                'desc' => 'Shell execution function called with a dynamic PHP variable.',
                'tech' => 'Passing unsanitized variables to shell functions can allow arbitrary OS command execution.',
                'fix' => 'Avoid shell calls where native PHP APIs exist, or enforce strict allowlists and `escapeshellarg()`.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-TRAV',
                'name' => 'Potential Path / Directory Traversal',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/\b(?:file_get_contents|fopen|readfile|include|include_once|require|require_once|unlink)\s*\([^)]*\$_(?:GET|POST|REQUEST)/i',
                'desc' => 'Filesystem or include function consumes request superglobal input.',
                'tech' => 'Unvalidated `../` sequences allow reading or executing arbitrary files on the server.',
                'fix' => 'Map input keys to an explicit allowlist and verify `realpath()` stays inside the intended base directory.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-UNSER',
                'name' => 'Unsafe Deserialization (`unserialize`)',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/\bunserialize\s*\(\s*\$(?:_GET|_POST|_REQUEST|_COOKIE|[a-zA-Z_]\w*)(?!\s*,\s*\[\s*[\'"]allowed_classes[\'"]\s*=>\s*false)/i',
                'desc' => '`unserialize()` called without `[\'allowed_classes\' => false]`.',
                'tech' => 'Deserializing untrusted input can trigger PHP Object Injection gadget chains.',
                'fix' => 'Use `json_decode()` for data interchange, or pass `[\'allowed_classes\' => false]`.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-UPLOAD',
                'name' => 'Potentially Unsafe File Upload Handling',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/move_uploaded_file\s*\([^)]*\$_FILES\[[^\]]+\]\[[\'"]name[\'"]\]/i',
                'desc' => 'Uploaded file saved using client-supplied original filename.',
                'tech' => 'Using `$_FILES[...][\'name\']` directly enables path traversal or `.php` shell uploads in web-accessible folders.',
                'fix' => 'Validate MIME type with `finfo_file()`, enforce extension allowlists, generate a random filename, and store outside web root.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-WEAK-PWD',
                'name' => 'Weak Password Hashing Algorithm',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/\b(?:md5|sha1)\s*\(\s*\$(?:pass|password|pwd|user_pass)/i',
                'desc' => 'Password variable appears to be hashed with `md5()` or `sha1()`.',
                'tech' => 'Fast unsalted hashes like MD5/SHA1 are trivially cracked with rainbow tables and GPUs.',
                'fix' => 'Use `password_hash($password, PASSWORD_DEFAULT)` and `password_verify()`.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-SECRET',
                'name' => 'Potential Hardcoded Credential or API Key',
                'severity' => ScanResult::SEVERITY_HIGH,
                'regex' => '/\$(?:db_pass|db_password|api_key|secret_key|password|jwt_secret)\s*=\s*[\'"][^\'"]{6,}[\'"]|[\'"](?:sk_live_|AIza[0-9A-Za-z_-]{10,}|ghp_[0-9A-Za-z]{10,})[\'"]/i',
                'desc' => 'A literal string appears assigned to a credential or token variable (secret value redacted).',
                'tech' => 'Hardcoded credentials in source code risk exposure through version control and backups.',
                'fix' => 'Move secrets to `.env` or environment variables outside source code and rotate any committed keys.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-REDIR',
                'name' => 'Potential Open Redirect',
                'severity' => ScanResult::SEVERITY_MEDIUM,
                'regex' => '/header\s*\(\s*[\'"]Location:\s*[\'"]?\s*\.\s*\$_(?:GET|POST|REQUEST)/i',
                'desc' => '`Location:` header built directly from request input.',
                'tech' => 'Unvalidated redirects can facilitate phishing attacks.',
                'fix' => 'Validate target URLs against an allowlist of local paths or trusted hostnames.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
            [
                'id' => 'SEC-CORS',
                'name' => 'Permissive Wildcard CORS Header',
                'severity' => ScanResult::SEVERITY_MEDIUM,
                'regex' => '/Access-Control-Allow-Origin:\s*\*/i',
                'desc' => 'Wildcard `Access-Control-Allow-Origin: *` header detected.',
                'tech' => 'Allowing any origin may expose authenticated or sensitive API responses depending on credential headers.',
                'fix' => 'Restrict `Access-Control-Allow-Origin` to explicit trusted origins.',
                'ver' => ScanResult::VERIFICATION_CONFIRMED,
            ],
            [
                'id' => 'SEC-COOKIE',
                'name' => 'Cookie Set Without Secure/HttpOnly Flags',
                'severity' => ScanResult::SEVERITY_MEDIUM,
                'regex' => '/\bsetcookie\s*\([^;)]+\)\s*;/i',
                'desc' => '`setcookie()` call detected; inspect whether `secure` and `httponly` flags are enforced.',
                'tech' => 'Cookies lacking `HttpOnly` and `Secure` flags are exposed to XSS theft or plaintext network interception.',
                'fix' => 'Use `setcookie($name, $val, [\'secure\' => true, \'httponly\' => true, \'samesite\' => \'Strict\'])`.',
                'ver' => ScanResult::VERIFICATION_HEURISTIC,
            ],
        ];

        $findingsCount = 0;
        foreach ($phpFiles as $file) {
            $code = @file_get_contents((string) $file['path']);
            if (!is_string($code) || $code === '') {
                continue;
            }
            $taintedVars = [];
            $escapedShellVars = [];
            $lines = explode("\n", $code);
            foreach ($lines as $idx => $lineText) {
                $trimmed = ltrim($lineText);
                if (str_starts_with($trimmed, '//') || str_starts_with($trimmed, '*') || str_starts_with($trimmed, '#')) {
                    continue;
                }
                if (preg_match('/(\$[a-zA-Z_]\w*)\s*=[^=]*\bescapeshell(?:arg|cmd)\s*\(/i', $lineText, $sm) === 1) {
                    $escapedShellVars[$sm[1]] = true;
                }
                if (preg_match('/(\$[a-zA-Z_]\w*)\s*=[^=]*\$_(?:GET|POST|REQUEST|COOKIE)\b/', $lineText, $tm) === 1) {
                    if (preg_match('/\b(?:htmlspecialchars|htmlentities|intval|floatval|urlencode|rawurlencode)\s*\(|\(\s*(?:int|float|bool)\s*\)/i', $lineText) === 1) {
                        unset($taintedVars[$tm[1]]);
                    } else {
                        $taintedVars[$tm[1]] = true;
                    }
                }
                foreach ($rules as $rule) {
                    $matched = preg_match($rule['regex'], $lineText) === 1;
                    if (
                        !$matched
                        && $rule['id'] === 'SEC-TRAV'
                        && preg_match('/\b(?:file_get_contents|fopen|readfile|include|include_once|require|require_once|unlink)\s*\(\s*(\$[a-zA-Z_]\w*)/i', $lineText, $fm) === 1
                        && isset($taintedVars[$fm[1]])
                    ) {
                        $matched = true;
                    }
                    if (
                        !$matched
                        && $rule['id'] === 'SEC-XSS'
                        && preg_match('/\b(?:echo|print)\s+(\$[a-zA-Z_]\w*)\s*;/i', $lineText, $xm) === 1
                        && isset($taintedVars[$xm[1]])
                    ) {
                        $matched = true;
                    }
                    if ($matched && $rule['id'] === 'SEC-XSS' && preg_match('/\b(?:htmlspecialchars|htmlentities|urlencode|rawurlencode|intval|floatval|esc)\s*\(|\(\s*(?:int|float)\s*\)/i', $lineText) === 1) {
                        $matched = false;
                    }
                    if ($matched && $rule['id'] === 'SEC-CMDI') {
                        $allVarsEscaped = false;
                        if (preg_match_all('/\$[a-zA-Z_]\w*/', $lineText, $varMatches) && !empty($varMatches[0])) {
                            $allVarsEscaped = true;
                            foreach ($varMatches[0] as $cv) {
                                if (!isset($escapedShellVars[$cv])) {
                                    $allVarsEscaped = false;
                                    break;
                                }
                            }
                        }
                        if (preg_match('/\bescapeshell(?:arg|cmd)\s*\(/i', $lineText) === 1 || $allVarsEscaped) {
                            $matched = false;
                        }
                    }
                    if ($matched && $rule['id'] === 'SEC-SQLI' && preg_match('/->prepare\s*\(/i', $lineText) === 1) {
                        $matched = false;
                    }
                    if ($matched) {
                        if ($rule['id'] === 'SEC-COOKIE' && str_contains(strtolower($lineText), 'httponly')) {
                            continue;
                        }
                        $findingsCount++;
                        $results[] = new ScanResult(
                            $rule['id'],
                            $rule['name'],
                            'Security Analysis',
                            ScanResult::STATUS_FAIL,
                            $rule['severity'],
                            (string) $file['relative_path'],
                            $idx + 1,
                            $rule['desc'],
                            $rule['tech'],
                            $rule['fix'],
                            $rule['ver'],
                            $this->getName()
                        );
                    }
                }
            }
        }

        if ($findingsCount === 0 && !empty($phpFiles)) {
            $results[] = new ScanResult(
                'SEC-CLEAN',
                'Static Security Rule Pass',
                'Security Analysis',
                ScanResult::STATUS_PASS,
                ScanResult::SEVERITY_INFO,
                '.',
                null,
                'No high-risk static security anti-patterns matched across scanned PHP files.',
                'Static pattern matching does not guarantee absence of logic flaws or runtime vulnerabilities.',
                'Perform manual peer review and runtime penetration testing for critical business flows.',
                ScanResult::VERIFICATION_HEURISTIC,
                $this->getName()
            );
        }

        return $results;
    }
}
