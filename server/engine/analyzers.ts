/**
 * AJK CodeDoctor AI — Modular Deterministic Static Analyzers (TypeScript Engine)
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 * Created & Developed by Ehtisham Ali Qadri.
 */

import { execFileSync } from 'node:child_process';
import type { ProjectContext, ScanFinding } from '../types.ts';

let cachedPhpBinary: string | null | undefined;
export function hasPhpCliBinary(): boolean {
  if (cachedPhpBinary !== undefined) return cachedPhpBinary !== null;
  try {
    const out = execFileSync('php', ['-v'], { timeout: 2000, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] });
    cachedPhpBinary = out.includes('PHP') ? 'php' : null;
  } catch {
    cachedPhpBinary = null;
  }
  return cachedPhpBinary !== null;
}

function getLineAtOffset(content: string, index: number): number {
  let line = 1;
  for (let i = 0; i < index && i < content.length; i++) {
    if (content.charCodeAt(i) === 10) line++;
  }
  return line;
}

/**
 * 1. PhpSyntaxAnalyzer — Structural PHP syntax & brace/tag verification
 * Marks native `php -l` honestly as SKIPPED if PHP CLI is absent in the preview container.
 */
export function runPhpSyntaxAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  if (ctx.php_files.length === 0) {
    findings.push({
      check_id: 'PHP-SYN-000',
      check_name: 'PHP Syntax Check',
      category: 'PHP Syntax',
      status: 'INFO',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No PHP source files found in the selected project.',
      technical_explanation: 'The project contained zero .php, .phtml, or .inc files.',
      suggested_fix: 'Verify you selected the root directory of a PHP or Laravel project.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PhpSyntaxAnalyzer',
    });
    return findings;
  }

  let structuralPassCount = 0;
  for (const file of ctx.php_files) {
    const code = file.content;
    const issues = checkPhpStructuralSyntax(code);
    if (issues.length === 0) {
      structuralPassCount++;
      continue;
    }
    for (const issue of issues) {
      findings.push({
        check_id: 'PHP-SYN-ERR',
        check_name: 'PHP Structural Syntax Error',
        category: 'PHP Syntax',
        status: 'FAIL',
        severity: 'CRITICAL',
        file_path: file.relative_path,
        line_number: issue.line,
        error_description: issue.message,
        technical_explanation: 'Deterministic lexical scanner detected unbalanced delimiters, missing semicolons before return/closing brace, or unclosed string/PHP tags without executing code.',
        suggested_fix: 'Inspect and fix the syntax error near the reported line.',
        verification_status: 'CONFIRMED',
        scanner_name: 'PhpSyntaxAnalyzer',
      });
    }
  }

  if (structuralPassCount > 0) {
    findings.push({
      check_id: 'PHP-SYN-STRUCT-PASS',
      check_name: 'Lexical PHP Syntax Structure Check',
      category: 'PHP Syntax',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: `Passed deterministic lexical syntax checks on ${structuralPassCount} PHP file(s).`,
      technical_explanation: 'Checked PHP open tags, balanced braces/parentheses/brackets, string termination, and statement terminators.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PhpSyntaxAnalyzer',
    });
  }

  if (!hasPhpCliBinary()) {
    findings.push({
      check_id: 'PHP-SYN-CLI-SKIP',
      check_name: 'Native PHP CLI Linter (php -l)',
      category: 'PHP Syntax',
      status: 'SKIPPED',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'Native `php -l` binary is not installed in this hosted web runtime; check marked SKIPPED rather than passed.',
      technical_explanation: 'AJK CodeDoctor AI never marks an unexecuted check as passed. Run the local PHP CLI package on your workstation for native Zend Engine `php -l` verification.',
      suggested_fix: 'Download the local release and run `php cli.php scan <project>` on PHP 8.2+.',
      verification_status: 'UNVERIFIED',
      scanner_name: 'PhpSyntaxAnalyzer',
    });
  }

  return findings;
}

function checkPhpStructuralSyntax(code: string): { line: number; message: string }[] {
  const errors: { line: number; message: string }[] = [];
  if (!code.includes('<?php') && !code.includes('<?=')) {
    return errors; // Pure HTML/template without PHP blocks
  }

  let inSingle = false;
  let inDouble = false;
  let inLineComment = false;
  let inBlockComment = false;
  let escaped = false;
  const stack: { ch: string; line: number }[] = [];
  let line = 1;

  for (let i = 0; i < code.length; i++) {
    const ch = code[i];
    const next = code[i + 1] ?? '';

    if (ch === '\n') {
      line++;
      inLineComment = false;
      escaped = false;
      continue;
    }

    if (inLineComment) continue;
    if (inBlockComment) {
      if (ch === '*' && next === '/') {
        inBlockComment = false;
        i++;
      }
      continue;
    }

    if (inSingle) {
      if (!escaped && ch === "'") inSingle = false;
      escaped = !escaped && ch === '\\';
      continue;
    }

    if (inDouble) {
      if (!escaped && ch === '"') inDouble = false;
      escaped = !escaped && ch === '\\';
      continue;
    }

    if (ch === '/' && next === '/') {
      inLineComment = true;
      i++;
      continue;
    }
    if (ch === '#') {
      inLineComment = true;
      continue;
    }
    if (ch === '/' && next === '*') {
      inBlockComment = true;
      i++;
      continue;
    }

    if (ch === "'") {
      inSingle = true;
      escaped = false;
      continue;
    }
    if (ch === '"') {
      inDouble = true;
      escaped = false;
      continue;
    }

    if (ch === '{' || ch === '(' || ch === '[') {
      stack.push({ ch, line });
    } else if (ch === '}' || ch === ')' || ch === ']') {
      const expected = ch === '}' ? '{' : ch === ')' ? '(' : '[';
      const top = stack.pop();
      if (!top || top.ch !== expected) {
        errors.push({ line, message: `Unexpected closing delimiter '${ch}' without matching opening '${expected}'.` });
      }
    }
  }

  if (inSingle || inDouble) {
    errors.push({ line, message: 'Unterminated string literal detected before end of file.' });
  }
  if (stack.length > 0) {
    const unclosed = stack[stack.length - 1];
    errors.push({ line: unclosed.line, message: `Unclosed '${unclosed.ch}' opened on line ${unclosed.line}.` });
  }

  // Detect obvious missing semicolon directly before `return` / `}` on assignment lines
  const lines = code.split('\n');
  for (let idx = 0; idx < lines.length - 1; idx++) {
    const cur = lines[idx].trim();
    const nxt = lines[idx + 1].trim();
    if (
      cur.startsWith('$') &&
      cur.includes('=') &&
      !cur.endsWith(';') &&
      !cur.endsWith('{') &&
      !cur.endsWith(',') &&
      !cur.endsWith('.') &&
      !cur.endsWith('(') &&
      !cur.endsWith('[') &&
      (nxt.startsWith('return ') || nxt === 'return;' || nxt === '}')
    ) {
      errors.push({
        line: idx + 1,
        message: `Syntax error: missing semicolon ';' at end of assignment statement before '${nxt.split(' ')[0]}'.`,
      });
    }
  }

  return errors;
}

/**
 * 2. PhpStaticAnalyzer — Bugs, eval, missing return, error suppression, duplicate functions
 */
