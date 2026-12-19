/**
 * AJK CodeDoctor AI — Subscription Quota & Upload Enforcement Engine
 * Enforces plan limits (unlimited vs zero vs numeric ceilings) consistently on the server.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { resolveServerMaxUploadBytes, type ZipExtractionLimits } from '../engine/securityUtils.ts';
import type { EffectiveEntitlements } from './platformStore.ts';

export interface QuotaCheckResult {
  allowed: boolean;
  code?: 'ACCOUNT_SUSPENDED' | 'QUOTA_EXCEEDED' | 'INFRA_LIMIT_EXCEEDED';
  error?: string;
  limit_name?: string;
  current_value?: number;
  max_value?: number;
  effective_zip_limit_bytes?: number;
  package_zip_limit_bytes?: number;
  server_ceiling_bytes?: number;
  zip_limits: ZipExtractionLimits;
}

export function buildZipLimitsForEntitlements(ent: EffectiveEntitlements): ZipExtractionLimits {
  const serverCeiling = resolveServerMaxUploadBytes();
  const effectiveArchiveBytes =
    ent.max_zip_bytes === -1
      ? serverCeiling
      : Math.min(Math.max(1024, ent.max_zip_bytes), serverCeiling);

  const effectiveFileBytes =
    ent.max_file_bytes === -1
      ? Math.min(serverCeiling, 100 * 1024 * 1024)
      : Math.max(1024, ent.max_file_bytes);

  const remainingStorage =
    ent.max_storage_bytes === -1
      ? Math.max(effectiveArchiveBytes * 2, 512 * 1024 * 1024)
      : Math.max(0, ent.max_storage_bytes - ent.usage.storage_bytes_used);

  const packageExtractedBytes =
    ent.max_extracted_zip_bytes === -1
      ? Math.max(effectiveArchiveBytes * 4, 512 * 1024 * 1024)
      : Math.max(1024, ent.max_extracted_zip_bytes);

  return {
    maxArchiveBytes: effectiveArchiveBytes,
    maxProjectBytes:
      ent.max_storage_bytes === -1
        ? packageExtractedBytes
        : Math.max(1024, Math.min(packageExtractedBytes, remainingStorage)),
    maxFileBytes: effectiveFileBytes,
    maxFileCount: ent.max_files_per_project === -1 ? 25000 : Math.max(1, ent.max_files_per_project),
    maxDepth: ent.max_directory_depth === -1 ? 64 : Math.max(1, ent.max_directory_depth),
    maxArchiveNestingDepth: ent.max_archive_nesting_depth === -1 ? 5 : Math.max(0, ent.max_archive_nesting_depth),
    maxCompressionRatio: ent.max_compression_ratio === -1 ? 200 : Math.max(5, ent.max_compression_ratio),
    allowedExtensions: ent.allowed_extensions,
    blockedExtensions: ent.blocked_extensions,
  };
}

export function checkUploadAndScanQuota(
  ent: EffectiveEntitlements,
  opts: {
    incomingFileCount?: number;
    incomingTotalBytes?: number;
    incomingZipBytes?: number;
    isUploadAction?: boolean;
    sourceType?: 'zip' | 'git' | 'files' | 'folder' | 'fixture';
    projectKind?: 'php' | 'source';
    activeCodeScans?: number;
  }
): QuotaCheckResult {
  const zip_limits = buildZipLimitsForEntitlements(ent);

  if (!ent.account_active) {
    return {
      allowed: false,
      code: 'ACCOUNT_SUSPENDED',
      error: 'Your account is suspended. Contact the administrator.',
      zip_limits,
    };
  }

  if (!ent.code_analysis_enabled) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'code_analysis_enabled',
      error: `Source code analysis is not enabled on your ${ent.plan.name} plan.`,
      zip_limits,
    };
  }

  if (opts.sourceType === 'zip' && !ent.zip_scanning_enabled) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'zip_scanning_enabled',
      error: `ZIP archive scanning is not enabled on your ${ent.plan.name} plan.`,
      zip_limits,
    };
  }

  if (opts.sourceType === 'git' && !ent.git_scanning_enabled) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'git_scanning_enabled',
      error: `Git repository scanning is not enabled on your ${ent.plan.name} plan.`,
      zip_limits,
    };
  }

  if (
    typeof opts.activeCodeScans === 'number' &&
    ent.max_concurrent_code_scans !== -1 &&
    opts.activeCodeScans >= ent.max_concurrent_code_scans
  ) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_concurrent_code_scans',
      current_value: opts.activeCodeScans,
      max_value: ent.max_concurrent_code_scans,
      error: `Concurrent code scan limit reached (${opts.activeCodeScans}/${ent.max_concurrent_code_scans}) on your ${ent.plan.name} plan.`,
      zip_limits,
    };
  }

  if (ent.daily_scans_limit !== -1 && ent.usage.scans_today >= ent.daily_scans_limit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'daily_scans_limit',
      current_value: ent.usage.scans_today,
      max_value: ent.daily_scans_limit,
      error: `Daily scan limit reached (${ent.usage.scans_today}/${ent.daily_scans_limit}) on your ${ent.plan.name} plan. Upgrade to increase daily scans.`,
      zip_limits,
    };
  }

  if (ent.monthly_scans_limit !== -1 && ent.usage.scans_month >= ent.monthly_scans_limit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'monthly_scans_limit',
      current_value: ent.usage.scans_month,
      max_value: ent.monthly_scans_limit,
      error: `Monthly code scan limit reached (${ent.usage.scans_month}/${ent.monthly_scans_limit}) on your ${ent.plan.name} plan.`,
      zip_limits,
    };
  }

  if (opts.isUploadAction) {
    if (ent.daily_uploads_limit !== -1 && ent.usage.uploads_today >= ent.daily_uploads_limit) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'daily_uploads_limit',
        current_value: ent.usage.uploads_today,
        max_value: ent.daily_uploads_limit,
        error: `Daily upload limit reached (${ent.usage.uploads_today}/${ent.daily_uploads_limit}) on your ${ent.plan.name} plan.`,
        zip_limits,
      };
    }

    if (ent.max_projects !== -1 && ent.usage.projects_count >= ent.max_projects) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_projects',
        current_value: ent.usage.projects_count,
        max_value: ent.max_projects,
        error: `Project slot limit reached (${ent.usage.projects_count}/${ent.max_projects}) on your ${ent.plan.name} plan. Delete an old project or upgrade.`,
        zip_limits,
      };
    }

    if (
      ent.max_projects_created_monthly !== -1 &&
      ent.usage.projects_created_month >= ent.max_projects_created_monthly
    ) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_projects_created_monthly',
        current_value: ent.usage.projects_created_month,
        max_value: ent.max_projects_created_monthly,
        error: `Monthly project creation limit reached (${ent.usage.projects_created_month}/${ent.max_projects_created_monthly}) on your ${ent.plan.name} plan.`,
        zip_limits,
      };
    }

    if (opts.projectKind === 'php' && ent.max_php_projects !== -1 && ent.usage.php_projects_count >= ent.max_php_projects) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_php_projects',
        current_value: ent.usage.php_projects_count,
        max_value: ent.max_php_projects,
        error: `PHP project limit reached (${ent.usage.php_projects_count}/${ent.max_php_projects}) on your ${ent.plan.name} plan.`,
        zip_limits,
      };
    }

    if (
      opts.projectKind === 'source' &&
      ent.max_source_code_projects !== -1 &&
      ent.usage.source_code_projects_count >= ent.max_source_code_projects
    ) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_source_code_projects',
        current_value: ent.usage.source_code_projects_count,
        max_value: ent.max_source_code_projects,
        error: `Source code project limit reached (${ent.usage.source_code_projects_count}/${ent.max_source_code_projects}) on your ${ent.plan.name} plan.`,
        zip_limits,
      };
    }
  }

  const serverCeiling = resolveServerMaxUploadBytes();
  const packageZipLimit = ent.max_zip_bytes;
  const effectiveZipLimit = packageZipLimit === -1 ? serverCeiling : Math.min(packageZipLimit, serverCeiling);

  if (typeof opts.incomingZipBytes === 'number') {
    if (packageZipLimit !== -1 && opts.incomingZipBytes > packageZipLimit) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_zip_size_mb',
        current_value: opts.incomingZipBytes,
        max_value: packageZipLimit,
        effective_zip_limit_bytes: effectiveZipLimit,
        package_zip_limit_bytes: packageZipLimit,
        server_ceiling_bytes: serverCeiling,
        error: `ZIP file size (${(opts.incomingZipBytes / (1024 * 1024)).toFixed(1)} MB) exceeds your ${ent.plan.name} plan limit of ${Math.round(packageZipLimit / (1024 * 1024))} MB.`,
        zip_limits,
      };
    }
    if (opts.incomingZipBytes > serverCeiling) {
      return {
        allowed: false,
        code: 'INFRA_LIMIT_EXCEEDED',
        limit_name: 'server_max_upload_mb',
        current_value: opts.incomingZipBytes,
        max_value: serverCeiling,
        effective_zip_limit_bytes: effectiveZipLimit,
        package_zip_limit_bytes: packageZipLimit,
        server_ceiling_bytes: serverCeiling,
        error: `Hosting server upload ceiling reached: this server accepts up to ${Math.round(serverCeiling / (1024 * 1024))} MB per upload (your ${ent.plan.name} package allows ${packageZipLimit === -1 ? 'unlimited' : `${Math.round(packageZipLimit / (1024 * 1024))} MB`}). Contact the administrator to raise AJK_SERVER_MAX_UPLOAD_MB or proxy client_max_body_size.`,
        zip_limits,
      };
    }
  }

  if (typeof opts.incomingFileCount === 'number') {
    if (ent.max_files_per_scan !== -1 && opts.incomingFileCount > ent.max_files_per_scan) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_files_per_scan',
        current_value: opts.incomingFileCount,
        max_value: ent.max_files_per_scan,
        error: `File count (${opts.incomingFileCount}) exceeds your ${ent.plan.name} plan cap of ${ent.max_files_per_scan} files per scan.`,
        zip_limits,
      };
    }
    if (ent.max_files_per_project !== -1 && opts.incomingFileCount > ent.max_files_per_project) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_files_per_project',
        current_value: opts.incomingFileCount,
        max_value: ent.max_files_per_project,
        error: `File count (${opts.incomingFileCount}) exceeds your ${ent.plan.name} plan cap of ${ent.max_files_per_project} files per project.`,
        zip_limits,
      };
    }
  }

  if (typeof opts.incomingTotalBytes === 'number') {
    if (ent.max_total_source_bytes !== -1 && opts.incomingTotalBytes > ent.max_total_source_bytes) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_total_source_mb',
        current_value: opts.incomingTotalBytes,
        max_value: ent.max_total_source_bytes,
        error: `Total source code payload (${(opts.incomingTotalBytes / (1024 * 1024)).toFixed(1)} MB) exceeds your ${ent.plan.name} plan limit of ${Math.round(ent.max_total_source_bytes / (1024 * 1024))} MB per scan.`,
        zip_limits,
      };
    }
    if (ent.max_storage_bytes !== -1 && ent.usage.storage_bytes_used + opts.incomingTotalBytes > ent.max_storage_bytes) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_storage_mb',
        current_value: ent.usage.storage_bytes_used + opts.incomingTotalBytes,
        max_value: ent.max_storage_bytes,
        error: `Storage quota exceeded on your ${ent.plan.name} plan. Remove older projects or upgrade your storage tier.`,
        zip_limits,
      };
    }
  }

  return {
    allowed: true,
    effective_zip_limit_bytes: effectiveZipLimit,
    package_zip_limit_bytes: packageZipLimit,
    server_ceiling_bytes: serverCeiling,
    zip_limits,
  };
}

export interface WebsiteQuotaCheckResult {
  allowed: boolean;
  code?: 'ACCOUNT_SUSPENDED' | 'QUOTA_EXCEEDED' | 'PLAN_UPGRADE_REQUIRED' | 'INFRA_LIMIT_EXCEEDED';
  error?: string;
  limit_name?: string;
  current_value?: number;
  max_value?: number;
}

export function checkWebsiteScanQuota(
  ent: EffectiveEntitlements,
  opts: { isVerifiedDeep?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return {
      allowed: false,
      code: 'ACCOUNT_SUSPENDED',
      error: 'Your account is suspended or inactive. Contact the administrator.',
    };
  }

  const dailyLimit = ent.website_scans_daily_limit ?? ent.daily_scans_limit;
  const usedToday = ent.usage.website_scans_today ?? 0;
  if (dailyLimit !== -1 && usedToday >= dailyLimit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'website_scans_daily',
      current_value: usedToday,
      max_value: dailyLimit,
      error: `Daily website security scan limit reached (${usedToday}/${dailyLimit}) on your ${ent.plan.name} plan.`,
    };
  }

  if (ent.max_security_scans_monthly !== -1 && ent.usage.security_scans_month >= ent.max_security_scans_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_security_scans_monthly',
      current_value: ent.usage.security_scans_month,
      max_value: ent.max_security_scans_monthly,
      error: `Monthly website security scan limit reached (${ent.usage.security_scans_month}/${ent.max_security_scans_monthly}) on your ${ent.plan.name} plan.`,
    };
  }

  if (opts.isVerifiedDeep && (!ent.website_deep_scan_allowed || !ent.deep_scans_enabled)) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      limit_name: 'website_deep_scan',
      error: `Deep verified website security scanning requires an eligible plan beyond ${ent.plan.name}.`,
    };
  }

  return { allowed: true };
}

export function checkWebsiteRegistrationQuota(
  ent: EffectiveEntitlements,
  opts: { domainAlreadyRegistered?: boolean; isSeoProject?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  const used = ent.usage.registered_websites_count ?? 0;
  if (ent.max_registered_websites === 0) {
    return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'max_registered_websites', current_value: used, max_value: 0, error: `Website management is disabled on your ${ent.plan.name} plan.` };
  }
  if (ent.max_registered_websites !== -1 && used >= ent.max_registered_websites) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_registered_websites',
      current_value: used,
      max_value: ent.max_registered_websites,
      error: `Registered website domain limit reached (${used}/${ent.max_registered_websites}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_active_website_projects !== -1 && used >= ent.max_active_website_projects) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_active_website_projects',
      current_value: used,
      max_value: ent.max_active_website_projects,
      error: `Active website project limit reached (${used}/${ent.max_active_website_projects}) on your ${ent.plan.name} plan.`,
    };
  }
  if (opts.isSeoProject !== false) {
    if (ent.max_seo_projects !== -1 && used >= ent.max_seo_projects) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_seo_projects',
        current_value: used,
        max_value: ent.max_seo_projects,
        error: `SEO project limit reached (${used}/${ent.max_seo_projects}) on your ${ent.plan.name} plan.`,
      };
    }
    if (ent.max_active_seo_websites !== -1 && used >= ent.max_active_seo_websites) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_active_seo_websites',
        current_value: used,
        max_value: ent.max_active_seo_websites,
        error: `Active SEO website limit reached (${used}/${ent.max_active_seo_websites}) on your ${ent.plan.name} plan.`,
      };
    }
    if (!opts.domainAlreadyRegistered && ent.max_seo_domains !== -1 && ent.usage.distinct_seo_domains_count >= ent.max_seo_domains) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_seo_domains',
        current_value: ent.usage.distinct_seo_domains_count,
        max_value: ent.max_seo_domains,
        error: `Registered SEO domain limit reached (${ent.usage.distinct_seo_domains_count}/${ent.max_seo_domains}) on your ${ent.plan.name} plan.`,
      };
    }
  }
  return { allowed: true };
}

export function checkUrlAnalysisQuota(
  ent: EffectiveEntitlements,
  opts: { isNewUniqueUrl?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (ent.max_url_analyses_daily !== -1 && ent.usage.url_analyses_today >= ent.max_url_analyses_daily) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_url_analyses_daily',
      current_value: ent.usage.url_analyses_today,
      max_value: ent.max_url_analyses_daily,
      error: `Daily URL analysis limit reached (${ent.usage.url_analyses_today}/${ent.max_url_analyses_daily}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_url_analyses_monthly !== -1 && ent.usage.url_analyses_month >= ent.max_url_analyses_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_url_analyses_monthly',
      current_value: ent.usage.url_analyses_month,
      max_value: ent.max_url_analyses_monthly,
      error: `Monthly URL analysis limit reached (${ent.usage.url_analyses_month}/${ent.max_url_analyses_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  if (opts.isNewUniqueUrl && ent.max_unique_urls !== -1 && ent.usage.unique_urls_submitted >= ent.max_unique_urls) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_unique_urls',
      current_value: ent.usage.unique_urls_submitted,
      max_value: ent.max_unique_urls,
      error: `Unique URL submission limit reached (${ent.usage.unique_urls_submitted}/${ent.max_unique_urls}) on your ${ent.plan.name} plan.`,
    };
  }
  return { allowed: true };
}

export function checkSeoAuditQuota(
  ent: EffectiveEntitlements,
  opts: {
    requestedPages: number;
    isDeep?: boolean;
    includeSecurity?: boolean;
    activeCrawlJobs?: number;
    websiteAlreadyAuditedThisMonth?: boolean;
    existingWebsitePagesAnalyzed?: number;
    isNewUniqueUrl?: boolean;
  }
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (!ent.seo_enabled) {
    return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'seo_enabled', error: `SEO auditing is not enabled on your ${ent.plan.name} plan.` };
  }
  const urlCheck = checkUrlAnalysisQuota(ent, { isNewUniqueUrl: opts.isNewUniqueUrl });
  if (!urlCheck.allowed) return urlCheck;

  if (ent.max_concurrent_crawl_jobs !== -1 && (opts.activeCrawlJobs ?? 0) >= ent.max_concurrent_crawl_jobs) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_concurrent_crawl_jobs',
      current_value: opts.activeCrawlJobs ?? 0,
      max_value: ent.max_concurrent_crawl_jobs,
      error: `Concurrent crawl job limit reached (${ent.max_concurrent_crawl_jobs}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_seo_audits_daily !== -1 && ent.usage.seo_audits_today >= ent.max_seo_audits_daily) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_seo_audits_daily',
      current_value: ent.usage.seo_audits_today,
      max_value: ent.max_seo_audits_daily,
      error: `Daily SEO audit limit reached (${ent.usage.seo_audits_today}/${ent.max_seo_audits_daily}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_seo_audits_monthly !== -1 && ent.usage.seo_audits_month >= ent.max_seo_audits_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_seo_audits_monthly',
      current_value: ent.usage.seo_audits_month,
      max_value: ent.max_seo_audits_monthly,
      error: `Monthly SEO audit limit reached (${ent.usage.seo_audits_month}/${ent.max_seo_audits_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  if (
    opts.websiteAlreadyAuditedThisMonth === false &&
    ent.max_seo_domains_analyzed_monthly !== -1 &&
    ent.usage.websites_scanned_month >= ent.max_seo_domains_analyzed_monthly
  ) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_seo_domains_analyzed_monthly',
      current_value: ent.usage.websites_scanned_month,
      max_value: ent.max_seo_domains_analyzed_monthly,
      error: `Monthly distinct SEO domains analyzed limit reached (${ent.usage.websites_scanned_month}/${ent.max_seo_domains_analyzed_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_pages_per_audit !== -1 && opts.requestedPages > ent.max_pages_per_audit) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_pages_per_audit',
      current_value: opts.requestedPages,
      max_value: ent.max_pages_per_audit,
      error: `Requested pages (${opts.requestedPages}) exceeds your ${ent.plan.name} plan limit of ${ent.max_pages_per_audit} pages per audit.`,
    };
  }
  if (
    typeof opts.existingWebsitePagesAnalyzed === 'number' &&
    ent.max_pages_per_website !== -1 &&
    (opts.existingWebsitePagesAnalyzed >= ent.max_pages_per_website ||
      opts.existingWebsitePagesAnalyzed + opts.requestedPages > ent.max_pages_per_website)
  ) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_pages_per_website',
      current_value: opts.existingWebsitePagesAnalyzed + opts.requestedPages,
      max_value: ent.max_pages_per_website,
      error: `Per-website URL limit would be exceeded (${opts.existingWebsitePagesAnalyzed} already analyzed + ${opts.requestedPages} requested > ${ent.max_pages_per_website}) on your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_pages_per_month !== -1 && ent.usage.pages_crawled_month + opts.requestedPages > ent.max_pages_per_month) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_pages_per_month',
      current_value: ent.usage.pages_crawled_month,
      max_value: ent.max_pages_per_month,
      error: `Monthly crawled pages quota would be exceeded (${ent.usage.pages_crawled_month}/${ent.max_pages_per_month} used) on your ${ent.plan.name} plan.`,
    };
  }
  if (opts.isDeep && (!ent.deep_scans_enabled || ent.max_deep_audits_monthly === 0 || (ent.max_deep_audits_monthly !== -1 && ent.usage.deep_audits_month >= ent.max_deep_audits_monthly))) {
    return {
      allowed: false,
      code: !ent.deep_scans_enabled || ent.max_deep_audits_monthly === 0 ? 'PLAN_UPGRADE_REQUIRED' : 'QUOTA_EXCEEDED',
      limit_name: 'max_deep_audits_monthly',
      current_value: ent.usage.deep_audits_month,
      max_value: ent.max_deep_audits_monthly,
      error: `Monthly deep audit limit reached (${ent.usage.deep_audits_month}/${ent.max_deep_audits_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  if (opts.includeSecurity && ent.max_security_scans_monthly !== -1 && ent.usage.security_scans_month >= ent.max_security_scans_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_security_scans_monthly',
      current_value: ent.usage.security_scans_month,
      max_value: ent.max_security_scans_monthly,
      error: `Monthly website security scan limit reached (${ent.usage.security_scans_month}/${ent.max_security_scans_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  return { allowed: true };
}

export function checkAiVisibilityQuota(ent: EffectiveEntitlements, queryCount: number): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (!ent.ai_visibility_enabled) {
    return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'ai_visibility_enabled', error: `AI visibility testing requires an upgrade beyond your ${ent.plan.name} plan.` };
  }
  if (ent.max_ai_visibility_tests_monthly !== -1 && ent.usage.ai_visibility_tests_month >= ent.max_ai_visibility_tests_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_ai_visibility_tests_monthly',
      current_value: ent.usage.ai_visibility_tests_month,
      max_value: ent.max_ai_visibility_tests_monthly,
      error: `Monthly AI visibility test limit reached (${ent.usage.ai_visibility_tests_month}/${ent.max_ai_visibility_tests_monthly}).`,
    };
  }
  if (ent.max_ai_visibility_queries_monthly !== -1 && ent.usage.ai_visibility_queries_month + queryCount > ent.max_ai_visibility_queries_monthly) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_ai_visibility_queries_monthly',
      current_value: ent.usage.ai_visibility_queries_month,
      max_value: ent.max_ai_visibility_queries_monthly,
      error: `Monthly AI visibility query limit would be exceeded (${ent.usage.ai_visibility_queries_month}/${ent.max_ai_visibility_queries_monthly} used).`,
    };
  }
  return { allowed: true };
}

export function checkAiActionQuota(
  ent: EffectiveEntitlements,
  opts: {
    action: string;
    actionUsedMonth: number;
    providerKey?: string;
    modelName?: string;
  }
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (!ent.ai_allowed) {
    return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'ai_enabled', error: `AI assistance is disabled on your ${ent.plan.name} plan.` };
  }
  if (ent.ai_daily_requests !== -1 && ent.usage.ai_requests_today >= ent.ai_daily_requests) {
    return { allowed: false, code: 'QUOTA_EXCEEDED', limit_name: 'ai_daily_requests', current_value: ent.usage.ai_requests_today, max_value: ent.ai_daily_requests, error: `Daily AI request limit reached (${ent.usage.ai_requests_today}/${ent.ai_daily_requests}).` };
  }
  if (ent.ai_monthly_limit !== -1 && ent.usage.ai_requests_month >= ent.ai_monthly_limit) {
    return { allowed: false, code: 'QUOTA_EXCEEDED', limit_name: 'ai_monthly_requests', current_value: ent.usage.ai_requests_month, max_value: ent.ai_monthly_limit, error: `Monthly AI request limit reached (${ent.usage.ai_requests_month}/${ent.ai_monthly_limit}).` };
  }
  if (ent.ai_monthly_tokens !== -1 && ent.usage.ai_tokens_month >= ent.ai_monthly_tokens) {
    return { allowed: false, code: 'QUOTA_EXCEEDED', limit_name: 'ai_monthly_tokens', current_value: ent.usage.ai_tokens_month, max_value: ent.ai_monthly_tokens, error: `Monthly AI token budget exhausted (${ent.usage.ai_tokens_month}/${ent.ai_monthly_tokens}).` };
  }

  const perActionMap: Record<string, { key: string; max: number }> = {
    code_analysis: { key: 'ai_code_analysis_requests', max: ent.ai_code_analysis_requests },
    explain_issue: { key: 'ai_code_explanation_requests', max: ent.ai_code_explanation_requests },
    suggest_fix: { key: 'ai_debugging_requests', max: ent.ai_debugging_requests },
    refactoring_guidance: { key: 'ai_optimization_requests', max: ent.ai_optimization_requests },
    security_analysis: { key: 'ai_security_analysis_requests', max: ent.ai_security_analysis_requests },
    seo_analysis: { key: 'ai_seo_analysis_requests', max: ent.ai_seo_analysis_requests },
  };
  const rule = perActionMap[opts.action];
  if (rule && rule.max !== -1 && opts.actionUsedMonth >= rule.max) {
    return {
      allowed: false,
      code: rule.max === 0 ? 'PLAN_UPGRADE_REQUIRED' : 'QUOTA_EXCEEDED',
      limit_name: rule.key,
      current_value: opts.actionUsedMonth,
      max_value: rule.max,
      error: `Monthly ${opts.action.replace(/_/g, ' ')} AI allowance reached (${opts.actionUsedMonth}/${rule.max}) on your ${ent.plan.name} plan.`,
    };
  }

  if (opts.providerKey && ent.ai_allowed_providers.length > 0 && !ent.ai_allowed_providers.includes('*')) {
    if (!ent.ai_allowed_providers.includes(opts.providerKey)) {
      return {
        allowed: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        limit_name: 'ai_allowed_providers',
        error: `AI provider "${opts.providerKey}" is not included in your ${ent.plan.name} plan.`,
      };
    }
  }
  if (opts.modelName && ent.ai_allowed_models.length > 0 && !ent.ai_allowed_models.includes('*')) {
    if (!ent.ai_allowed_models.includes(opts.modelName)) {
      return {
        allowed: false,
        code: 'PLAN_UPGRADE_REQUIRED',
        limit_name: 'ai_allowed_models',
        error: `AI model "${opts.modelName}" is not included in your ${ent.plan.name} plan.`,
      };
    }
  }
  return { allowed: true };
}

export function checkCompetitorRegistrationQuota(ent: EffectiveEntitlements, currentProjectCompetitors: number): WebsiteQuotaCheckResult {
  if (!ent.account_active) return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  if (!ent.competitor_analysis_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'competitor_analysis_enabled', error: `Competitor analysis is disabled on your ${ent.plan.name} plan.` };
  if (ent.max_competitor_websites !== -1 && currentProjectCompetitors >= ent.max_competitor_websites) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_competitor_websites',
      current_value: currentProjectCompetitors,
      max_value: ent.max_competitor_websites,
      error: `Competitor website limit reached (${currentProjectCompetitors}/${ent.max_competitor_websites} per project) on your ${ent.plan.name} plan.`,
    };
  }
  return { allowed: true };
}

export function checkCompetitorQuota(ent: EffectiveEntitlements): WebsiteQuotaCheckResult {
  if (!ent.account_active) return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  if (!ent.competitor_analysis_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'competitor_analysis_enabled', error: `Competitor analysis is disabled on your ${ent.plan.name} plan.` };
  if (ent.max_competitor_analyses_monthly !== -1 && ent.usage.competitor_analyses_month >= ent.max_competitor_analyses_monthly) {
    return { allowed: false, code: 'QUOTA_EXCEEDED', limit_name: 'max_competitor_analyses_monthly', current_value: ent.usage.competitor_analyses_month, max_value: ent.max_competitor_analyses_monthly, error: `Monthly competitor analysis limit reached (${ent.usage.competitor_analyses_month}/${ent.max_competitor_analyses_monthly}).` };
  }
  return { allowed: true };
}

export function checkBacklinkCheckQuota(ent: EffectiveEntitlements): WebsiteQuotaCheckResult {
  if (!ent.account_active) return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  if (!ent.backlink_analysis_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'backlink_analysis_enabled', error: `Backlink verification is disabled on your ${ent.plan.name} plan.` };
  if (ent.max_backlink_checks_monthly !== -1 && ent.usage.backlink_checks_month >= ent.max_backlink_checks_monthly) {
    return { allowed: false, code: 'QUOTA_EXCEEDED', limit_name: 'max_backlink_checks_monthly', current_value: ent.usage.backlink_checks_month, max_value: ent.max_backlink_checks_monthly, error: `Monthly backlink verification limit reached (${ent.usage.backlink_checks_month}/${ent.max_backlink_checks_monthly}).` };
  }
  return { allowed: true };
}

export function checkReportExportEntitlement(
  ent: EffectiveEntitlements,
  format: string,
  opts: { incomingBytes?: number; checkStorageAndHistory?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  if (!ent.exports_allowed) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'exports_enabled', error: `Report exports are disabled on your ${ent.plan.name} plan.` };
  if (format === 'pdf_html' && !ent.pdf_reports_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'pdf_reports_enabled', error: `Printable PDF reports require an upgrade beyond your ${ent.plan.name} plan.` };
  if (format === 'html' && !ent.html_reports_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'html_reports_enabled', error: `HTML reports are disabled on your ${ent.plan.name} plan.` };
  if (format === 'json' && !ent.json_exports_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'json_exports_enabled', error: `JSON exports are disabled on your ${ent.plan.name} plan.` };
  if (format === 'csv' && !ent.csv_exports_enabled) return { allowed: false, code: 'PLAN_UPGRADE_REQUIRED', limit_name: 'csv_exports_enabled', error: `CSV exports are disabled on your ${ent.plan.name} plan.` };

  if (opts.checkStorageAndHistory) {
    if (ent.max_report_history !== -1 && ent.usage.stored_reports_count >= ent.max_report_history) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_report_history',
        current_value: ent.usage.stored_reports_count,
        max_value: ent.max_report_history,
        error: `Historical report storage limit reached (${ent.usage.stored_reports_count}/${ent.max_report_history}) on your ${ent.plan.name} plan.`,
      };
    }
    if (
      ent.max_report_generation_requests_monthly !== -1 &&
      ent.usage.report_generations_month >= ent.max_report_generation_requests_monthly
    ) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_report_generation_requests_monthly',
        current_value: ent.usage.report_generations_month,
        max_value: ent.max_report_generation_requests_monthly,
        error: `Monthly report generation limit reached (${ent.usage.report_generations_month}/${ent.max_report_generation_requests_monthly}).`,
      };
    }
    if (
      typeof opts.incomingBytes === 'number' &&
      ent.max_report_storage_bytes !== -1 &&
      ent.usage.stored_reports_bytes + opts.incomingBytes > ent.max_report_storage_bytes
    ) {
      return {
        allowed: false,
        code: 'QUOTA_EXCEEDED',
        limit_name: 'max_report_storage_mb',
        current_value: ent.usage.stored_reports_bytes + opts.incomingBytes,
        max_value: ent.max_report_storage_bytes,
        error: `Stored report data quota exceeded on your ${ent.plan.name} plan.`,
      };
    }
  }
  return { allowed: true };
}

export function checkMonitorScheduleQuota(
  ent: EffectiveEntitlements,
  currentActiveCount: number,
  opts: { intervalMinutes?: number; websiteAlreadyMonitored?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (!ent.scheduled_monitoring_enabled || ent.max_monitor_schedules === 0) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      limit_name: 'scheduled_monitoring_enabled',
      current_value: currentActiveCount,
      max_value: 0,
      error: `Scheduled website monitoring requires an upgrade beyond your ${ent.plan.name} plan.`,
    };
  }
  if (ent.max_monitor_schedules !== -1 && currentActiveCount >= ent.max_monitor_schedules) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_monitor_schedules',
      current_value: currentActiveCount,
      max_value: ent.max_monitor_schedules,
      error: `Active monitoring schedule limit reached (${currentActiveCount}/${ent.max_monitor_schedules}) on your ${ent.plan.name} plan.`,
    };
  }
  if (
    opts.websiteAlreadyMonitored === false &&
    ent.max_website_monitoring_projects !== -1 &&
    ent.usage.monitored_websites_count >= ent.max_website_monitoring_projects
  ) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_website_monitoring_projects',
      current_value: ent.usage.monitored_websites_count,
      max_value: ent.max_website_monitoring_projects,
      error: `Monitored website project limit reached (${ent.usage.monitored_websites_count}/${ent.max_website_monitoring_projects}) on your ${ent.plan.name} plan.`,
    };
  }
  if (
    typeof opts.intervalMinutes === 'number' &&
    ent.max_monitor_frequency_min_minutes > 0 &&
    opts.intervalMinutes < ent.max_monitor_frequency_min_minutes
  ) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      limit_name: 'max_monitor_frequency_min_minutes',
      current_value: opts.intervalMinutes,
      max_value: ent.max_monitor_frequency_min_minutes,
      error: `Minimum monitoring interval on your ${ent.plan.name} plan is ${ent.max_monitor_frequency_min_minutes} minutes.`,
    };
  }
  return { allowed: true };
}

export function checkKeywordResearchEntitlement(
  ent: EffectiveEntitlements,
  opts: { isTrackingNewKeyword?: boolean; isResearchRequest?: boolean } = {}
): WebsiteQuotaCheckResult {
  if (!ent.account_active) {
    return { allowed: false, code: 'ACCOUNT_SUSPENDED', error: 'Your account is suspended or inactive.' };
  }
  if (!ent.keyword_research_enabled) {
    return {
      allowed: false,
      code: 'PLAN_UPGRADE_REQUIRED',
      limit_name: 'keyword_research_enabled',
      error: `Keyword management is disabled on your ${ent.plan.name} plan.`,
    };
  }
  if (opts.isTrackingNewKeyword && ent.max_tracked_keywords !== -1 && ent.usage.tracked_keywords_count >= ent.max_tracked_keywords) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_tracked_keywords',
      current_value: ent.usage.tracked_keywords_count,
      max_value: ent.max_tracked_keywords,
      error: `Tracked keyword limit reached (${ent.usage.tracked_keywords_count}/${ent.max_tracked_keywords}) on your ${ent.plan.name} plan.`,
    };
  }
  if (
    opts.isResearchRequest &&
    ent.max_keyword_research_requests_monthly !== -1 &&
    ent.usage.keyword_research_requests_month >= ent.max_keyword_research_requests_monthly
  ) {
    return {
      allowed: false,
      code: 'QUOTA_EXCEEDED',
      limit_name: 'max_keyword_research_requests_monthly',
      current_value: ent.usage.keyword_research_requests_month,
      max_value: ent.max_keyword_research_requests_monthly,
      error: `Monthly keyword research request limit reached (${ent.usage.keyword_research_requests_month}/${ent.max_keyword_research_requests_monthly}) on your ${ent.plan.name} plan.`,
    };
  }
  return { allowed: true };
}

