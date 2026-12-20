import type { ScanMode } from '../types';

interface SettingsViewProps {
  theme: 'light' | 'dark';
  onToggleTheme: () => void;
  defaultMode: ScanMode;
  onChangeDefaultMode: (mode: ScanMode) => void;
  githubRepo: string;
  onChangeGithubRepo: (repo: string) => void;
  phpCliAvailable: boolean;
}

export function SettingsView({
  theme,
  onToggleTheme,
  defaultMode,
  onChangeDefaultMode,
  githubRepo,
  onChangeGithubRepo,
  phpCliAvailable,
}: SettingsViewProps) {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Settings</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Configure appearance, default scan mode, and open-source GitHub repository target.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6">
        <div className="flex items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Interface Theme</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Switch between high-legibility light and dark modes.</div>
          </div>
          <button
            type="button"
            onClick={onToggleTheme}
            className="px-4 py-2 text-xs font-medium border border-slate-300 dark:border-slate-700 rounded-lg hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
          >
            Current: {theme === 'dark' ? 'Dark Mode' : 'Light Mode'}
          </button>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
          <div>
            <div className="text-sm font-semibold text-slate-900 dark:text-white">Default Scan Mode</div>
            <div className="text-xs text-slate-500 dark:text-slate-400">Preselected mode when starting a new scan.</div>
          </div>
          <select
            aria-label="Default Scan Mode"
            value={defaultMode}
            onChange={(e) => onChangeDefaultMode(e.target.value as ScanMode)}
            className="px-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          >
            <option value="full">Full Scan</option>
            <option value="quick">Quick Scan</option>
            <option value="php">PHP Scan</option>
            <option value="laravel">Laravel Scan</option>
            <option value="security">Security Scan</option>
            <option value="deployment">Deployment Scan</option>
          </select>
        </div>

        <div className="space-y-2 pb-5 border-b border-slate-200 dark:border-slate-800">
          <label className="block text-sm font-semibold text-slate-900 dark:text-white">
            Configurable GitHub Repository (`owner/repo`)
          </label>
          <input
            type="text"
            value={githubRepo}
            onChange={(e) => onChangeGithubRepo(e.target.value)}
            placeholder="owner/ajk-codedoctor-ai"
            className="w-full max-w-md px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950"
          />
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Used for generated Git clone and release documentation commands on the Official Website.
          </p>
        </div>

        <div className="space-y-2 text-xs text-slate-600 dark:text-slate-300">
          <div className="font-semibold text-slate-900 dark:text-white text-sm">Enforced Runtime &amp; Security Limits</div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <div>Max Archive Size: Plan-Configured (Server Ceiling Protected, ZIP Slip Safe)</div>
            <div>Max Per-File Size: Plan-Configured</div>
            <div>PHP CLI (`php -l`) in Current Runtime: {phpCliAvailable ? 'Available' : 'Not Installed (Marked SKIPPED)'}</div>
            <div>External AI API Required: Disabled (Zero Paid APIs)</div>
            <div>Desktop History Location: %APPDATA%\AJK CodeDoctor AI\history\codedoctor.sqlite</div>
            <div>Outbound Network Calls: Blocked in Windows Desktop Edition</div>
          </div>
        </div>
      </div>
    </div>
  );
}

export function DocumentationView() {
  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">Documentation</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Local PHP 8.2+ installation, CLI commands, offline setup, and security limitations.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-6 text-sm text-slate-700 dark:text-slate-300">
        <section className="space-y-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">1. Local PHP 8.2+ Quick Start</h2>
          <pre className="bg-slate-950 text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto">
{`# Download AJK-CodeDoctor-AI-PHP-CLI-Source-0.1.0.zip from the Official Website view, extract, and run:
cd AJK-CodeDoctor-AI
composer install   # Optional; built-in PSR-4 fallback works offline
php -S 127.0.0.1:8080 router.php`}
          </pre>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">2. CLI Usage</h2>
          <pre className="bg-slate-950 text-slate-100 p-4 rounded-lg text-xs font-mono overflow-x-auto">
{`php cli.php scan /path/to/php-project --mode=full --format=json --out=report.json
php cli.php scan /path/to/laravel-app --mode=laravel --format=html --out=report.html
php cli.php history`}
          </pre>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-base font-bold text-slate-900 dark:text-white">3. Security Boundaries &amp; Limitations</h2>
          <ul className="list-disc pl-5 space-y-1 text-xs leading-relaxed">
            <li>Scanned PHP files and `composer.json` scripts are never executed.</li>
            <li>Static security rules (`HEURISTIC`) indicate potential weaknesses and do not prove exploitability.</li>
            <li>Local file inspection cannot verify live hosting server state (Nginx/Apache vhost, TLS, or firewall rules).</li>
            <li>Secret values inside `.env` and code literals are automatically redacted before persistence or export.</li>
          </ul>
        </section>
      </div>
    </div>
  );
}

export function AboutView() {
  return (
    <div className="space-y-6 max-w-3xl">
      <div>
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">About AJK CodeDoctor AI</h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
          Intelligent Code Analysis, Bug Detection &amp; Deployment Readiness.
        </p>
      </div>

      <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4 text-sm text-slate-700 dark:text-slate-300 leading-relaxed">
        <div>
          <div className="text-xs text-slate-500 dark:text-slate-400">Developer Attribution</div>
          <div className="font-display text-lg font-bold text-slate-900 dark:text-white">Developer By: Ehtisham Ali Qadri</div>
        </div>
        <p>
          AJK CodeDoctor AI (v0.1.0) is an open-source, privacy-first diagnostic tool developed for Core PHP, Laravel, and mixed web projects.
        </p>
        <p>
          It delivers modular static bug detection, security pattern auditing, `.env` safety validation, Composer inspection, and hosting readiness checks without requiring paid AI API keys or uploading private source code to third-party clouds.
        </p>
        <div className="pt-4 border-t border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
          &copy; {new Date().getFullYear()} AJK CodeDoctor AI. All Rights Reserved. &middot; Developer By: Ehtisham Ali Qadri &middot; MIT License.
        </div>
      </div>
    </div>
  );
}