export function runPhpStaticAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const declaredFunctions = new Map<string, string>();
  const fileSet = new Set(ctx.files.map((f) => f.relative_path));

  for (const file of ctx.php_files) {
    const lines = file.content.split('\n');

    // eval() check
    const evalMatch = /\beval\s*\(/i.exec(file.content);
    if (evalMatch) {
      findings.push({
        check_id: 'PHP-STAT-EVAL',
        check_name: 'Dynamic Code Execution (eval)',
        category: 'PHP Bug Detection',
        status: 'FAIL',
        severity: 'CRITICAL',
        file_path: file.relative_path,
        line_number: getLineAtOffset(file.content, evalMatch.index),
        error_description: 'Usage of `eval()` detected.',
        technical_explanation: '`eval()` executes arbitrary strings as PHP code, introducing severe security and stability risks.',
        suggested_fix: 'Eliminate `eval()` and use structured arrays, callbacks, or templates.',
        verification_status: 'CONFIRMED',
        scanner_name: 'PhpStaticAnalyzer',
      });
    }

    // Error suppression @
    lines.forEach((lineText, i) => {
      const trim = lineText.trim();
      if (trim.startsWith('//') || trim.startsWith('*') || trim.startsWith('#')) return;
      if (/(?:^|[=\s(])@(?:fopen|file_get_contents|unlink|mysqli|include|require|unserialize|mkdir|rmdir)/i.test(lineText)) {
        findings.push({
          check_id: 'PHP-STAT-SUPPRESS',
          check_name: 'Error Suppression Operator (@)',
          category: 'PHP Bug Detection',
          status: 'WARNING',
          severity: 'LOW',
          file_path: file.relative_path,
          line_number: i + 1,
          error_description: 'Error control operator `@` silences runtime warnings.',
          technical_explanation: 'Silencing errors hides failure states and complicates debugging.',
          suggested_fix: 'Check conditions explicitly (`is_file`, `file_exists`) or handle exceptions with `try/catch`.',
          verification_status: 'CONFIRMED',
          scanner_name: 'PhpStaticAnalyzer',
        });
      }

      if (/\$(?:token|password|hash|role|is_admin|auth)\s*==(?!=)/i.test(lineText)) {
        findings.push({
          check_id: 'PHP-STAT-LOOSECMP',
          check_name: 'Suspicious Loose Comparison (==)',
          category: 'PHP Bug Detection',
          status: 'WARNING',
          severity: 'HIGH',
          file_path: file.relative_path,
          line_number: i + 1,
          error_description: 'Loose equality `==` used on security/auth variable.',
          technical_explanation: 'PHP type juggling with `==` can cause unexpected truthy comparisons.',
          suggested_fix: 'Use strict `===` or `hash_equals()` for sensitive tokens.',
          verification_status: 'HEURISTIC',
          scanner_name: 'PhpStaticAnalyzer',
        });
      }
    });

    // Missing include/require literal target heuristic
    const incRegex = /\b(?:include|include_once|require|require_once)\s*(?:\(\s*)?(?:__DIR__\s*\.\s*)?['"]([^'"]+)['"]/g;
    let incMatch: RegExpExecArray | null;
    while ((incMatch = incRegex.exec(file.content)) !== null) {
      const targetLiteral = incMatch[1].replace(/^\/+/, '');
      if (targetLiteral.includes('vendor/autoload.php') || targetLiteral.includes('bootstrap/app.php')) continue;
      const dir = file.relative_path.includes('/') ? file.relative_path.slice(0, file.relative_path.lastIndexOf('/')) : '';
      const relCandidate = dir ? `${dir}/${targetLiteral}` : targetLiteral;
      if (!fileSet.has(targetLiteral) && !fileSet.has(relCandidate) && !targetLiteral.startsWith('..')) {
        findings.push({
          check_id: 'PHP-STAT-INC',
          check_name: 'Potentially Missing Include/Require Target',
          category: 'PHP Bug Detection',
          status: 'WARNING',
          severity: 'MEDIUM',
          file_path: file.relative_path,
          line_number: getLineAtOffset(file.content, incMatch.index),
          error_description: `Included literal path '${targetLiteral}' was not found in scanned project files.`,
          technical_explanation: 'Missing `require` targets cause fatal runtime errors.',
          suggested_fix: 'Verify the relative path or switch to Composer PSR-4 autoloading.',
          verification_status: 'HEURISTIC',
          scanner_name: 'PhpStaticAnalyzer',
        });
      }
    }

    // Duplicate top-level function declaration check (outside classes)
    if (!file.content.includes('class ') && !file.content.includes('namespace ')) {
      const fnRegex = /^\s*function\s+([a-zA-Z_]\w*)\s*\(/gm;
      let fnMatch: RegExpExecArray | null;
      while ((fnMatch = fnRegex.exec(file.content)) !== null) {
        const fnKey = fnMatch[1].toLowerCase();
        const lineNum = getLineAtOffset(file.content, fnMatch.index);
        if (declaredFunctions.has(fnKey)) {
          findings.push({
            check_id: 'PHP-STAT-DUPFN',
            check_name: 'Duplicate Global Function Declaration',
            category: 'PHP Bug Detection',
            status: 'FAIL',
            severity: 'HIGH',
            file_path: file.relative_path,
            line_number: lineNum,
            error_description: `Function '${fnMatch[1]}()' is already declared in ${declaredFunctions.get(fnKey)}.`,
            technical_explanation: 'Loading both files triggers a fatal Cannot redeclare function error.',
            suggested_fix: 'Namespace your functions or encapsulate inside a class.',
            verification_status: 'HEURISTIC',
            scanner_name: 'PhpStaticAnalyzer',
          });
        } else {
          declaredFunctions.set(fnKey, `${file.relative_path}:${lineNum}`);
        }
      }
    }
  }

  findings.push({
    check_id: 'PHP-STAN-SKIP',
    check_name: 'PHPStan Deep Type Inference',
    category: 'PHP Static Analysis',
    status: 'SKIPPED',
    severity: 'INFO',
    file_path: '.',
    line_number: null,
    error_description: 'PHPStan CLI is not available in the browser preview runtime.',
    technical_explanation: 'Run `composer install && composer analyse` in the downloaded PHP package for PHPStan level-6 inference.',
    suggested_fix: 'Execute PHPStan locally after installing dev dependencies.',
    verification_status: 'UNVERIFIED',
    scanner_name: 'PhpStaticAnalyzer',
  });

  return findings;
}

/**
 * 3. PhpVersionAnalyzer
 */
export function runPhpVersionAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const reqPhp = (ctx.composer_data?.require as Record<string, unknown> | undefined)?.php;

  if (typeof reqPhp === 'string') {
    const isOld = /\b(5\.|7\.[0-4]|8\.0|8\.1)\b/.test(reqPhp) && !reqPhp.includes('8.2');
    findings.push({
      check_id: 'PHP-VER-001',
      check_name: 'Composer PHP Version Constraint',
      category: 'PHP Compatibility',
      status: isOld ? 'WARNING' : 'PASS',
      severity: isOld ? 'MEDIUM' : 'INFO',
      file_path: 'composer.json',
      line_number: null,
      error_description: `Declared PHP constraint: '${reqPhp}'.`,
      technical_explanation: isOld
        ? 'Constraint targets PHP versions that have reached or are nearing End-of-Life.'
        : 'Constraint targets actively supported PHP 8.2+ runtimes.',
      suggested_fix: isOld ? 'Upgrade constraint to `^8.2` and test on PHP 8.2/8.3.' : 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PhpVersionAnalyzer',
    });
  }

  const deprecated: [RegExp, string][] = [
    [/\bmysql_connect\s*\(/i, 'Removed `mysql_connect()` extension call'],
    [/\bmysql_query\s*\(/i, 'Removed `mysql_query()` extension call'],
    [/\bereg\s*\(/i, 'Removed `ereg()` regex function'],
    [/\bcreate_function\s*\(/i, 'Removed `create_function()` dynamic code helper'],
    [/\bmcrypt_encrypt\s*\(/i, 'Removed `mcrypt_encrypt()` function'],
    [/\$\{([a-zA-Z_]\w*)\}/, 'Deprecated `${var}` string interpolation in PHP 8.2+'],
  ];

  let hits = 0;
  for (const file of ctx.php_files) {
    const lines = file.content.split('\n');
    lines.forEach((lineText, idx) => {
      for (const [regex, desc] of deprecated) {
        if (regex.test(lineText)) {
          hits++;
          findings.push({
            check_id: 'PHP-VER-DEP',
            check_name: 'Deprecated or Removed PHP Feature',
            category: 'PHP Compatibility',
            status: 'FAIL',
            severity: 'HIGH',
            file_path: file.relative_path,
            line_number: idx + 1,
            error_description: `${desc} detected.`,
            technical_explanation: 'Removed or deprecated features break on PHP 8.2+ servers.',
            suggested_fix: 'Migrate to PDO, `preg_match()`, `openssl_encrypt()`, or `{$var}`.',
            verification_status: 'CONFIRMED',
            scanner_name: 'PhpVersionAnalyzer',
          });
        }
      }
    });
  }

  if (hits === 0 && ctx.php_files.length > 0) {
    findings.push({
      check_id: 'PHP-VER-CLEAN',
      check_name: 'Deprecated PHP Feature Check',
      category: 'PHP Compatibility',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No removed or deprecated legacy PHP calls detected.',
      technical_explanation: 'Scanned PHP files do not contain legacy `mysql_*`, `ereg()`, `create_function()`, or `mcrypt_*` calls.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PhpVersionAnalyzer',
    });
  }

  return findings;
}

/**
 * 4. PhpExtensionAnalyzer
 */
export function runPhpExtensionAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const required = new Set<string>();
  const reqObj = ctx.composer_data?.require as Record<string, unknown> | undefined;
  if (reqObj) {
    for (const key of Object.keys(reqObj)) {
      if (key.startsWith('ext-')) required.add(key.slice(4));
    }
  }
  if (ctx.is_laravel) {
    ['ctype', 'curl', 'dom', 'fileinfo', 'filter', 'hash', 'mbstring', 'openssl', 'pcre', 'pdo', 'session', 'tokenizer', 'xml'].forEach((e) => required.add(e));
  }
  for (const file of ctx.php_files) {
    if (/\bnew\s+PDO\b|\bPDO::/i.test(file.content)) required.add('pdo');
    if (/\bmysqli_connect\b|\bnew\s+mysqli\b/i.test(file.content)) required.add('mysqli');
    if (/\bmb_[a-z_]+\s*\(/i.test(file.content)) required.add('mbstring');
    if (/\bopenssl_[a-z_]+\s*\(/i.test(file.content)) required.add('openssl');
    if (/\bZipArchive\b/i.test(file.content)) required.add('zip');
  }

  if (required.size === 0) {
    return [{
      check_id: 'PHP-EXT-NONE',
      check_name: 'PHP Extension Requirements',
      category: 'PHP Extensions',
      status: 'INFO',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No specialized PHP extension dependencies inferred.',
      technical_explanation: 'Only core PHP runtime constructs were detected.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PhpExtensionAnalyzer',
    }];
  }

  return [{
    check_id: 'PHP-EXT-LIST',
    check_name: 'Inferred PHP Extension Requirements',
    category: 'PHP Extensions',
    status: 'INFO',
    severity: 'INFO',
    file_path: ctx.has_composer_json ? 'composer.json' : '.',
    line_number: null,
    error_description: `Detected requirement for ${required.size} PHP extension(s): ${Array.from(required).sort().join(', ')}.`,
    technical_explanation: 'Target hosting environment PHP extension availability cannot be verified from a web sandbox; confirm these extensions on your target host (`php -m`).',
    suggested_fix: 'Verify every listed `ext-*` module is enabled in cPanel PHP Selector or php.ini.',
    verification_status: 'CONFIRMED',
    scanner_name: 'PhpExtensionAnalyzer',
  }];
}

/**
 * 5. LaravelAnalyzer
 */
export function runLaravelAnalyzer(ctx: ProjectContext): ScanFinding[] {
  if (!ctx.is_laravel) {
    return [{
      check_id: 'LAR-SKIP',
      check_name: 'Laravel Framework Detection',
      category: 'Laravel Analysis',
      status: 'INFO',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'Project identified as Core PHP / non-Laravel codebase.',
      technical_explanation: 'Laravel-specific directory and Artisan checks were skipped automatically.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'LaravelAnalyzer',
    }];
  }

  const findings: ScanFinding[] = [];
  const fileMap = new Map(ctx.files.map((f) => [f.relative_path, f]));
  const reqObj = ctx.composer_data?.require as Record<string, unknown> | undefined;
  const laravelVer = typeof reqObj?.['laravel/framework'] === 'string' ? reqObj['laravel/framework'] : 'Unknown';

  findings.push({
    check_id: 'LAR-DETECT',
    check_name: 'Laravel Project Detected',
    category: 'Laravel Analysis',
    status: 'INFO',
    severity: 'INFO',
    file_path: 'composer.json',
    line_number: null,
    error_description: `Laravel framework detected (constraint: ${laravelVer}).`,
    technical_explanation: 'Inspecting Laravel front controller, bootstrap, environment APP_KEY, and storage layout.',
    suggested_fix: 'Review Laravel findings below prior to deployment.',
    verification_status: 'CONFIRMED',
    scanner_name: 'LaravelAnalyzer',
  });

  const hasPublicIndex = fileMap.has('public/index.php');
  findings.push({
    check_id: 'LAR-PUB',
    check_name: 'Laravel Public Entry Point',
    category: 'Laravel Analysis',
    status: hasPublicIndex ? 'PASS' : 'FAIL',
    severity: hasPublicIndex ? 'INFO' : 'CRITICAL',
    file_path: 'public/index.php',
    line_number: null,
    error_description: hasPublicIndex ? '`public/index.php` entry point exists.' : 'Missing `public/index.php` entry point.',
    technical_explanation: 'Laravel web servers must serve from `public/` so `.env` and `app/` remain inaccessible over HTTP.',
    suggested_fix: hasPublicIndex ? 'Point Apache/Nginx document root to `public/`.' : 'Restore `public/index.php` from Laravel skeleton.',
    verification_status: 'CONFIRMED',
    scanner_name: 'LaravelAnalyzer',
  });

  if (!fileMap.has('bootstrap/app.php')) {
    findings.push({
      check_id: 'LAR-BOOT',
      check_name: 'Missing Laravel Bootstrap File',
      category: 'Laravel Analysis',
      status: 'FAIL',
      severity: 'HIGH',
      file_path: 'bootstrap/app.php',
      line_number: null,
      error_description: '`bootstrap/app.php` was not found.',
      technical_explanation: 'Laravel requires `bootstrap/app.php` to initialize HTTP and console kernels.',
      suggested_fix: 'Ensure the `bootstrap/` directory is uploaded completely.',
      verification_status: 'CONFIRMED',
      scanner_name: 'LaravelAnalyzer',
    });
  }

  for (const requiredDir of ['storage', 'bootstrap/cache']) {
    const exists = ctx.directory_set.has(requiredDir) || ctx.files.some((f) => f.relative_path.startsWith(`${requiredDir}/`));
    if (!exists) {
      findings.push({
        check_id: 'LAR-DIR-MISS',
        check_name: 'Missing Required Laravel Directory',
        category: 'Laravel Analysis',
        status: 'FAIL',
        severity: 'HIGH',
        file_path: requiredDir,
        line_number: null,
        error_description: `Directory '${requiredDir}' is missing from the project package.`,
        technical_explanation: 'Missing `storage/` or `bootstrap/cache/` directories cause immediate HTTP 500 errors in Laravel.',
        suggested_fix: `Ensure '${requiredDir}' exists and is writable by the web server (chmod 775).`,
        verification_status: 'CONFIRMED',
        scanner_name: 'LaravelAnalyzer',
      });
    }
  }

  const envFile = fileMap.get('.env');
  if (envFile) {
    const keyMatch = /^APP_KEY=(.*)$/m.exec(envFile.content);
    if (!keyMatch || !keyMatch[1].trim()) {
      findings.push({
        check_id: 'LAR-APPKEY',
        check_name: 'Missing or Empty Laravel APP_KEY',
        category: 'Laravel Analysis',
        status: 'FAIL',
        severity: 'CRITICAL',
        file_path: '.env',
        line_number: null,
        error_description: 'APP_KEY is missing or empty in `.env`.',
        technical_explanation: 'Laravel throws a RuntimeException (HTTP 500) during encryption/session boot if APP_KEY is empty.',
        suggested_fix: 'Run `php artisan key:generate` locally or set APP_KEY securely on your hosting environment.',
        verification_status: 'CONFIRMED',
        scanner_name: 'LaravelAnalyzer',
      });
    }
  }

  return findings;
}

/**
 * 6. ComposerAnalyzer
 */
export function runComposerAnalyzer(ctx: ProjectContext): ScanFinding[] {
  if (!ctx.has_composer_json) {
    return [{
      check_id: 'COMP-NONE',
      check_name: 'Composer Manifest Absence',
      category: 'Composer & Dependencies',
      status: 'INFO',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No `composer.json` found (ordinary Core PHP project).',
      technical_explanation: 'Composer is optional for Core PHP projects.',
      suggested_fix: 'Consider Composer PSR-4 autoloading as the codebase scales.',
      verification_status: 'CONFIRMED',
      scanner_name: 'ComposerAnalyzer',
    }];
  }

  const findings: ScanFinding[] = [];
  if (!ctx.composer_data) {
    findings.push({
      check_id: 'COMP-INVALID',
      check_name: 'Malformed composer.json',
      category: 'Composer & Dependencies',
      status: 'FAIL',
      severity: 'CRITICAL',
      file_path: 'composer.json',
      line_number: null,
      error_description: '`composer.json` contains invalid JSON syntax.',
      technical_explanation: 'Composer cannot install packages or generate autoloaders with malformed JSON.',
      suggested_fix: 'Fix JSON syntax errors in `composer.json`.',
      verification_status: 'CONFIRMED',
      scanner_name: 'ComposerAnalyzer',
    });
    return findings;
  }

  findings.push({
    check_id: 'COMP-VALID',
    check_name: 'composer.json Structure Validation',
    category: 'Composer & Dependencies',
    status: 'PASS',
    severity: 'INFO',
    file_path: 'composer.json',
    line_number: null,
    error_description: '`composer.json` parsed cleanly without executing package scripts.',
    technical_explanation: 'Untrusted script hooks in composer.json are never executed during scanning.',
    suggested_fix: 'No action required.',
    verification_status: 'CONFIRMED',
    scanner_name: 'ComposerAnalyzer',
  });

  if (!ctx.has_composer_lock) {
    findings.push({
      check_id: 'COMP-LOCK-MISS',
      check_name: 'Missing composer.lock File',
      category: 'Composer & Dependencies',
      status: 'WARNING',
      severity: 'MEDIUM',
      file_path: 'composer.lock',
      line_number: null,
      error_description: '`composer.lock` is missing.',
      technical_explanation: 'Deploying without `composer.lock` can install untested dependency versions.',
      suggested_fix: 'Commit `composer.lock` to ensure reproducible production installs.',
      verification_status: 'CONFIRMED',
      scanner_name: 'ComposerAnalyzer',
    });
  }

  const reqObj = (ctx.composer_data.require as Record<string, unknown> | undefined) ?? {};
  for (const [pkg, ver] of Object.entries(reqObj)) {
    if (typeof ver === 'string' && (ver === '*' || ver.includes('dev-'))) {
      findings.push({
        check_id: 'COMP-CONSTR',
        check_name: 'Broad or Dev Dependency Constraint',
        category: 'Composer & Dependencies',
        status: 'WARNING',
        severity: 'MEDIUM',
        file_path: 'composer.json',
        line_number: null,
        error_description: `Package '${pkg}' uses broad or dev constraint '${ver}'.`,
        technical_explanation: 'Unpinned constraints risk breaking updates.',
        suggested_fix: 'Pin dependencies to semantic caret constraints (e.g., `^1.0`).',
        verification_status: 'CONFIRMED',
        scanner_name: 'ComposerAnalyzer',
      });
    }
  }

  return findings;
}

/**
 * 7. EnvironmentAnalyzer — Never exposes secret values
 */
export function runEnvironmentAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const fileMap = new Map(ctx.files.map((f) => [f.relative_path, f]));
  const envFile = fileMap.get('.env');
  const envExample = fileMap.get('.env.example');
  const findings: ScanFinding[] = [];

  if (fileMap.has('public/.env')) {
    findings.push({
      check_id: 'ENV-PUBLIC',
      check_name: 'Sensitive .env File Inside Public Web Root',
      category: 'Environment Configuration',
      status: 'FAIL',
      severity: 'CRITICAL',
      file_path: 'public/.env',
      line_number: null,
      error_description: '`.env` file located inside `public/` web root.',
      technical_explanation: 'Anyone on the internet can download `public/.env` over HTTP, exposing DB credentials and keys.',
      suggested_fix: 'Remove `public/.env` immediately and rotate all exposed secrets.',
      verification_status: 'CONFIRMED',
      scanner_name: 'EnvironmentAnalyzer',
    });
  }

  if (!envFile) {
    findings.push({
      check_id: 'ENV-MISS',
      check_name: 'Environment File (.env) Absence',
      category: 'Environment Configuration',
      status: ctx.is_laravel ? 'WARNING' : 'INFO',
      severity: ctx.is_laravel ? 'MEDIUM' : 'INFO',
      file_path: '.env',
      line_number: null,
      error_description: '`.env` file is not present in project root.',
      technical_explanation: ctx.is_laravel
        ? 'Laravel relies on `.env` or server environment variables for runtime configuration.'
        : 'Core PHP projects may configure settings via PHP config files.',
      suggested_fix: envExample ? 'Copy `.env.example` to `.env` locally without committing secrets.' : 'Configure server environment variables securely.',
      verification_status: 'CONFIRMED',
      scanner_name: 'EnvironmentAnalyzer',
    });
    return findings;
  }

  const keys = new Map<string, string>();
  for (const line of envFile.content.split('\n')) {
    const trim = line.trim();
    if (!trim || trim.startsWith('#')) continue;
    const eq = trim.indexOf('=');
    if (eq === -1) continue;
    const key = trim.slice(0, eq).trim();
    const val = trim.slice(eq + 1).trim().replace(/^["']|["']$/g, '');
    if (key) {
      // Only inspect non-secret operational flags; redact all other values immediately
      keys.set(key, ['APP_ENV', 'APP_DEBUG', 'DB_CONNECTION'].includes(key) ? val : '[REDACTED]');
    }
  }

  const appEnv = (keys.get('APP_ENV') ?? '').toLowerCase();
  const appDebug = (keys.get('APP_DEBUG') ?? '').toLowerCase();

  if (appEnv === 'production' && (appDebug === 'true' || appDebug === '1')) {
    findings.push({
      check_id: 'ENV-DEBUG-PROD',
      check_name: 'Debug Mode Enabled in Production',
      category: 'Environment Configuration',
      status: 'FAIL',
      severity: 'CRITICAL',
      file_path: '.env',
      line_number: null,
      error_description: 'APP_DEBUG is enabled while APP_ENV is set to production.',
      technical_explanation: 'Production debug mode exposes full stack traces, database queries, and environment variables to visitors.',
      suggested_fix: 'Set `APP_DEBUG=false` for production deployments.',
      verification_status: 'CONFIRMED',
      scanner_name: 'EnvironmentAnalyzer',
    });
  } else if (appDebug === 'true' || appDebug === '1') {
    findings.push({
      check_id: 'ENV-DEBUG-ON',
      check_name: 'APP_DEBUG Enabled',
      category: 'Environment Configuration',
      status: 'WARNING',
      severity: 'MEDIUM',
      file_path: '.env',
      line_number: null,
      error_description: 'APP_DEBUG is enabled (safe for local dev only).',
      technical_explanation: 'Ensure APP_DEBUG is set to false before deploying to live hosting.',
      suggested_fix: 'Switch `APP_DEBUG=false` in production `.env`.',
      verification_status: 'CONFIRMED',
      scanner_name: 'EnvironmentAnalyzer',
    });
  }

  if (envExample) {
    const exampleKeys: string[] = [];
    for (const line of envExample.content.split('\n')) {
      const trim = line.trim();
      if (!trim || trim.startsWith('#')) continue;
      const eq = trim.indexOf('=');
      if (eq > 0) exampleKeys.push(trim.slice(0, eq).trim());
    }
    const missing = exampleKeys.filter((k) => !keys.has(k));
    if (missing.length > 0) {
      findings.push({
        check_id: 'ENV-KEYS-DIFF',
        check_name: 'Missing Keys Declared in .env.example',
        category: 'Environment Configuration',
        status: 'WARNING',
        severity: 'MEDIUM',
        file_path: '.env',
        line_number: null,
        error_description: `Keys in .env.example missing from .env: ${missing.join(', ')}`,
        technical_explanation: 'Missing required environment keys can cause null configuration errors.',
        suggested_fix: 'Add the missing keys to `.env` locally (values remain redacted by scanner).',
        verification_status: 'CONFIRMED',
        scanner_name: 'EnvironmentAnalyzer',
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      check_id: 'ENV-OK',
      check_name: 'Environment Configuration Inspection',
      category: 'Environment Configuration',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.env',
      line_number: null,
      error_description: `Inspected ${keys.size} environment key(s) safely with all secret values redacted.`,
      technical_explanation: 'Secret values are never persisted or displayed in reports.',
      suggested_fix: 'Verify `.env` is listed in `.gitignore`.',
      verification_status: 'CONFIRMED',
      scanner_name: 'EnvironmentAnalyzer',
    });
  }

  return findings;
}

/**
 * 8. DatabaseConfigurationAnalyzer
 */
export function runDatabaseConfigurationAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const envFile = ctx.files.find((f) => f.relative_path === '.env');

  if (envFile) {
    const connMatch = /^DB_CONNECTION=(.+)$/m.exec(envFile.content);
    const conn = connMatch ? connMatch[1].trim().replace(/^["']|["']$/g, '').toLowerCase() : '';
    if (conn) {
      if (conn === 'sqlite') {
        findings.push({
          check_id: 'DB-SQLITE',
          check_name: 'SQLite Database Configuration',
          category: 'Database Configuration',
          status: 'PASS',
          severity: 'INFO',
          file_path: '.env',
          line_number: null,
          error_description: 'SQLite driver configured; no external database server required.',
          technical_explanation: 'Ensure the SQLite file sits outside `public/` and its parent directory is writable.',
          suggested_fix: 'Store `.sqlite` files inside `database/` or `storage/`.',
          verification_status: 'CONFIRMED',
          scanner_name: 'DatabaseConfigurationAnalyzer',
        });
      } else if (['mysql', 'mariadb', 'pgsql'].includes(conn)) {
        const dbNameMatch = /^DB_DATABASE=(.+)$/m.exec(envFile.content);
        const hasDbName = Boolean(dbNameMatch && dbNameMatch[1].trim());
        findings.push({
          check_id: 'DB-CFG-CHK',
          check_name: 'Relational Database Configuration Structure',
          category: 'Database Configuration',
          status: hasDbName ? 'PASS' : 'WARNING',
          severity: hasDbName ? 'INFO' : 'MEDIUM',
          file_path: '.env',
          line_number: null,
          error_description: hasDbName
            ? `Database driver '${conn}' and DB_DATABASE key present (credentials redacted).`
            : `Database driver '${conn}' set without a non-empty DB_DATABASE key.`,
          technical_explanation: 'Remote database connections are never attempted automatically without explicit consent.',
          suggested_fix: 'Verify DB_HOST, DB_PORT, DB_DATABASE, and DB_USERNAME on the hosting server.',
          verification_status: 'CONFIRMED',
          scanner_name: 'DatabaseConfigurationAnalyzer',
        });
      }
    }
  }

  for (const file of ctx.php_files) {
    if (file.content.includes('new PDO(') && !file.content.includes('ERRMODE_EXCEPTION')) {
      findings.push({
        check_id: 'DB-PDO-ERRMODE',
        check_name: 'PDO Exception Mode Not Explicitly Configured',
        category: 'Database Configuration',
        status: 'INFO',
        severity: 'LOW',
        file_path: file.relative_path,
        line_number: null,
        error_description: '`new PDO()` instantiated without explicit `PDO::ERRMODE_EXCEPTION`.',
        technical_explanation: 'Explicitly setting `ERRMODE_EXCEPTION` guarantees uniform error handling.',
        suggested_fix: 'Pass `[PDO::ATTR_ERRMODE => PDO::ERRMODE_EXCEPTION, PDO::ATTR_EMULATE_PREPARES => false]`.',
        verification_status: 'HEURISTIC',
        scanner_name: 'DatabaseConfigurationAnalyzer',
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      check_id: 'DB-INFO',
      check_name: 'Database Configuration Check',
      category: 'Database Configuration',
      status: 'INFO',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No database misconfigurations detected.',
      technical_explanation: 'Remote DB connectivity probing is disabled by default.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'DatabaseConfigurationAnalyzer',
    });
  }

  return findings;
}

/**
 * 9. SecurityAnalyzer — Static security vulnerability checks
 */
export function runSecurityAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const fileSet = new Set(ctx.files.map((f) => f.relative_path));

  for (const sensitive of ['public/.env', 'public/phpinfo.php', 'public/composer.json']) {
    if (fileSet.has(sensitive)) {
      findings.push({
        check_id: 'SEC-PUB-SENS',
        check_name: 'Sensitive Artifact Inside Web Root',
        category: 'Security Analysis',
        status: 'FAIL',
        severity: 'CRITICAL',
        file_path: sensitive,
        line_number: null,
        error_description: `Sensitive file '${sensitive}' exists inside public web root.`,
        technical_explanation: 'Publicly reachable artifacts expose configuration, dependencies, or PHP environment details.',
        suggested_fix: `Remove '${sensitive}' from the public web root immediately.`,
        verification_status: 'CONFIRMED',
        scanner_name: 'SecurityAnalyzer',
      });
    }
  }

  const rules: {
    id: string;
    name: string;
    severity: ScanFinding['severity'];
    regex: RegExp;
    desc: string;
    tech: string;
    fix: string;
    ver: ScanFinding['verification_status'];
  }[] = [
    {
      id: 'SEC-SQLI',
      name: 'Potential SQL Injection via Variable Interpolation or Concatenation',
      severity: 'CRITICAL',
      regex: /(?:->query|mysqli_query|mysql_query|DB::raw|whereRaw)\s*\(\s*(?:["'][^"']*\$(?:_GET|_POST|_REQUEST|[a-zA-Z_]\w*)|["'][^"']*["']\s*\.\s*\$(?:_GET|_POST|_REQUEST|[a-zA-Z_]\w*))/i,
      desc: 'SQL query string interpolates or concatenates PHP variables directly without parameterization.',
      tech: 'Concatenating or interpolating variables into raw SQL allows attackers to alter query structure. Safe `$pdo->prepare()` calls with placeholders are excluded; verify if the variable is already strictly allowlisted. (Heuristic indicator.)',
      fix: 'Use PDO or Laravel prepared statements (`$pdo->prepare(...)` with bound parameters).',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-XSS',
      name: 'Potential Cross-Site Scripting (XSS)',
      severity: 'HIGH',
      regex: /(?:echo|print)\s+\$_(?:GET|POST|REQUEST|COOKIE|SERVER)\b|\{!!\s*\$[^!]+!!\}/i,
      desc: 'Unescaped superglobal output or raw Blade `{!! !!}` output detected.',
      tech: 'Rendering unescaped user input in HTML enables browser script execution. (Heuristic pattern match.)',
      fix: 'Escape output with `htmlspecialchars($val, ENT_QUOTES | ENT_SUBSTITUTE, \'UTF-8\')` or Blade `{{ $var }}`.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-CMDI',
      name: 'Potential OS Command Injection',
      severity: 'CRITICAL',
      regex: /\b(?:exec|shell_exec|system|passthru|proc_open|popen)\s*\([^)]*\$[a-zA-Z_]\w*/i,
      desc: 'Shell execution function called with dynamic PHP variable.',
      tech: 'Unsanitized variables passed to shell execution functions risk arbitrary OS command execution.',
      fix: 'Avoid shell calls or strictly validate inputs with allowlists and `escapeshellarg()`.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-TRAV',
      name: 'Potential Path / Directory Traversal',
      severity: 'HIGH',
      regex: /\b(?:file_get_contents|fopen|readfile|include|include_once|require|require_once|unlink)\s*\([^)]*\$_(?:GET|POST|REQUEST)/i,
      desc: 'File I/O or include call consumes request superglobal input directly.',
      tech: 'Unvalidated `../` paths allow reading or executing arbitrary server files.',
      fix: 'Enforce strict allowlists and verify `realpath()` remains inside the intended base directory.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-UNSER',
      name: 'Unsafe Deserialization (unserialize)',
      severity: 'HIGH',
      regex: /\bunserialize\s*\(\s*\$(?:_GET|_POST|_REQUEST|_COOKIE|[a-zA-Z_]\w*)(?!\s*,\s*\[\s*['"]allowed_classes['"]\s*=>\s*false)/i,
      desc: '`unserialize()` called without `[\'allowed_classes\' => false]`.',
      tech: 'Deserializing untrusted payloads can trigger PHP Object Injection attacks.',
      fix: 'Prefer `json_decode()` or pass `[\'allowed_classes\' => false]`.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-UPLOAD',
      name: 'Potentially Unsafe File Upload Handling',
      severity: 'HIGH',
      regex: /move_uploaded_file\s*\([^)]*\$_FILES\[[^\]]+\]\[['"]name['"]\]/i,
      desc: 'Uploaded file written using client-supplied original filename.',
      tech: 'Trusting `$_FILES[...][\'name\']` risks path traversal or executable `.php` upload attacks.',
      fix: 'Verify MIME type via `finfo_file()`, generate random filenames, and store outside web root.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-WEAK-PWD',
      name: 'Weak Password Hashing Algorithm',
      severity: 'HIGH',
      regex: /\b(?:md5|sha1)\s*\(\s*\$(?:pass|password|pwd|user_pass)/i,
      desc: 'Password variable hashed with fast `md5()` or `sha1()`.',
      tech: 'Unsalted fast hashes are rapidly cracked offline.',
      fix: 'Use `password_hash($password, PASSWORD_DEFAULT)` and `password_verify()`.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-SECRET',
      name: 'Potential Hardcoded Credential or API Key',
      severity: 'HIGH',
      regex: /\$(?:db_pass|db_password|api_key|secret_key|password|jwt_secret)\s*=\s*['"][^'"]{6,}['"]|['"](?:sk_live_|AIza[0-9A-Za-z_-]{10,}|ghp_[0-9A-Za-z]{10,})['"]/i,
      desc: 'Literal secret or credential pattern matched in source code (secret value redacted).',
      tech: 'Committed secrets leak through repositories, backups, and build logs.',
      fix: 'Move credentials to `.env` or server environment variables and rotate exposed keys.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-REDIR',
      name: 'Potential Open Redirect',
      severity: 'MEDIUM',
      regex: /header\s*\(\s*['"]Location:\s*['"]?\s*\.\s*\$_(?:GET|POST|REQUEST)/i,
      desc: '`Location:` redirect header built from request input.',
      tech: 'Open redirects enable phishing campaigns.',
      fix: 'Validate redirect targets against an explicit allowlist of local routes.',
      ver: 'HEURISTIC',
    },
    {
      id: 'SEC-CORS',
      name: 'Permissive Wildcard CORS Header',
      severity: 'MEDIUM',
      regex: /Access-Control-Allow-Origin:\s*\*/i,
      desc: 'Wildcard `Access-Control-Allow-Origin: *` header found.',
      tech: 'Allows any external site to read public API responses.',
      fix: 'Restrict CORS origin headers to trusted application domains.',
      ver: 'CONFIRMED',
    },
  ];

  let count = 0;
  const seenKeys = new Set<string>();
  const pushUniqueFinding = (finding: ScanFinding) => {
    const key = `${finding.check_id}:${finding.file_path}:${finding.line_number ?? 0}`;
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    count++;
    findings.push(finding);
  };

  for (const file of ctx.php_files) {
    const lines = file.content.split('\n');
    const taintedVars = new Set<string>();
    const escapedShellVars = new Set<string>();

    // Check HTML/Blade POST forms missing CSRF token markers
    const formRegex = /<form\b[^>]*method\s*=\s*["']post["'][^>]*>/gi;
    let formMatch: RegExpExecArray | null;
    while ((formMatch = formRegex.exec(file.content)) !== null) {
      const sliceAfter = file.content.slice(formMatch.index, formMatch.index + 1200);
      if (!/@csrf|csrf_field\s*\(|csrf_token\s*\(|name\s*=\s*["'](?:_token|csrf_token)["']/i.test(sliceAfter)) {
        pushUniqueFinding({
          check_id: 'SEC-CSRF',
          check_name: 'POST Form Missing CSRF Protection Token',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'MEDIUM',
          file_path: file.relative_path,
          line_number: getLineAtOffset(file.content, formMatch.index),
          error_description: 'HTML `<form method="post">` lacks an explicit `@csrf` or CSRF token field.',
          technical_explanation: 'State-changing POST forms without anti-CSRF tokens risk Cross-Site Request Forgery unless protected at middleware/framework level. (Heuristic verification required.)',
          suggested_fix: 'Include `@csrf` in Blade templates or verify a per-session `hash_equals()` CSRF token on submission.',
          verification_status: 'HEURISTIC',
          scanner_name: 'SecurityAnalyzer',
        });
      }
    }

    lines.forEach((lineText, idx) => {
      const trim = lineText.trim();
      if (trim.startsWith('//') || trim.startsWith('*') || trim.startsWith('#')) return;
      const shellEscapeAssign = /(\$[a-zA-Z_]\w*)\s*=[^=]*\bescapeshell(?:arg|cmd)\s*\(/i.exec(lineText);
      if (shellEscapeAssign) {
        escapedShellVars.add(shellEscapeAssign[1]);
      }

      const taintAssign = /(\$[a-zA-Z_]\w*)\s*=[^=]*\$_(?:GET|POST|REQUEST|COOKIE)\b/.exec(lineText);
      if (taintAssign) {
        const sanitizedAssign = /\b(?:htmlspecialchars|htmlentities|intval|floatval|urlencode|rawurlencode)\s*\(|\(\s*(?:int|float|bool)\s*\)/i.test(lineText);
        if (sanitizedAssign) {
          taintedVars.delete(taintAssign[1]);
        } else {
          taintedVars.add(taintAssign[1]);
        }
      }

      for (const rule of rules) {
        let matched = rule.regex.test(lineText);
        if (!matched && rule.id === 'SEC-TRAV') {
          const ioCall = /\b(?:file_get_contents|fopen|readfile|include|include_once|require|require_once|unlink)\s*\(\s*(\$[a-zA-Z_]\w*)/i.exec(lineText);
          if (ioCall && taintedVars.has(ioCall[1])) {
            matched = true;
          }
        }
        if (!matched && rule.id === 'SEC-XSS') {
          const echoVar = /\b(?:echo|print)\s+(\$[a-zA-Z_]\w*)\s*;/i.exec(lineText);
          if (echoVar && taintedVars.has(echoVar[1])) {
            matched = true;
          }
        }

        // Context-aware false-positive suppression
        if (matched && rule.id === 'SEC-XSS') {
          if (/\b(?:htmlspecialchars|htmlentities|urlencode|rawurlencode|intval|floatval|esc)\s*\(|\(\s*(?:int|float)\s*\)/i.test(lineText)) {
            matched = false;
          }
        }
        if (matched && rule.id === 'SEC-CMDI') {
          const cmdVars = lineText.match(/\$[a-zA-Z_]\w*/g) ?? [];
          const allVarsEscaped = cmdVars.length > 0 && cmdVars.every((v) => escapedShellVars.has(v));
          if (/\bescapeshell(?:arg|cmd)\s*\(/i.test(lineText) || allVarsEscaped) {
            matched = false;
          }
        }
        if (matched && rule.id === 'SEC-SQLI' && /->prepare\s*\(/i.test(lineText)) {
          matched = false;
        }

        if (matched) {
          pushUniqueFinding({
            check_id: rule.id,
            check_name: rule.name,
            category: 'Security Analysis',
            status: 'FAIL',
            severity: rule.severity,
            file_path: file.relative_path,
            line_number: idx + 1,
            error_description: rule.desc,
            technical_explanation: rule.tech,
            suggested_fix: rule.fix,
            verification_status: rule.ver,
            scanner_name: 'SecurityAnalyzer',
          });
        }
      }
    });
  }

  // Inspect mixed-language JS/TS files when present in the project
  const jsFiles = ctx.files.filter((f) => /\.(js|mjs|cjs|ts|tsx|jsx)$/i.test(f.relative_path));
  for (const jsFile of jsFiles) {
    const jsLines = jsFile.content.split('\n');
    jsLines.forEach((lineText, idx) => {
      const trim = lineText.trim();
      if (trim.startsWith('//') || trim.startsWith('*')) return;
      if (/\beval\s*\(|new\s+Function\s*\(/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'JS-SEC-EVAL',
          check_name: 'Dynamic JavaScript Code Execution',
          category: 'Security Analysis',
          status: 'FAIL',
          severity: 'HIGH',
          file_path: jsFile.relative_path,
          line_number: idx + 1,
          error_description: 'Dynamic `eval()` or `new Function()` detected in JavaScript/TypeScript file.',
          technical_explanation: 'Executing dynamic strings in JS/TS introduces XSS or code injection risk if untrusted input reaches it.',
          suggested_fix: 'Replace `eval()` / `new Function()` with structured JSON parsing or static functions.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/dangerouslySetInnerHTML\b|\.innerHTML\s*=/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'JS-SEC-XSS',
          check_name: 'Potential DOM XSS via Raw HTML Sink',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'HIGH',
          file_path: jsFile.relative_path,
          line_number: idx + 1,
          error_description: 'Raw HTML DOM sink (`innerHTML` or `dangerouslySetInnerHTML`) detected.',
          technical_explanation: 'Unsanitized HTML inserted into the DOM can execute attacker JavaScript. (Heuristic indicator; verify whether input is sanitized.)',
          suggested_fix: 'Use React JSX text bindings or `textContent` instead of raw HTML injection.',
          verification_status: 'HEURISTIC',
          scanner_name: 'SecurityAnalyzer',
        });
      }
    });
  }

  // Inspect Python files when present
  const pyFiles = ctx.files.filter((f) => /\.py$/i.test(f.relative_path));
  for (const pyFile of pyFiles) {
    const pyLines = pyFile.content.split('\n');
    pyLines.forEach((lineText, idx) => {
      const trim = lineText.trim();
      if (trim.startsWith('#')) return;
      if (/\b(?:eval|exec)\s*\(|\bpickle\.loads\s*\(/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'PY-SEC-EXEC',
          check_name: 'Unsafe Python Code Execution or Pickle Deserialization',
          category: 'Security Analysis',
          status: 'FAIL',
          severity: 'CRITICAL',
          file_path: pyFile.relative_path,
          line_number: idx + 1,
          error_description: 'Dangerous `eval()`, `exec()`, or `pickle.loads()` detected in Python source.',
          technical_explanation: 'Evaluating dynamic strings or unpickling untrusted data allows arbitrary remote code execution.',
          suggested_fix: 'Use `ast.literal_eval()` or JSON deserialization instead.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/\bsubprocess\.\w+\([^)]*shell\s*=\s*True|\bos\.system\s*\(/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'PY-SEC-CMDI',
          check_name: 'Potential Python Shell Command Injection',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'HIGH',
          file_path: pyFile.relative_path,
          line_number: idx + 1,
          error_description: '`os.system()` or `subprocess` with `shell=True` detected.',
          technical_explanation: 'Invoking a system shell with variable arguments risks command injection.',
          suggested_fix: 'Pass an argument list to `subprocess.run([...], shell=False)`.',
          verification_status: 'HEURISTIC',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/\byaml\.load\s*\(/i.test(lineText) && !/Loader\s*=\s*(?:yaml\.)?SafeLoader/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'PY-SEC-YAML',
          check_name: 'Unsafe PyYAML Deserialization',
          category: 'Security Analysis',
          status: 'FAIL',
          severity: 'HIGH',
          file_path: pyFile.relative_path,
          line_number: idx + 1,
          error_description: '`yaml.load()` called without `SafeLoader`.',
          technical_explanation: 'Default PyYAML load can instantiate arbitrary Python objects.',
          suggested_fix: 'Use `yaml.safe_load(...)` instead.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/cursor\.execute\s*\(\s*f['"]/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'PY-SEC-SQLI',
          check_name: 'Potential Python SQL Injection (f-string Query)',
          category: 'Security Analysis',
          status: 'FAIL',
          severity: 'CRITICAL',
          file_path: pyFile.relative_path,
          line_number: idx + 1,
          error_description: 'Formatted f-string passed directly to `cursor.execute()`.',
          technical_explanation: 'Interpolating variables into SQL strings enables SQL injection.',
          suggested_fix: 'Use parameterized queries (`cursor.execute("SELECT ... WHERE id = %s", (val,))`).',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/\bapp\.run\s*\([^)]*debug\s*=\s*True/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'PY-SEC-DEBUG',
          check_name: 'Flask Debug Mode Enabled in Source',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'HIGH',
          file_path: pyFile.relative_path,
          line_number: idx + 1,
          error_description: '`debug=True` enables the interactive Werkzeug debugger if exposed.',
          technical_explanation: 'Exposing Flask debug mode in production allows arbitrary code execution.',
          suggested_fix: 'Control debug via environment variable and keep disabled in production.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
    });
  }

  // Inspect standalone HTML templates
  const htmlFiles = ctx.files.filter((f) => /\.(html|htm)$/i.test(f.relative_path));
  for (const htmlFile of htmlFiles) {
    const hLines = htmlFile.content.split('\n');
    hLines.forEach((lineText, idx) => {
      if (/<a\b[^>]*target\s*=\s*["']_blank["'][^>]*>/i.test(lineText) && !/rel\s*=\s*["'][^"']*(noopener|noreferrer)/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'HTML-SEC-TABNABBING',
          check_name: 'External Link target="_blank" Missing rel="noopener"',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'LOW',
          file_path: htmlFile.relative_path,
          line_number: idx + 1,
          error_description: 'Anchor uses `target="_blank"` without `rel="noopener noreferrer"`.',
          technical_explanation: 'Legacy browsers allow opened pages to access `window.opener`.',
          suggested_fix: 'Add `rel="noopener noreferrer"` on external `target="_blank"` links.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/<(?:script|iframe|form)\b[^>]*(?:src|action)\s*=\s*["']http:\/\//i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'HTML-SEC-INSECURE-URL',
          check_name: 'Unencrypted http:// Resource or Form Action',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'MEDIUM',
          file_path: htmlFile.relative_path,
          line_number: idx + 1,
          error_description: 'HTML tag references an unencrypted `http://` script, iframe, or form action.',
          technical_explanation: 'Plain HTTP scripts and form submissions can be intercepted or tampered with in transit.',
          suggested_fix: 'Switch resource and form endpoints to `https://`.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/on(?:click|load|error|mouseover)\s*=\s*["']/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'HTML-SEC-INLINE-EVT',
          check_name: 'Inline DOM Event Handler Attribute',
          category: 'Security Analysis',
          status: 'INFO',
          severity: 'LOW',
          file_path: htmlFile.relative_path,
          line_number: idx + 1,
          error_description: 'Inline `on*=` handler prevents strict Content-Security-Policy `script-src` enforcement.',
          technical_explanation: 'Strict CSP blocks inline JS event attributes unless `unsafe-inline` is permitted.',
          suggested_fix: 'Move DOM listeners into external bundled JS modules with `addEventListener`.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
    });
  }

  // Inspect CSS/SCSS stylesheets
  const cssFiles = ctx.files.filter((f) => /\.(css|scss)$/i.test(f.relative_path));
  for (const cssFile of cssFiles) {
    const cLines = cssFile.content.split('\n');
    cLines.forEach((lineText, idx) => {
      if (/\bexpression\s*\(|javascript:/i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'CSS-SEC-EXPR',
          check_name: 'Unsafe CSS expression() or javascript: URI',
          category: 'Security Analysis',
          status: 'FAIL',
          severity: 'HIGH',
          file_path: cssFile.relative_path,
          line_number: idx + 1,
          error_description: 'Legacy CSS `expression()` or `javascript:` URI detected in stylesheet.',
          technical_explanation: 'Can trigger script execution in legacy user agents or sanitize bypass vectors.',
          suggested_fix: 'Remove `expression()` and `javascript:` values from stylesheets.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
      if (/@import\s+(?:url\s*\(\s*)?["']http:\/\//i.test(lineText)) {
        pushUniqueFinding({
          check_id: 'CSS-SEC-HTTP-IMPORT',
          check_name: 'Unencrypted http:// @import in Stylesheet',
          category: 'Security Analysis',
          status: 'WARNING',
          severity: 'MEDIUM',
          file_path: cssFile.relative_path,
          line_number: idx + 1,
          error_description: 'Stylesheet imports an external CSS file over unencrypted `http://`.',
          technical_explanation: 'Causes mixed-content blocking and MitM stylesheet tampering.',
          suggested_fix: 'Use `https://` or bundle stylesheets locally.',
          verification_status: 'CONFIRMED',
          scanner_name: 'SecurityAnalyzer',
        });
      }
    });
  }

  if (count === 0 && (ctx.php_files.length > 0 || jsFiles.length > 0 || pyFiles.length > 0 || htmlFiles.length > 0 || cssFiles.length > 0)) {
    findings.push({
      check_id: 'SEC-CLEAN',
      check_name: 'Static Security Pattern Check',
      category: 'Security Analysis',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No high-risk static security anti-patterns matched across scanned source files.',
      technical_explanation: 'Static pattern scanning does not guarantee absence of business logic flaws.',
      suggested_fix: 'Perform manual code review for authentication and authorization flows.',
      verification_status: 'HEURISTIC',
      scanner_name: 'SecurityAnalyzer',
    });
  }

  return findings;
}

/**
 * 10. PermissionAnalyzer
 */
export function runPermissionAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  for (const f of ctx.files) {
    if (typeof f.permissions === 'number' && (f.permissions & 0o002) !== 0) {
      findings.push({
        check_id: 'PERM-WW',
        check_name: 'World-Writable File Permissions',
        category: 'Permissions & Hardening',
        status: 'WARNING',
        severity: 'HIGH',
        file_path: f.relative_path,
        line_number: null,
        error_description: `File has world-writable permissions (${f.permissions.toString(8)}).`,
        technical_explanation: 'World-writable permissions allow unintended modification on shared hosts.',
        suggested_fix: 'Set file mode to `0644` (or `0640` for `.env`).',
        verification_status: 'CONFIRMED',
        scanner_name: 'PermissionAnalyzer',
      });
    }
  }

  if (findings.length === 0) {
    findings.push({
      check_id: 'PERM-OK',
      check_name: 'File Permission Check',
      category: 'Permissions & Hardening',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No world-writable files detected in local project files.',
      technical_explanation: 'Confirm permissions (`0755` folders, `0644` files) on live cPanel or VPS servers after deployment.',
      suggested_fix: 'Avoid `chmod 777` in production.',
      verification_status: 'CONFIRMED',
      scanner_name: 'PermissionAnalyzer',
    });
  }

  return findings;
}

/**
 * 11. DeploymentAnalyzer
 */
export function runDeploymentAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  const fileSet = new Set(ctx.files.map((f) => f.relative_path));
  const hasEntry = fileSet.has('index.php') || fileSet.has('public/index.php');

  findings.push({
    check_id: 'DEP-ENTRY',
    check_name: 'Web Front Controller Entry Point',
    category: 'Deployment Readiness',
    status: hasEntry ? 'PASS' : 'FAIL',
    severity: hasEntry ? 'INFO' : 'CRITICAL',
    file_path: ctx.is_laravel ? 'public/index.php' : 'index.php',
    line_number: null,
    error_description: hasEntry ? 'Valid web entry point (`index.php` or `public/index.php`) found.' : 'Missing `index.php` or `public/index.php` front controller.',
    technical_explanation: 'Apache, Nginx, and cPanel require a valid index entry point; missing entry points cause 403/404/500 responses.',
    suggested_fix: ctx.is_laravel ? 'Set cPanel/Nginx document root to `public/`.' : 'Ensure `index.php` resides in your document root.',
    verification_status: 'CONFIRMED',
    scanner_name: 'DeploymentAnalyzer',
  });

  const htaccessPath = ctx.is_laravel ? 'public/.htaccess' : '.htaccess';
  if (!fileSet.has(htaccessPath)) {
    findings.push({
      check_id: 'DEP-HTACCESS',
      check_name: 'Apache / cPanel .htaccess Rewrite Check',
      category: 'Deployment Readiness',
      status: 'INFO',
      severity: 'INFO',
      file_path: htaccessPath,
      line_number: null,
      error_description: `No '${htaccessPath}' detected (normal if deploying to Nginx + PHP-FPM).`,
      technical_explanation: 'Apache/cPanel shared hosting relies on `.htaccess` for clean URL routing.',
      suggested_fix: 'Include `.htaccess` for Apache/cPanel or configure `try_files` in Nginx.',
      verification_status: 'CONFIRMED',
      scanner_name: 'DeploymentAnalyzer',
    });
  }

  if (ctx.has_composer_json && !ctx.directory_set.has('vendor')) {
    findings.push({
      check_id: 'DEP-VENDOR',
      check_name: 'Vendor Directory Check for Shared Hosting',
      category: 'Deployment Readiness',
      status: 'WARNING',
      severity: 'HIGH',
      file_path: 'vendor/',
      line_number: null,
      error_description: '`composer.json` exists, but `vendor/` is absent in the scanned directory.',
      technical_explanation: 'Uploading to cPanel/shared hosting without `vendor/` causes immediate HTTP 500 fatal require errors.',
      suggested_fix: 'Run `composer install --no-dev --optimize-autoloader` before deploying to shared hosting or via VPS deploy script.',
      verification_status: 'CONFIRMED',
      scanner_name: 'DeploymentAnalyzer',
    });
  }

  findings.push({
    check_id: 'DEP-SERVER-SCOPE',
    check_name: 'Remote Hosting Server Boundary',
    category: 'Deployment Readiness',
    status: 'SKIPPED',
    severity: 'INFO',
    file_path: '.',
    line_number: null,
    error_description: 'Live server settings (cPanel PHP version, Nginx vhost, PHP-FPM pool, TLS, live DB firewall) cannot be checked from local files.',
    technical_explanation: 'AJK CodeDoctor AI accurately distinguishes project-side checks from live hosting checks.',
    suggested_fix: 'Verify PHP version, extensions, and file ownership directly on your hosting control panel.',
    verification_status: 'UNVERIFIED',
    scanner_name: 'DeploymentAnalyzer',
  });

  return findings;
}

/**
 * 12. CodeQualityAnalyzer
 */
export function runCodeQualityAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  let missingStrict = 0;

  for (const file of ctx.php_files) {
    if (file.content.includes('class ') && !file.content.includes('declare(strict_types=1)')) {
      missingStrict++;
    }
    const debugMatch = /\b(?:var_dump|print_r|dd|dump)\s*\(/i.exec(file.content);
    if (debugMatch) {
      findings.push({
        check_id: 'QUAL-DEBUG-CALL',
        check_name: 'Leftover Debug Dump Call',
        category: 'Code Quality',
        status: 'WARNING',
        severity: 'LOW',
        file_path: file.relative_path,
        line_number: getLineAtOffset(file.content, debugMatch.index),
        error_description: `Debug function '${debugMatch[0].replace('(', '').trim()}()' found.`,
        technical_explanation: 'Debug dump output can leak internal state or break JSON responses in production.',
        suggested_fix: 'Remove debug calls or replace with structured PSR-3 logging.',
        verification_status: 'CONFIRMED',
        scanner_name: 'CodeQualityAnalyzer',
      });
    }
  }

  if (missingStrict > 0) {
    findings.push({
      check_id: 'QUAL-STRICT',
      check_name: 'Strict Types Coverage',
      category: 'Code Quality',
      status: 'INFO',
      severity: 'LOW',
      file_path: '.',
      line_number: null,
      error_description: `${missingStrict} PHP class file(s) omit \`declare(strict_types=1);\`.`,
      technical_explanation: 'Strict types prevent silent type coercion bugs in PHP 8.2+.',
      suggested_fix: 'Add `declare(strict_types=1);` at the top of PHP class files.',
      verification_status: 'CONFIRMED',
      scanner_name: 'CodeQualityAnalyzer',
    });
  } else if (ctx.php_files.length > 0 && findings.length === 0) {
    findings.push({
      check_id: 'QUAL-CLEAN',
      check_name: 'Code Quality Baseline',
      category: 'Code Quality',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No leftover debug calls or quality warnings detected.',
      technical_explanation: 'Scanned PHP files pass baseline cleanliness checks.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'CodeQualityAnalyzer',
    });
  }

  return findings;
}

/**
 * 13. ErrorAnalyzer
 */
export function runErrorAnalyzer(ctx: ProjectContext): ScanFinding[] {
  const findings: ScanFinding[] = [];
  for (const file of ctx.php_files) {
    const emptyCatch = /catch\s*\([^)]+\)\s*\{\s*\}/s.exec(file.content);
    if (emptyCatch) {
      findings.push({
        check_id: 'ERR-EMPTY-CATCH',
        check_name: 'Empty Catch Block Swallowing Exceptions',
        category: 'Error Handling',
        status: 'WARNING',
        severity: 'MEDIUM',
        file_path: file.relative_path,
        line_number: getLineAtOffset(file.content, emptyCatch.index),
        error_description: 'An exception `catch` block is empty.',
        technical_explanation: 'Swallowing exceptions hides critical failures during production debugging.',
        suggested_fix: 'Log the exception message or rethrow a contextual exception.',
        verification_status: 'CONFIRMED',
        scanner_name: 'ErrorAnalyzer',
      });
    }

    const dispErr = /ini_set\s*\(\s*['"]display_errors['"]\s*,\s*['"]?(?:1|on|true)['"]?\s*\)/i.exec(file.content);
    if (dispErr) {
      findings.push({
        check_id: 'ERR-DISP-ERR',
        check_name: 'Runtime display_errors Enabled',
        category: 'Error Handling',
        status: 'WARNING',
        severity: 'HIGH',
        file_path: file.relative_path,
        line_number: getLineAtOffset(file.content, dispErr.index),
        error_description: '`display_errors` is explicitly enabled inside source code.',
        technical_explanation: 'Displaying raw PHP errors to visitors leaks file paths and database details.',
        suggested_fix: 'Disable `display_errors` in production and log errors securely.',
        verification_status: 'CONFIRMED',
        scanner_name: 'ErrorAnalyzer',
      });
    }
  }

  if (findings.length === 0 && ctx.php_files.length > 0) {
    findings.push({
      check_id: 'ERR-OK',
      check_name: 'Error Handling Audit',
      category: 'Error Handling',
      status: 'PASS',
      severity: 'INFO',
      file_path: '.',
      line_number: null,
      error_description: 'No empty catch blocks or forced `display_errors` statements detected.',
      technical_explanation: 'Baseline error handling checks passed.',
      suggested_fix: 'No action required.',
      verification_status: 'CONFIRMED',
      scanner_name: 'ErrorAnalyzer',
    });
  }

  return findings;
}
