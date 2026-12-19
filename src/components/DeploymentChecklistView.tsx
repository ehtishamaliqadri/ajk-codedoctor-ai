import { useState } from 'react';
import type { ScanReport } from '../types';
import { FindingsExplorer } from './FindingsExplorer';

interface DeploymentChecklistViewProps {
  scan: ScanReport | null;
  onStartNewScan: () => void;
}

const HOST_CHECKLIST = [
  { id: 'php-ver', env: 'All Hosts', item: 'Verify PHP 8.2+ is selected in cPanel MultiPHP Manager or Nginx PHP-FPM pool.' },
  { id: 'doc-root', env: 'Laravel', item: 'Point domain Document Root strictly to `/public` so `.env` is outside web access.' },
  { id: 'perms', env: 'cPanel / VPS', item: 'Set directories to `0755` (`0775` for Laravel `storage/` and `bootstrap/cache/`) and files to `0644`.' },
  { id: 'vendor', env: 'Shared Hosting', item: 'Run `composer install --no-dev --optimize-autoloader` before uploading if SSH is unavailable.' },
  { id: 'env-prod', env: 'Production', item: 'Ensure `APP_ENV=production`, `APP_DEBUG=false`, and `display_errors=Off` in `php.ini`.' },
];

const HTTP_500_GUIDE = [
  { cause: 'Missing vendor/autoload.php', fix: 'Install Composer dependencies (`composer install --no-dev`) or upload the `vendor/` directory.' },
  { cause: 'Empty or missing APP_KEY in Laravel', fix: 'Generate a 32-byte key (`php artisan key:generate`) and verify `.env` is readable.' },
  { cause: 'Unwritable storage/logs or bootstrap/cache', fix: 'Grant write permission to the web server user on `storage/` and `bootstrap/cache/`.' },
  { cause: 'PHP version mismatch or missing extension', fix: 'Check `error_log` / `storage/logs/laravel.log` and enable `pdo_mysql`, `mbstring`, `openssl`, `tokenizer`.' },
  { cause: 'Syntax error in .htaccess', fix: 'Confirm `mod_rewrite` is enabled on Apache or remove unsupported `php_value` directives under PHP-FPM.' },
];

export function DeploymentChecklistView({ scan, onStartNewScan }: DeploymentChecklistViewProps) {
  const [checkedIds, setCheckedIds] = useState<string[]>([]);

  const toggle = (id: string) => {
    setCheckedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  return (
    <div className="space-y-8">
      <FindingsExplorer
        title="Deployment Readiness Check"
        subtitle="cPanel, Shared PHP Hosting, VPS, Apache, Nginx & PHP-FPM"
        scan={scan}
        categoryFilter={['Deployment Readiness', 'Permissions & Hardening', 'Environment Configuration', 'Database Configuration']}
        onStartNewScan={onStartNewScan}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Server-Side Verification Checklist</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              These items require direct access to your cPanel or VPS server and cannot be inferred solely from local files.
            </p>
          </div>
          <div className="space-y-2.5">
            {HOST_CHECKLIST.map((item) => (
              <label
                key={item.id}
                className="flex items-start gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
              >
                <input
                  type="checkbox"
                  checked={checkedIds.includes(item.id)}
                  onChange={() => toggle(item.id)}
                  className="mt-0.5 rounded border-slate-300 dark:border-slate-700"
                />
                <div className="text-xs">
                  <span className="font-semibold text-slate-900 dark:text-white">{item.env} · </span>
                  <span className="text-slate-600 dark:text-slate-300">{item.item}</span>
                </div>
              </label>
            ))}
          </div>
        </section>

        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-6 space-y-4">
          <div>
            <h2 className="font-display text-lg font-bold text-slate-900 dark:text-white">Common HTTP 500 Troubleshooting Guide</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-1">
              Fast reference for diagnosing blank 500 errors after deploying PHP or Laravel applications.
            </p>
          </div>
          <div className="divide-y divide-slate-200 dark:divide-slate-800">
            {HTTP_500_GUIDE.map((row) => (
              <div key={row.cause} className="py-3 first:pt-0 last:pb-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-white">{row.cause}</div>
                <div className="text-xs text-slate-600 dark:text-slate-300 mt-0.5">{row.fix}</div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
}
