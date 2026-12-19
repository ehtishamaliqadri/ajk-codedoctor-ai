/**
 * AJK CodeDoctor AI — Unified New Scan Hub
 * Makes every implemented scanning workflow unmistakably clear:
 * 1. File & Code Checking  2. Website Link Checking  3. SEO Checking
 * 4. AI Analysis           5. Advanced Analysis
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { ArrowRight, Code2, Globe, Layers, SearchCode, Sparkles } from 'lucide-react';
import type { EffectiveEntitlements, FixtureItem, PublicAiCapabilities, ScanMode, ScanReport, WorkbenchSection } from '../../types';
import { NewScanPanel } from '../NewScanPanel';

export type NewScanCategory = 'launcher' | 'code';

interface NewScanHubProps {
  mode: NewScanCategory;
  onChangeMode: (mode: NewScanCategory) => void;
  fixtures: FixtureItem[];
  defaultMode: ScanMode;
  entitlements: EffectiveEntitlements | null;
  aiCapabilities?: PublicAiCapabilities | null;
  onScanComplete: (report: ScanReport) => void;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
}

function fmtMb(bytes: number | undefined): string {
  if (bytes === undefined) return '—';
  if (bytes === -1) return 'Unlimited';
  return `${Math.round(bytes / (1024 * 1024))} MB`;
}

export function NewScanHub({
  mode,
  onChangeMode,
  fixtures,
  defaultMode,
  entitlements,
  aiCapabilities,
  onScanComplete,
  onNavigate,
}: NewScanHubProps) {
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            New Scan
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">
            Choose what you want to check: source files &amp; ZIP projects, website URLs &amp; security, SEO audits, or AI visibility analysis.
          </p>
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          <button
            type="button"
            onClick={() => onChangeMode('launcher')}
            className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap ${
              mode === 'launcher'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            All Scan Types
          </button>
          <button
            type="button"
            onClick={() => onChangeMode('code')}
            className={`px-3 py-1.5 font-medium rounded-md cursor-pointer whitespace-nowrap ${
              mode === 'code'
                ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            File &amp; Code Scanner
          </button>
        </div>
      </div>

      {/* Live Package Limits Strip */}
      {entitlements && (
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Plan ZIP Limit</div>
            <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {fmtMb(entitlements.max_zip_bytes)}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Daily Website Scans</div>
            <div className="font-mono font-bold tabular-nums text-slate-900 dark:text-white mt-0.5">
              {entitlements.usage.website_scans_today} / {entitlements.website_scans_daily_limit === -1 ? 'Unlimited' : entitlements.website_scans_daily_limit}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="text-slate-500 dark:text-slate-400">Deep Authorized Scan</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {entitlements.website_deep_scan_allowed ? 'Enabled on Plan' : 'Upgrade Required'}
            </div>
          </div>
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-3.5">
            <div className="text-slate-500 dark:text-slate-400">AI Providers</div>
            <div className="font-semibold text-slate-900 dark:text-white mt-0.5">
              {aiCapabilities?.any_ai_enabled ? `${aiCapabilities.ai_providers.length} Enabled` : 'Not Configured'}
            </div>
          </div>
        </div>
      )}

      {mode === 'code' ? (
        <NewScanPanel
          fixtures={fixtures}
          defaultMode={defaultMode}
          entitlements={entitlements}
          onScanComplete={onScanComplete}
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* 1. File & Code Checking */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Code2 className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                File &amp; Code Checking
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Deterministic static analysis with zero code execution. Supports PHP, Laravel, JavaScript/TypeScript, React, Node.js, Python, HTML, CSS, `.env`, and Composer files.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              {[
                'Single / Multiple Files',
                'ZIP Project Scan',
                'Source Code Snippet',
                'PHP & Laravel Scan',
                'JS / TS / React / Node',
                'Git Repository Archive',
              ].map((label) => (
                <button
                  key={label}
                  type="button"
                  onClick={() => onChangeMode('code')}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* 2. Website Link Checking */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Globe className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Website Link Checking
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Enter any public website URL to run SSRF-protected security headers, TLS certificate, cookie flags, technology detection, and multi-page link crawling.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              {[
                { label: 'Quick Website & Security Scan', action: () => onNavigate('website-scanner') },
                { label: 'Domain Ownership Verification', action: () => onNavigate('website-scanner') },
                { label: 'Website Crawl & Health', action: () => onNavigate('websites', 'crawls') },
                { label: 'Link & Status Inspection', action: () => onNavigate('websites', 'findings') },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* 3. SEO Checking */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <SearchCode className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                SEO Checking
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Run evidence-based Technical, On-Page, Content, Schema, Performance (lab vs field clearly labeled), Local, and International SEO audits.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              {[
                { label: 'Technical & On-Page Audit', tab: 'crawls' },
                { label: 'SEO Findings & Fixes', tab: 'findings' },
                { label: 'Keyword Tracking', tab: 'keywords' },
                { label: 'Local & Business Setup', tab: 'setup' },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate('seo-intel', item.tab)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* 4. AI Analysis */}
          <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                AI Analysis (AEO, GEO &amp; Visibility)
              </h2>
            </div>
            <p className="text-xs text-slate-600 dark:text-slate-400">
              Inspect answer readiness (AEO), generative-engine fundamentals (GEO), entity clarity, and observed vs. simulated AI search visibility.
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs pt-1">
              {[
                { label: 'AI Visibility Testing', tab: 'ai_visibility' },
                { label: 'AEO & GEO Findings', tab: 'findings' },
                { label: 'Entity & Author Profile', tab: 'setup' },
                { label: '30/60/90-Day AI & SEO Plan', tab: 'recommendations' },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={() => onNavigate('ai-intel', item.tab)}
                  className="text-left px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>

          {/* 5. Advanced Analysis */}
          <section className="lg:col-span-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-3">
            <div className="flex items-center gap-2">
              <Layers className="w-5 h-5 text-blue-700 dark:text-blue-400" />
              <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
                Advanced Analysis
              </h2>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2 text-xs pt-1">
              {[
                { label: 'Deep Verified Scan', action: () => onNavigate('website-scanner') },
                { label: 'Competitor Snapshots', action: () => onNavigate('seo-intel', 'competitors') },
                { label: 'Backlinks & Reputation', action: () => onNavigate('seo-intel', 'backlinks') },
                { label: 'Combined SEO + Security', action: () => onNavigate('seo-intel', 'crawls') },
              ].map((item) => (
                <button
                  key={item.label}
                  type="button"
                  onClick={item.action}
                  className="text-left px-3 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/60 flex items-center justify-between gap-2 cursor-pointer"
                >
                  <span>{item.label}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
