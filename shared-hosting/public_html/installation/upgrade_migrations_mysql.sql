-- ============================================================================
-- AJK CodeDoctor AI — Safe Additive Upgrade Migrations (MySQL 8.0+ / MariaDB 10.6+)
-- Never executes DROP or TRUNCATE. Uses standard information_schema + PREPARE/EXECUTE
-- (no MariaDB-only ADD COLUMN IF NOT EXISTS syntax and no DELIMITER blocks).
-- Safe to re-run repeatedly via installer, mysql CLI, or phpMyAdmin.
-- Developer By: Ehtisham Ali Qadri
-- Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- 1. Ensure affiliate_settings columns exist (max_payout_cents, withdrawal_fee_cents)
SET @tbl_exists := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_settings'
);
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_settings' AND COLUMN_NAME = 'max_payout_cents'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `affiliate_settings` ADD COLUMN `max_payout_cents` BIGINT NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_settings' AND COLUMN_NAME = 'withdrawal_fee_cents'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `affiliate_settings` ADD COLUMN `withdrawal_fee_cents` BIGINT NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 2. Ensure affiliate_payouts columns exist (fee_cents, net_amount_cents, idempotency_key)
SET @tbl_exists := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_payouts'
);
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_payouts' AND COLUMN_NAME = 'fee_cents'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `affiliate_payouts` ADD COLUMN `fee_cents` BIGINT NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_payouts' AND COLUMN_NAME = 'net_amount_cents'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `affiliate_payouts` ADD COLUMN `net_amount_cents` BIGINT NOT NULL DEFAULT 0',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'affiliate_payouts' AND COLUMN_NAME = 'idempotency_key'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `affiliate_payouts` ADD COLUMN `idempotency_key` VARCHAR(191) NOT NULL DEFAULT ''''',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

-- 3. Ensure SEO automation persistence & sitemap history tables exist
--    (Identical definitions to install_schema_mysql.sql for full schema equivalence)
CREATE TABLE IF NOT EXISTS `seo_automation_config` (
  `id` BIGINT NOT NULL,
  `auto_refresh_enabled` BIGINT NOT NULL DEFAULT 1,
  `llm_xml_enabled` BIGINT NOT NULL DEFAULT 1,
  `llms_txt_enabled` BIGINT NOT NULL DEFAULT 1,
  `llm_xml_note` TEXT NOT NULL,
  `last_checked_at` TEXT NULL,
  `last_generated_at` TEXT NULL,
  `last_trigger` TEXT NOT NULL,
  `url_count` BIGINT NOT NULL DEFAULT 0,
  `content_hash` LONGTEXT NOT NULL,
  `refresh_count` BIGINT NOT NULL DEFAULT 0,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_sitemap_history` (
  `id` VARCHAR(191) NOT NULL,
  `trigger` TEXT NOT NULL,
  `url_count` BIGINT NOT NULL,
  `content_hash` LONGTEXT NOT NULL,
  `generated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. Ensure SEO authority providers, domain intel cache, and infra snapshots tables exist
--    (Identical definitions to install_schema_mysql.sql for full schema equivalence)
CREATE TABLE IF NOT EXISTS `seo_authority_providers` (
  `provider_key` VARCHAR(64) NOT NULL,
  `enabled` TINYINT(1) NOT NULL DEFAULT 0,
  `api_key_enc` LONGTEXT NOT NULL,
  `base_url` VARCHAR(512) NOT NULL,
  `use_free_endpoint` TINYINT(1) NOT NULL DEFAULT 0,
  `cache_ttl_hours` INT NOT NULL DEFAULT 72,
  `daily_limit` INT NOT NULL DEFAULT 50,
  `last_tested_at` VARCHAR(64) NULL,
  `last_status` VARCHAR(64) NOT NULL DEFAULT 'not_configured',
  `last_error` VARCHAR(512) NOT NULL DEFAULT '',
  `updated_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`provider_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `domain_intel_cache` (
  `cache_key` VARCHAR(255) NOT NULL,
  `domain` VARCHAR(191) NOT NULL,
  `provider` VARCHAR(64) NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
  `retrieved_at` VARCHAR(64) NOT NULL,
  `expires_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`cache_key`),
  UNIQUE KEY `uq_domain_intel_cache_dp` (`domain`, `provider`),
  KEY `idx_domain_intel_cache_exp` (`expires_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `domain_infra_snapshots` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `domain` VARCHAR(191) NOT NULL,
  `snapshot_json` LONGTEXT NOT NULL,
  `observed_at` VARCHAR(64) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_domain_infra_site` (`website_id`, `observed_at`),
  KEY `idx_domain_infra_user` (`user_id`, `domain`),
  CONSTRAINT `fk_domain_infra_website` FOREIGN KEY (`website_id`) REFERENCES `managed_websites` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. Ensure default authority provider rows exist without overwriting existing credentials/settings
INSERT IGNORE INTO `seo_authority_providers`
  (`provider_key`, `enabled`, `api_key_enc`, `base_url`, `use_free_endpoint`, `cache_ttl_hours`, `daily_limit`, `last_tested_at`, `last_status`, `last_error`, `updated_at`)
VALUES
  ('moz', 0, '', 'https://lsapi.seomoz.com/v2/url_metrics', 0, 72, 50, NULL, 'not_configured', '', UTC_TIMESTAMP()),
  ('ahrefs', 0, '', 'https://api.ahrefs.com/v3/public/domain-rating-free', 1, 72, 100, NULL, 'not_configured', '', UTC_TIMESTAMP()),
  ('majestic', 0, '', 'https://api.majestic.com/api/json', 0, 72, 50, NULL, 'not_configured', '', UTC_TIMESTAMP());

-- 6. Ensure plans columns exist (purchase_kind, allowed_platforms_json, download_access_enabled, max_release_version)
SET @tbl_exists := (
  SELECT COUNT(*) FROM information_schema.TABLES
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans'
);
SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans' AND COLUMN_NAME = 'purchase_kind'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `plans` ADD COLUMN `purchase_kind` VARCHAR(32) NOT NULL DEFAULT ''subscription''',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans' AND COLUMN_NAME = 'allowed_platforms_json'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `plans` ADD COLUMN `allowed_platforms_json` VARCHAR(255) NOT NULL DEFAULT ''["*"]''',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans' AND COLUMN_NAME = 'download_access_enabled'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `plans` ADD COLUMN `download_access_enabled` TINYINT(1) NOT NULL DEFAULT 1',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET @col_exists := (
  SELECT COUNT(*) FROM information_schema.COLUMNS
  WHERE TABLE_SCHEMA = DATABASE() AND TABLE_NAME = 'plans' AND COLUMN_NAME = 'max_release_version'
);
SET @sql := IF(@tbl_exists > 0 AND @col_exists = 0,
  'ALTER TABLE `plans` ADD COLUMN `max_release_version` VARCHAR(40) NOT NULL DEFAULT ''''',
  'SELECT 1');
PREPARE stmt FROM @sql;
EXECUTE stmt;
DEALLOCATE PREPARE stmt;

SET FOREIGN_KEY_CHECKS = 1;
