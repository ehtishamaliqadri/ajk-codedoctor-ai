-- ============================================================================
-- AJK CodeDoctor AI — Shared Hosting MySQL 8.0+ / MariaDB 10.6+ Schema
-- Generated safely from codedoctor.sqlite, seo.sqlite, and platform.sqlite
-- Developer By: Ehtisham Ali Qadri
-- Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
--
-- NON-DESTRUCTIVE: Uses CREATE TABLE IF NOT EXISTS only.
-- Contains ZERO DROP or TRUNCATE statements.
-- ============================================================================

SET NAMES utf8mb4;
SET FOREIGN_KEY_CHECKS = 0;

-- ----------------------------------------------------------------------------
-- Source database: codedoctor.sqlite (2 tables)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `scan_findings` (
  `id` BIGINT NOT NULL AUTO_INCREMENT,
  `scan_id` VARCHAR(191) NOT NULL,
  `check_id` TEXT NOT NULL,
  `check_name` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `severity` TEXT NOT NULL,
  `file_path` TEXT NOT NULL,
  `line_number` BIGINT NULL,
  `error_description` LONGTEXT NOT NULL,
  `technical_explanation` TEXT NOT NULL,
  `suggested_fix` TEXT NOT NULL,
  `verification_status` TEXT NOT NULL,
  `scanner_name` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scans` (
  `id` VARCHAR(191) NOT NULL,
  `project_label` TEXT NOT NULL,
  `scan_mode` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `app_version` TEXT NOT NULL,
  `is_laravel` BIGINT NOT NULL DEFAULT 0,
  `files_examined` BIGINT NOT NULL DEFAULT 0,
  `files_skipped` BIGINT NOT NULL DEFAULT 0,
  `total_checks` BIGINT NOT NULL DEFAULT 0,
  `passed_count` BIGINT NOT NULL DEFAULT 0,
  `failed_count` BIGINT NOT NULL DEFAULT 0,
  `warning_count` BIGINT NOT NULL DEFAULT 0,
  `info_count` BIGINT NOT NULL DEFAULT 0,
  `skipped_count` BIGINT NOT NULL DEFAULT 0,
  `error_count` BIGINT NOT NULL DEFAULT 0,
  `critical_count` BIGINT NOT NULL DEFAULT 0,
  `duration_ms` BIGINT NOT NULL DEFAULT 0,
  `limitations_json` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `user_id` TEXT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ----------------------------------------------------------------------------
-- Source database: seo.sqlite (7 tables)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `admin_auth` (
  `id` BIGINT NOT NULL,
  `passcode_hash` TEXT NOT NULL,
  `salt` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_audits` (
  `id` VARCHAR(191) NOT NULL,
  `target_origin` TEXT NOT NULL,
  `pages_crawled` BIGINT NOT NULL,
  `report_json` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

CREATE TABLE IF NOT EXISTS `seo_page_overrides` (
  `path` VARCHAR(191) NOT NULL,
  `custom_title` TEXT NOT NULL,
  `custom_description` LONGTEXT NOT NULL,
  `canonical_override` TEXT NOT NULL,
  `og_title` TEXT NOT NULL,
  `og_description` LONGTEXT NOT NULL,
  `robots_directive` TEXT NOT NULL,
  `published` BIGINT NOT NULL DEFAULT 1,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_redirects` (
  `id` VARCHAR(191) NOT NULL,
  `source_path` VARCHAR(191) NOT NULL,
  `target_path` TEXT NOT NULL,
  `status_code` BIGINT NOT NULL DEFAULT 301,
  `enabled` BIGINT NOT NULL DEFAULT 1,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_seo_redirects_2` (`source_path`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_settings` (
  `id` BIGINT NOT NULL,
  `payload_json` LONGTEXT NOT NULL,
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

-- ----------------------------------------------------------------------------
-- Source database: platform.sqlite (75 tables)
-- ----------------------------------------------------------------------------

CREATE TABLE IF NOT EXISTS `ad_campaigns` (
  `id` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `provider_id` TEXT NOT NULL,
  `placement` VARCHAR(191) NOT NULL,
  `headline` TEXT NOT NULL,
  `body_text` LONGTEXT NOT NULL,
  `cta_label` TEXT NOT NULL,
  `cta_url` TEXT NOT NULL,
  `image_data_url` LONGTEXT NOT NULL,
  `adsense_slot_id` TEXT NOT NULL,
  `eligible_plan_scope` TEXT NOT NULL,
  `device_visibility` TEXT NOT NULL,
  `starts_at` TEXT NULL,
  `ends_at` TEXT NULL,
  `is_enabled` BIGINT NOT NULL DEFAULT 1,
  `display_order` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ad_campaigns_place` (`placement`, `is_enabled`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ad_providers` (
  `id` VARCHAR(191) NOT NULL,
  `provider_key` VARCHAR(191) NOT NULL,
  `display_name` TEXT NOT NULL,
  `provider_type` TEXT NOT NULL,
  `client_id` TEXT NOT NULL,
  `integration_status` TEXT NOT NULL,
  `is_enabled` BIGINT NOT NULL DEFAULT 0,
  `notes` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_ad_providers_2` (`provider_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_audit_logs` (
  `id` VARCHAR(191) NOT NULL,
  `admin_user_id` TEXT NOT NULL,
  `action` TEXT NOT NULL,
  `target_type` TEXT NOT NULL,
  `target_id` TEXT NOT NULL,
  `details_json` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_config` (
  `key` VARCHAR(191) NOT NULL,
  `value_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_notification_prefs` (
  `id` VARCHAR(191) NOT NULL,
  `prefs_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `admin_notifications` (
  `id` VARCHAR(191) NOT NULL,
  `event_key` VARCHAR(191) NULL,
  `category` TEXT NOT NULL,
  `severity` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `message` LONGTEXT NOT NULL,
  `metadata_json` LONGTEXT NOT NULL,
  `is_read` BIGINT NOT NULL DEFAULT 0,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_admin_notifications_2` (`event_key`),
  KEY `idx_admin_notif_read` (`is_read`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliate_clicks` (
  `id` VARCHAR(191) NOT NULL,
  `affiliate_id` VARCHAR(191) NOT NULL,
  `referral_code` TEXT NOT NULL,
  `ip_hash` TEXT NOT NULL,
  `user_agent` TEXT NOT NULL,
  `landing_path` TEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_aff_clicks_aff` (`affiliate_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliate_commissions` (
  `id` VARCHAR(191) NOT NULL,
  `affiliate_id` VARCHAR(191) NOT NULL,
  `referral_id` TEXT NULL,
  `referred_user_id` TEXT NOT NULL,
  `payment_id` VARCHAR(191) NOT NULL,
  `subscription_id` TEXT NULL,
  `commission_kind` TEXT NOT NULL,
  `order_amount_cents` BIGINT NOT NULL,
  `commission_rate` DOUBLE NOT NULL,
  `commission_amount_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
  `payout_id` TEXT NULL,
  `hold_until` TEXT NULL,
  `notes` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_affiliate_commissions_2` (`payment_id`),
  KEY `idx_aff_comm_aff` (`affiliate_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliate_payouts` (
  `id` VARCHAR(191) NOT NULL,
  `affiliate_id` VARCHAR(191) NOT NULL,
  `amount_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `payout_method` TEXT NOT NULL,
  `payout_details_json` LONGTEXT NOT NULL,
  `status` TEXT NOT NULL,
  `transaction_reference` TEXT NOT NULL,
  `admin_notes` LONGTEXT NOT NULL,
  `reviewed_by` TEXT NULL,
  `reviewed_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `fee_cents` BIGINT NOT NULL DEFAULT 0,
  `net_amount_cents` BIGINT NOT NULL DEFAULT 0,
  `idempotency_key` VARCHAR(191) NOT NULL DEFAULT '',
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliate_referrals` (
  `id` VARCHAR(191) NOT NULL,
  `affiliate_id` VARCHAR(191) NOT NULL,
  `referred_user_id` VARCHAR(191) NOT NULL,
  `referral_code` TEXT NOT NULL,
  `fraud_flag` BIGINT NOT NULL DEFAULT 0,
  `fraud_reason` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_affiliate_referrals_2` (`referred_user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliate_settings` (
  `id` VARCHAR(191) NOT NULL,
  `enabled` BIGINT NOT NULL DEFAULT 1,
  `auto_approve_affiliates` BIGINT NOT NULL DEFAULT 0,
  `commission_type` TEXT NOT NULL,
  `default_first_rate` DOUBLE NOT NULL DEFAULT 20,
  `default_renewal_rate` DOUBLE NOT NULL DEFAULT 10,
  `recurring_enabled` BIGINT NOT NULL DEFAULT 1,
  `min_payout_cents` BIGINT NOT NULL DEFAULT 2500,
  `hold_days` BIGINT NOT NULL DEFAULT 14,
  `cookie_days` BIGINT NOT NULL DEFAULT 30,
  `allow_self_referral` BIGINT NOT NULL DEFAULT 0,
  `per_plan_rates_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `max_payout_cents` BIGINT NOT NULL DEFAULT 0,
  `withdrawal_fee_cents` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `affiliates` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `referral_code` VARCHAR(191) NOT NULL,
  `status` TEXT NOT NULL,
  `commission_type` TEXT NOT NULL,
  `first_commission_rate` DOUBLE NOT NULL DEFAULT 20,
  `renewal_commission_rate` DOUBLE NOT NULL DEFAULT 10,
  `payout_method` TEXT NOT NULL,
  `payout_details_json` LONGTEXT NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `approved_by` TEXT NULL,
  `approved_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_affiliates_3` (`referral_code`),
  UNIQUE KEY `sqlite_autoindex_affiliates_2` (`user_id`),
  KEY `idx_affiliates_code` (`referral_code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_models` (
  `id` VARCHAR(191) NOT NULL,
  `provider_id` VARCHAR(191) NOT NULL,
  `model_id` VARCHAR(191) NOT NULL,
  `display_name` TEXT NOT NULL,
  `capabilities_json` LONGTEXT NOT NULL,
  `max_input_tokens` BIGINT NOT NULL DEFAULT 4000,
  `max_output_tokens` BIGINT NOT NULL DEFAULT 1200,
  `priority` BIGINT NOT NULL DEFAULT 10,
  `fallback_order` BIGINT NOT NULL DEFAULT 10,
  `input_price_per_1m` DOUBLE NULL,
  `output_price_per_1m` DOUBLE NULL,
  `is_enabled` BIGINT NOT NULL DEFAULT 1,
  `is_archived` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_ai_models_2` (`provider_id`, `model_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_providers` (
  `id` VARCHAR(191) NOT NULL,
  `provider_key` VARCHAR(191) NOT NULL,
  `display_name` TEXT NOT NULL,
  `api_format` TEXT NOT NULL,
  `base_url` TEXT NOT NULL,
  `encrypted_api_key` TEXT NOT NULL,
  `default_model` TEXT NOT NULL,
  `fallback_model` TEXT NOT NULL,
  `timeout_ms` BIGINT NOT NULL DEFAULT 25000,
  `max_input_tokens` BIGINT NOT NULL DEFAULT 4000,
  `max_output_tokens` BIGINT NOT NULL DEFAULT 1200,
  `daily_budget_requests` BIGINT NOT NULL DEFAULT 500,
  `monthly_budget_requests` BIGINT NOT NULL DEFAULT 10000,
  `allow_local_endpoint` BIGINT NOT NULL DEFAULT 0,
  `is_enabled` BIGINT NOT NULL DEFAULT 0,
  `is_primary` BIGINT NOT NULL DEFAULT 0,
  `updated_at` TEXT NOT NULL,
  `org_id` TEXT NOT NULL,
  `api_version` TEXT NOT NULL,
  `temperature` DOUBLE NOT NULL DEFAULT 0.2,
  `extra_params_json` LONGTEXT NOT NULL,
  `priority` BIGINT NOT NULL DEFAULT 50,
  `is_archived` BIGINT NOT NULL DEFAULT 0,
  `health_status` TEXT NOT NULL,
  `last_test_status` TEXT NOT NULL,
  `last_test_http_status` BIGINT NULL,
  `last_test_latency_ms` BIGINT NULL,
  `last_test_at` TEXT NULL,
  `last_error_message` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_ai_providers_2` (`provider_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `ai_usage_logs` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `provider_id` TEXT NOT NULL,
  `model` TEXT NOT NULL,
  `action_type` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `prompt_tokens` BIGINT NOT NULL DEFAULT 0,
  `completion_tokens` BIGINT NOT NULL DEFAULT 0,
  `latency_ms` BIGINT NOT NULL DEFAULT 0,
  `error_message` LONGTEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_ai_usage_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `api_keys` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `key_prefix` TEXT NOT NULL,
  `key_hash` VARCHAR(191) NOT NULL,
  `scopes_json` LONGTEXT NOT NULL,
  `last_used_at` TEXT NULL,
  `expires_at` TEXT NULL,
  `revoked_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_api_keys_2` (`key_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `billing_durations` (
  `id` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `label` TEXT NOT NULL,
  `months` BIGINT NOT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `is_active` BIGINT NOT NULL DEFAULT 1,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_billing_durations_2` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `branding_meta` (
  `id` VARCHAR(191) NOT NULL,
  `brand_name` TEXT NOT NULL,
  `tagline` TEXT NOT NULL,
  `footer_copyright` TEXT NOT NULL,
  `primary_accent_hex` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `branding_settings` (
  `slot_key` VARCHAR(191) NOT NULL,
  `mime_type` TEXT NOT NULL,
  `data_url` LONGTEXT NOT NULL,
  `updated_by` TEXT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`slot_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cms_page_versions` (
  `id` VARCHAR(191) NOT NULL,
  `page_id` VARCHAR(191) NOT NULL,
  `version_number` BIGINT NOT NULL,
  `title` TEXT NOT NULL,
  `description` LONGTEXT NOT NULL,
  `status` TEXT NOT NULL,
  `sections_json` LONGTEXT NOT NULL,
  `saved_by` TEXT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cms_versions_page` (`page_id`, `version_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `cms_pages` (
  `id` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `route_path` VARCHAR(191) NOT NULL,
  `title` TEXT NOT NULL,
  `description` LONGTEXT NOT NULL,
  `status` TEXT NOT NULL,
  `seo_title` TEXT NOT NULL,
  `seo_description` LONGTEXT NOT NULL,
  `canonical_url` TEXT NOT NULL,
  `og_image` TEXT NOT NULL,
  `banner_image` TEXT NOT NULL,
  `is_system` BIGINT NOT NULL DEFAULT 1,
  `sections_json` LONGTEXT NOT NULL,
  `updated_by` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_cms_pages_3` (`route_path`),
  UNIQUE KEY `sqlite_autoindex_cms_pages_2` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `contact_inquiries` (
  `id` VARCHAR(191) NOT NULL,
  `email` TEXT NOT NULL,
  `subject` TEXT NOT NULL,
  `message` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupon_redemptions` (
  `id` VARCHAR(191) NOT NULL,
  `coupon_id` VARCHAR(191) NOT NULL,
  `coupon_code` TEXT NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `payment_id` TEXT NULL,
  `plan_id` TEXT NULL,
  `duration_id` TEXT NULL,
  `discount_cents` BIGINT NOT NULL DEFAULT 0,
  `order_total_cents` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_cpn_redemptions_user` (`coupon_id`, `user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `coupons` (
  `id` VARCHAR(191) NOT NULL,
  `code` VARCHAR(191) NOT NULL,
  `discount_type` TEXT NOT NULL,
  `discount_value` DOUBLE NOT NULL DEFAULT 0,
  `max_redemptions` BIGINT NULL,
  `redemptions_count` BIGINT NOT NULL DEFAULT 0,
  `min_plan_slug` TEXT NULL,
  `expires_at` TEXT NULL,
  `is_active` BIGINT NOT NULL DEFAULT 1,
  `created_at` TEXT NOT NULL,
  `name` TEXT NOT NULL,
  `description` LONGTEXT NOT NULL,
  `currency` TEXT NOT NULL,
  `starts_at` TEXT NULL,
  `per_user_limit` BIGINT NULL,
  `first_purchase_only` BIGINT NOT NULL DEFAULT 0,
  `applicable_plan_ids_json` LONGTEXT NOT NULL,
  `applicable_duration_ids_json` LONGTEXT NOT NULL,
  `min_purchase_cents` BIGINT NOT NULL DEFAULT 0,
  `max_discount_cents` BIGINT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_coupons_2` (`code`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `developer_profile` (
  `id` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `role_title` TEXT NOT NULL,
  `image_data_url` LONGTEXT NOT NULL,
  `short_bio` TEXT NOT NULL,
  `detailed_bio` TEXT NOT NULL,
  `website_url` TEXT NOT NULL,
  `social_links_json` LONGTEXT NOT NULL,
  `is_visible` BIGINT NOT NULL DEFAULT 1,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_logs` (
  `id` VARCHAR(191) NOT NULL,
  `recipient` TEXT NOT NULL,
  `subject` TEXT NOT NULL,
  `template_key` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `error_message` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `email_settings` (
  `id` VARCHAR(191) NOT NULL,
  `enabled` BIGINT NOT NULL DEFAULT 0,
  `smtp_host` TEXT NOT NULL,
  `smtp_port` BIGINT NOT NULL DEFAULT 587,
  `smtp_secure` BIGINT NOT NULL DEFAULT 0,
  `smtp_user` TEXT NOT NULL,
  `encrypted_smtp_pass` TEXT NOT NULL,
  `from_name` TEXT NOT NULL,
  `from_email` TEXT NOT NULL,
  `reply_to` TEXT NOT NULL,
  `templates_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `expenses` (
  `id` VARCHAR(191) NOT NULL,
  `title` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `amount_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `incurred_at` TEXT NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `created_by` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_gateway_fields` (
  `id` VARCHAR(191) NOT NULL,
  `gateway_id` VARCHAR(191) NOT NULL,
  `field_key` VARCHAR(191) NOT NULL,
  `field_label` TEXT NOT NULL,
  `field_type` TEXT NOT NULL,
  `placeholder` TEXT NOT NULL,
  `help_text` TEXT NOT NULL,
  `default_value` TEXT NOT NULL,
  `options_json` LONGTEXT NOT NULL,
  `is_required` BIGINT NOT NULL DEFAULT 0,
  `min_length` BIGINT NULL,
  `max_length` BIGINT NULL,
  `min_value` DOUBLE NULL,
  `max_value` DOUBLE NULL,
  `accepted_formats` TEXT NOT NULL,
  `max_file_bytes` BIGINT NOT NULL DEFAULT 5242880,
  `display_order` BIGINT NOT NULL DEFAULT 0,
  `is_enabled` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_finance_gateway_fields_2` (`gateway_id`, `field_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_gateways` (
  `id` VARCHAR(191) NOT NULL,
  `kind` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `logo_data_url` LONGTEXT NOT NULL,
  `country` TEXT NOT NULL,
  `currency_name` TEXT NOT NULL,
  `currency_code` TEXT NOT NULL,
  `base_currency` TEXT NOT NULL,
  `exchange_rate` DOUBLE NOT NULL DEFAULT 1,
  `rate_direction` TEXT NOT NULL,
  `decimal_precision` BIGINT NOT NULL DEFAULT 2,
  `rate_source` TEXT NOT NULL,
  `rate_updated_at` TEXT NOT NULL,
  `is_default_currency` BIGINT NOT NULL DEFAULT 0,
  `min_amount` DOUBLE NOT NULL DEFAULT 5,
  `max_amount` DOUBLE NOT NULL DEFAULT 10000,
  `fee_fixed_enabled` BIGINT NOT NULL DEFAULT 0,
  `fee_fixed_amount` DOUBLE NOT NULL DEFAULT 0,
  `fee_percent_enabled` BIGINT NOT NULL DEFAULT 0,
  `fee_percent_rate` DOUBLE NOT NULL DEFAULT 0,
  `fee_direction` TEXT NOT NULL,
  `instructions_html_safe` LONGTEXT NOT NULL,
  `display_order` BIGINT NOT NULL DEFAULT 0,
  `is_enabled` BIGINT NOT NULL DEFAULT 1,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_finance_gateways_2` (`kind`, `slug`),
  KEY `idx_fin_gw_kind` (`kind`, `is_enabled`, `display_order`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `finance_requests` (
  `id` VARCHAR(191) NOT NULL,
  `request_type` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `gateway_id` TEXT NOT NULL,
  `gateway_name` TEXT NOT NULL,
  `currency_code` TEXT NOT NULL,
  `base_currency` TEXT NOT NULL,
  `requested_amount_base` DOUBLE NOT NULL,
  `exchange_rate_snapshot` DOUBLE NOT NULL,
  `rate_direction_snapshot` TEXT NOT NULL,
  `converted_amount_gateway` DOUBLE NOT NULL,
  `fee_fixed_snapshot` DOUBLE NOT NULL,
  `fee_percent_snapshot` DOUBLE NOT NULL,
  `total_fee_amount` DOUBLE NOT NULL,
  `final_amount` DOUBLE NOT NULL,
  `form_data_json` LONGTEXT NOT NULL,
  `attachments_json` LONGTEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'pending',
  `tx_reference` TEXT NOT NULL,
  `admin_notes` LONGTEXT NOT NULL,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `processed_by` TEXT NULL,
  `processed_at` TEXT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_finance_requests_2` (`idempotency_key`),
  KEY `idx_fin_req_status` (`request_type`, `status`, `created_at`),
  KEY `idx_fin_req_user` (`user_id`, `request_type`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `invoices` (
  `id` VARCHAR(191) NOT NULL,
  `invoice_number` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `payment_id` TEXT NOT NULL,
  `subscription_id` TEXT NULL,
  `plan_name` TEXT NOT NULL,
  `duration_label` TEXT NOT NULL,
  `subtotal_cents` BIGINT NOT NULL,
  `discount_cents` BIGINT NOT NULL,
  `total_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `issued_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_invoices_2` (`invoice_number`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `managed_websites` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `domain_id` TEXT NULL,
  `name` TEXT NOT NULL,
  `domain` TEXT NOT NULL,
  `primary_url` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `business_type` TEXT NOT NULL,
  `status` VARCHAR(191) NOT NULL DEFAULT 'active',
  `latest_scores_json` LONGTEXT NOT NULL,
  `last_scanned_at` TEXT NULL,
  `last_audit_run_id` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_managed_websites_user` (`user_id`, `status`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_providers` (
  `id` VARCHAR(191) NOT NULL,
  `provider_key` VARCHAR(191) NOT NULL,
  `display_name` TEXT NOT NULL,
  `provider_type` TEXT NOT NULL,
  `is_enabled` BIGINT NOT NULL DEFAULT 1,
  `instructions_text` TEXT NOT NULL,
  `config_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `countries_json` LONGTEXT NOT NULL,
  `currencies_json` LONGTEXT NOT NULL,
  `min_amount_cents` BIGINT NOT NULL DEFAULT 0,
  `max_amount_cents` BIGINT NOT NULL DEFAULT 0,
  `fee_type` TEXT NOT NULL,
  `fee_value` DOUBLE NOT NULL DEFAULT 0,
  `logo_data_url` LONGTEXT NOT NULL,
  `icon_data_url` LONGTEXT NOT NULL,
  `checkout_description` LONGTEXT NOT NULL,
  `required_fields_json` LONGTEXT NOT NULL,
  `display_order` BIGINT NOT NULL DEFAULT 10,
  `encrypted_secrets_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_payment_providers_2` (`provider_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payment_webhooks` (
  `id` VARCHAR(191) NOT NULL,
  `provider_key` TEXT NOT NULL,
  `event_id` VARCHAR(191) NOT NULL,
  `event_type` TEXT NOT NULL,
  `payment_id` TEXT NULL,
  `merchant_trade_no` TEXT NULL,
  `signature_valid` BIGINT NOT NULL DEFAULT 0,
  `payload_json` LONGTEXT NOT NULL,
  `processed_at` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_payment_webhooks_2` (`event_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `payments` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `subscription_id` TEXT NULL,
  `plan_id` TEXT NOT NULL,
  `duration_id` TEXT NOT NULL,
  `provider_key` TEXT NOT NULL,
  `coupon_code` TEXT NULL,
  `base_amount_cents` BIGINT NOT NULL,
  `discount_amount_cents` BIGINT NOT NULL,
  `final_amount_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `external_ref` TEXT NULL,
  `bank_reference` TEXT NULL,
  `payer_note` TEXT NULL,
  `reviewed_by` TEXT NULL,
  `reviewed_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `fee_cents` BIGINT NOT NULL DEFAULT 0,
  `net_amount_cents` BIGINT NOT NULL DEFAULT 0,
  `custom_fields_json` LONGTEXT NOT NULL,
  `checkout_url` TEXT NOT NULL,
  `qr_content` LONGTEXT NOT NULL,
  `binance_prepay_id` TEXT NOT NULL,
  `merchant_trade_no` TEXT NOT NULL,
  `refunded_cents` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  KEY `idx_payments_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `plan_duration_pricing` (
  `id` VARCHAR(191) NOT NULL,
  `plan_id` VARCHAR(191) NOT NULL,
  `duration_id` VARCHAR(191) NOT NULL,
  `base_price_cents` BIGINT NOT NULL DEFAULT 0,
  `discount_type` TEXT NOT NULL,
  `discount_value` DOUBLE NOT NULL DEFAULT 0,
  `promo_label` TEXT NOT NULL,
  `promo_starts_at` TEXT NULL,
  `promo_ends_at` TEXT NULL,
  `requires_coupon` BIGINT NOT NULL DEFAULT 0,
  `is_available` BIGINT NOT NULL DEFAULT 1,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_plan_duration_pricing_2` (`plan_id`, `duration_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `plan_features` (
  `id` VARCHAR(191) NOT NULL,
  `plan_id` VARCHAR(191) NOT NULL,
  `feature_key` VARCHAR(191) NOT NULL,
  `feature_label` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `value_type` TEXT NOT NULL,
  `value_text` TEXT NOT NULL,
  `unit` TEXT NOT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_plan_features_2` (`plan_id`, `feature_key`),
  KEY `idx_plan_features_plan` (`plan_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `plans` (
  `id` VARCHAR(191) NOT NULL,
  `slug` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `tagline` TEXT NOT NULL,
  `description` LONGTEXT NOT NULL,
  `badge_label` TEXT NOT NULL,
  `is_recommended_default` BIGINT NOT NULL DEFAULT 0,
  `is_free` BIGINT NOT NULL DEFAULT 0,
  `purchase_kind` VARCHAR(32) NOT NULL DEFAULT 'subscription',
  `allowed_platforms_json` VARCHAR(255) NOT NULL DEFAULT '["*"]',
  `download_access_enabled` TINYINT(1) NOT NULL DEFAULT 1,
  `max_release_version` VARCHAR(40) NOT NULL DEFAULT '',
  `sort_order` BIGINT NOT NULL DEFAULT 0,
  `is_active` BIGINT NOT NULL DEFAULT 1,
  `is_archived` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_plans_2` (`slug`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `projects` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `name` TEXT NOT NULL,
  `source_type` TEXT NOT NULL,
  `total_files` BIGINT NOT NULL DEFAULT 0,
  `total_bytes` BIGINT NOT NULL DEFAULT 0,
  `last_scan_id` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `description` LONGTEXT NOT NULL,
  `website_url` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_projects_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `refunds` (
  `id` VARCHAR(191) NOT NULL,
  `payment_id` TEXT NOT NULL,
  `user_id` TEXT NOT NULL,
  `amount_cents` BIGINT NOT NULL,
  `reason` TEXT NOT NULL,
  `processed_by` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `research_providers` (
  `id` VARCHAR(191) NOT NULL,
  `provider_key` VARCHAR(191) NOT NULL,
  `display_name` TEXT NOT NULL,
  `engine_type` TEXT NOT NULL,
  `base_url` TEXT NOT NULL,
  `encrypted_api_key` TEXT NOT NULL,
  `default_model` TEXT NOT NULL,
  `search_depth` TEXT NOT NULL,
  `max_results` BIGINT NOT NULL DEFAULT 5,
  `timeout_ms` BIGINT NOT NULL DEFAULT 12000,
  `language` TEXT NOT NULL,
  `region` TEXT NOT NULL,
  `include_domains_json` LONGTEXT NOT NULL,
  `exclude_domains_json` LONGTEXT NOT NULL,
  `freshness` TEXT NOT NULL,
  `daily_limit` BIGINT NOT NULL DEFAULT 200,
  `monthly_limit` BIGINT NOT NULL DEFAULT 5000,
  `priority` BIGINT NOT NULL DEFAULT 50,
  `is_enabled` BIGINT NOT NULL DEFAULT 0,
  `is_default` BIGINT NOT NULL DEFAULT 0,
  `is_archived` BIGINT NOT NULL DEFAULT 0,
  `health_status` TEXT NOT NULL,
  `last_test_status` TEXT NOT NULL,
  `last_test_http_status` BIGINT NULL,
  `last_test_latency_ms` BIGINT NULL,
  `last_test_at` TEXT NULL,
  `last_error_message` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_research_providers_2` (`provider_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `research_usage_logs` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NULL,
  `provider_id` TEXT NOT NULL,
  `query_text` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `result_count` BIGINT NOT NULL DEFAULT 0,
  `latency_ms` BIGINT NOT NULL DEFAULT 0,
  `error_message` LONGTEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_research_logs_created` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `scanner_settings` (
  `id` VARCHAR(191) NOT NULL,
  `website_scanner_enabled` BIGINT NOT NULL DEFAULT 1,
  `passive_mode_allowed` BIGINT NOT NULL DEFAULT 1,
  `require_verification_for_deep` BIGINT NOT NULL DEFAULT 1,
  `max_crawl_pages` BIGINT NOT NULL DEFAULT 10,
  `request_timeout_ms` BIGINT NOT NULL DEFAULT 8000,
  `max_response_bytes` BIGINT NOT NULL DEFAULT 2097152,
  `user_agent` TEXT NOT NULL,
  `allow_exposed_path_probe` BIGINT NOT NULL DEFAULT 1,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `security_events` (
  `id` VARCHAR(191) NOT NULL,
  `event_type` TEXT NOT NULL,
  `severity` TEXT NOT NULL,
  `user_id` TEXT NULL,
  `ip_address` TEXT NOT NULL,
  `target` TEXT NOT NULL,
  `details_json` LONGTEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_sec_events_date` (`created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `seo_intel_settings` (
  `id` VARCHAR(191) NOT NULL,
  `settings_json` LONGTEXT NOT NULL,
  `pagespeed_api_key_enc` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `software_download_logs` (
  `id` VARCHAR(191) NOT NULL,
  `release_id` TEXT NOT NULL,
  `artifact_type` TEXT NOT NULL,
  `user_id` TEXT NULL,
  `ip_address` TEXT NOT NULL,
  `client_type` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `os_platform` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `error_message` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `software_releases` (
  `id` VARCHAR(191) NOT NULL,
  `version` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `channel` TEXT NOT NULL,
  `architecture` TEXT NOT NULL,
  `min_os` TEXT NOT NULL,
  `setup_file_name` TEXT NOT NULL,
  `setup_storage_name` TEXT NOT NULL,
  `setup_sha256` TEXT NOT NULL,
  `setup_size_bytes` BIGINT NOT NULL DEFAULT 0,
  `portable_file_name` TEXT NOT NULL,
  `portable_storage_name` TEXT NOT NULL,
  `portable_sha256` TEXT NOT NULL,
  `portable_size_bytes` BIGINT NOT NULL DEFAULT 0,
  `access_level` TEXT NOT NULL,
  `min_plan_slug` TEXT NULL,
  `is_latest` BIGINT NOT NULL DEFAULT 0,
  `published` BIGINT NOT NULL DEFAULT 0,
  `archived` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `os_platform` TEXT NOT NULL,
  `artifacts_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscription_history` (
  `id` VARCHAR(191) NOT NULL,
  `subscription_id` TEXT NOT NULL,
  `user_id` TEXT NOT NULL,
  `action` TEXT NOT NULL,
  `previous_status` TEXT NULL,
  `new_status` TEXT NOT NULL,
  `actor_user_id` TEXT NULL,
  `details_json` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `subscriptions` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `plan_id` VARCHAR(191) NOT NULL,
  `duration_id` VARCHAR(191) NOT NULL,
  `status` TEXT NOT NULL,
  `started_at` TEXT NOT NULL,
  `expires_at` TEXT NULL,
  `auto_renew` BIGINT NOT NULL DEFAULT 1,
  `cancel_at_period_end` BIGINT NOT NULL DEFAULT 0,
  `cancelled_at` TEXT NULL,
  `price_paid_cents` BIGINT NOT NULL DEFAULT 0,
  `currency` TEXT NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `entitlements_snapshot_json` LONGTEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_subs_user` (`user_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `system_settings` (
  `key` VARCHAR(191) NOT NULL,
  `value_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `uploaded_files` (
  `id` VARCHAR(191) NOT NULL,
  `project_id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `relative_path` TEXT NOT NULL,
  `size_bytes` BIGINT NOT NULL,
  `sha256` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `usage_events` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `event_type` TEXT NOT NULL,
  `quantity` BIGINT NOT NULL DEFAULT 1,
  `bytes_delta` BIGINT NOT NULL DEFAULT 0,
  `metadata_json` LONGTEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_usage_user_date` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_notifications` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `title` TEXT NOT NULL,
  `message` LONGTEXT NOT NULL,
  `category` TEXT NOT NULL,
  `is_read` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `user_sessions` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `token_hash` VARCHAR(191) NOT NULL,
  `client_type` TEXT NOT NULL,
  `user_agent` TEXT NOT NULL,
  `ip_address` TEXT NOT NULL,
  `expires_at` TEXT NOT NULL,
  `revoked_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `panel_scope` TEXT NOT NULL,
  `last_reauth_at` TEXT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_user_sessions_2` (`token_hash`),
  KEY `idx_sessions_user` (`user_id`),
  KEY `idx_sessions_token` (`token_hash`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `users` (
  `id` VARCHAR(191) NOT NULL,
  `email` VARCHAR(191) NOT NULL,
  `full_name` TEXT NOT NULL,
  `password_hash` TEXT NOT NULL,
  `password_salt` TEXT NOT NULL,
  `role` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `email_verified` BIGINT NOT NULL DEFAULT 1,
  `verification_token_hash` TEXT NOT NULL,
  `reset_token_hash` TEXT NOT NULL,
  `reset_expires_at` TEXT NULL,
  `failed_login_count` BIGINT NOT NULL DEFAULT 0,
  `locked_until` TEXT NULL,
  `quota_overrides_json` LONGTEXT NOT NULL,
  `last_login_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  `deleted_at` TEXT NULL,
  `notification_prefs_json` LONGTEXT NOT NULL,
  `referred_by_affiliate_id` TEXT NULL,
  `referral_code_used` TEXT NULL,
  `phone` TEXT NOT NULL,
  `company` TEXT NOT NULL,
  `admin_mfa_enabled` BIGINT NOT NULL DEFAULT 0,
  `admin_mfa_secret_enc` TEXT NOT NULL,
  `last_login_ip` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_users_2` (`email`),
  KEY `idx_users_email` (`email`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `wallet_ledger` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `entry_type` TEXT NOT NULL,
  `amount_cents` BIGINT NOT NULL,
  `currency` TEXT NOT NULL,
  `ref_id` TEXT NOT NULL,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_wallet_ledger_2` (`idempotency_key`),
  KEY `idx_wallet_ledger_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_ai_visibility_observations` (
  `id` VARCHAR(191) NOT NULL,
  `test_id` VARCHAR(191) NOT NULL,
  `website_id` TEXT NOT NULL,
  `user_id` TEXT NOT NULL,
  `query_text` TEXT NOT NULL,
  `topic` TEXT NOT NULL,
  `intent` TEXT NOT NULL,
  `observation_type` TEXT NOT NULL,
  `platform` TEXT NOT NULL,
  `model` TEXT NOT NULL,
  `brand_mentioned` BIGINT NOT NULL DEFAULT 0,
  `website_cited` BIGINT NOT NULL DEFAULT 0,
  `cited_urls_json` LONGTEXT NOT NULL,
  `competitors_mentioned_json` LONGTEXT NOT NULL,
  `response_excerpt` TEXT NOT NULL,
  `missing_info` TEXT NOT NULL,
  `recommendation` TEXT NOT NULL,
  `error_message` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_ai_visibility_tests` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `metrics_json` LONGTEXT NOT NULL,
  `providers_used_json` LONGTEXT NOT NULL,
  `queries_count` BIGINT NOT NULL DEFAULT 0,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_audit_findings` (
  `id` VARCHAR(191) NOT NULL,
  `run_id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `rule_id` TEXT NOT NULL,
  `discipline` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `severity` VARCHAR(191) NOT NULL,
  `affected_url` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `evidence` TEXT NOT NULL,
  `explanation` TEXT NOT NULL,
  `business_impact` TEXT NOT NULL,
  `recommended_fix` TEXT NOT NULL,
  `verification_method` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `effort` TEXT NOT NULL,
  `priority_score` BIGINT NOT NULL DEFAULT 50,
  `is_ai_generated` BIGINT NOT NULL DEFAULT 0,
  `fingerprint` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_audit_findings_website` (`website_id`, `run_id`, `severity`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_audit_reports` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `run_id` TEXT NOT NULL,
  `user_id` TEXT NOT NULL,
  `format` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `mime_type` TEXT NOT NULL,
  `extension` TEXT NOT NULL,
  `content_text` LONGTEXT NOT NULL,
  `metadata_json` LONGTEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_audit_runs` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `job_id` TEXT NULL,
  `security_job_id` TEXT NULL,
  `scan_mode` TEXT NOT NULL,
  `scores_json` LONGTEXT NOT NULL,
  `score_explanations_json` LONGTEXT NOT NULL,
  `summary_json` LONGTEXT NOT NULL,
  `limitations_json` LONGTEXT NOT NULL,
  `providers_used_json` LONGTEXT NOT NULL,
  `app_version` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_backlink_observations` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `source_url` TEXT NOT NULL,
  `target_url` TEXT NOT NULL,
  `anchor_text` TEXT NOT NULL,
  `rel_attr` TEXT NOT NULL,
  `status_code` BIGINT NULL,
  `link_status` TEXT NOT NULL,
  `source_type` TEXT NOT NULL,
  `independence_score` DOUBLE NOT NULL DEFAULT 0.7,
  `notes` LONGTEXT NOT NULL,
  `evidence` TEXT NOT NULL,
  `verified_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_business_profiles` (
  `website_id` VARCHAR(191) NOT NULL,
  `profile_json` LONGTEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`website_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_competitors` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `name` TEXT NOT NULL,
  `domain` TEXT NOT NULL,
  `url` TEXT NOT NULL,
  `selection_reason` TEXT NOT NULL,
  `notes` LONGTEXT NOT NULL,
  `last_audit_json` LONGTEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_content` (
  `id` VARCHAR(191) NOT NULL,
  `content_type` LONGTEXT NOT NULL,
  `title` TEXT NOT NULL,
  `subtitle` TEXT NOT NULL,
  `cta_label` TEXT NOT NULL,
  `cta_url` TEXT NOT NULL,
  `image_data_url` LONGTEXT NOT NULL,
  `placement` TEXT NOT NULL,
  `sort_order` BIGINT NOT NULL DEFAULT 1,
  `is_active` BIGINT NOT NULL DEFAULT 1,
  `starts_at` TEXT NULL,
  `ends_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_crawl_jobs` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `scan_mode` TEXT NOT NULL,
  `target_url` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `page_limit` BIGINT NOT NULL,
  `max_depth` BIGINT NOT NULL,
  `pages_inspected` BIGINT NOT NULL DEFAULT 0,
  `pages_blocked` BIGINT NOT NULL DEFAULT 0,
  `pages_incomplete` BIGINT NOT NULL DEFAULT 0,
  `pages_discovered` BIGINT NOT NULL DEFAULT 0,
  `state_json` LONGTEXT NOT NULL,
  `cancel_requested` BIGINT NOT NULL DEFAULT 0,
  `error_message` LONGTEXT NOT NULL,
  `warnings_json` LONGTEXT NOT NULL,
  `started_at` TEXT NULL,
  `completed_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_crawl_pages` (
  `id` VARCHAR(191) NOT NULL,
  `job_id` VARCHAR(191) NOT NULL,
  `website_id` TEXT NOT NULL,
  `url` TEXT NOT NULL,
  `canonical_url` TEXT NOT NULL,
  `status_code` BIGINT NOT NULL,
  `page_json` LONGTEXT NOT NULL,
  `crawl_depth` BIGINT NOT NULL DEFAULT 0,
  `fetched_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_crawl_pages_job` (`job_id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_domains` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `domain` VARCHAR(191) NOT NULL,
  `verification_method` TEXT NOT NULL,
  `verification_token` TEXT NOT NULL,
  `status` TEXT NOT NULL,
  `verified_at` TEXT NULL,
  `last_checked_at` TEXT NULL,
  `last_error` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_website_domains_2` (`user_id`, `domain`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_keywords` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `keyword` TEXT NOT NULL,
  `category` TEXT NOT NULL,
  `intent` TEXT NOT NULL,
  `target_url` TEXT NOT NULL,
  `country` TEXT NOT NULL,
  `language` TEXT NOT NULL,
  `search_volume` BIGINT NULL,
  `difficulty` BIGINT NULL,
  `current_position` BIGINT NULL,
  `ranking_url` TEXT NOT NULL,
  `data_source` TEXT NOT NULL,
  `confidence` TEXT NOT NULL,
  `observed_at` TEXT NULL,
  `created_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_monitor_runs` (
  `id` VARCHAR(191) NOT NULL,
  `schedule_id` VARCHAR(191) NOT NULL,
  `website_id` TEXT NOT NULL,
  `user_id` TEXT NOT NULL,
  `audit_run_id` TEXT NULL,
  `status` TEXT NOT NULL,
  `attempt` BIGINT NOT NULL DEFAULT 1,
  `idempotency_key` VARCHAR(191) NOT NULL,
  `error_message` LONGTEXT NOT NULL,
  `started_at` VARCHAR(191) NOT NULL,
  `completed_at` TEXT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `sqlite_autoindex_website_monitor_runs_2` (`idempotency_key`),
  KEY `idx_monitor_runs_schedule` (`schedule_id`, `started_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_monitor_schedules` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `user_id` TEXT NOT NULL,
  `scan_mode` TEXT NOT NULL,
  `interval_minutes` BIGINT NOT NULL DEFAULT 1440,
  `timezone` TEXT NOT NULL,
  `enabled` BIGINT NOT NULL DEFAULT 1,
  `next_run_at` VARCHAR(191) NOT NULL,
  `last_run_at` TEXT NULL,
  `last_status` TEXT NOT NULL,
  `last_error` TEXT NOT NULL,
  `locked_by` TEXT NULL,
  `locked_until` TEXT NULL,
  `retry_count` BIGINT NOT NULL DEFAULT 0,
  `max_retries` BIGINT NOT NULL DEFAULT 2,
  `failure_count` BIGINT NOT NULL DEFAULT 0,
  `notify_on_failure` BIGINT NOT NULL DEFAULT 1,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_monitor_schedules_due` (`enabled`, `next_run_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_recommendations` (
  `id` VARCHAR(191) NOT NULL,
  `website_id` VARCHAR(191) NOT NULL,
  `run_id` TEXT NOT NULL,
  `phase` TEXT NOT NULL,
  `priority` BIGINT NOT NULL DEFAULT 50,
  `effort` TEXT NOT NULL,
  `title` TEXT NOT NULL,
  `affected_url` TEXT NOT NULL,
  `evidence` TEXT NOT NULL,
  `recommendation` TEXT NOT NULL,
  `reasoning` TEXT NOT NULL,
  `acceptance_criteria` TEXT NOT NULL,
  `is_ai_generated` BIGINT NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL,
  `created_at` TEXT NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_scan_jobs` (
  `id` VARCHAR(191) NOT NULL,
  `user_id` VARCHAR(191) NOT NULL,
  `target_url` TEXT NOT NULL,
  `hostname` TEXT NOT NULL,
  `scan_mode` TEXT NOT NULL,
  `domain_verified` BIGINT NOT NULL DEFAULT 0,
  `status` TEXT NOT NULL,
  `progress_pct` BIGINT NOT NULL DEFAULT 0,
  `current_stage` TEXT NOT NULL,
  `risk_score` BIGINT NOT NULL DEFAULT 0,
  `findings_count` BIGINT NOT NULL DEFAULT 0,
  `critical_count` BIGINT NOT NULL DEFAULT 0,
  `high_count` BIGINT NOT NULL DEFAULT 0,
  `medium_count` BIGINT NOT NULL DEFAULT 0,
  `low_count` BIGINT NOT NULL DEFAULT 0,
  `result_json` LONGTEXT NOT NULL,
  `error_message` LONGTEXT NOT NULL,
  `started_at` TEXT NULL,
  `completed_at` TEXT NULL,
  `created_at` VARCHAR(191) NOT NULL,
  `updated_at` TEXT NOT NULL,
  PRIMARY KEY (`id`),
  KEY `idx_web_scans_user` (`user_id`, `created_at`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS `website_usage_counters` (
  `user_id` VARCHAR(191) NOT NULL,
  `period_key` VARCHAR(191) NOT NULL,
  `metric_key` VARCHAR(191) NOT NULL,
  `count` BIGINT NOT NULL DEFAULT 0,
  PRIMARY KEY (`user_id`, `period_key`, `metric_key`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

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

INSERT IGNORE INTO `seo_authority_providers`
  (`provider_key`, `enabled`, `api_key_enc`, `base_url`, `use_free_endpoint`, `cache_ttl_hours`, `daily_limit`, `last_tested_at`, `last_status`, `last_error`, `updated_at`)
VALUES
  ('moz', 0, '', 'https://lsapi.seomoz.com/v2/url_metrics', 0, 72, 50, NULL, 'not_configured', '', UTC_TIMESTAMP()),
  ('ahrefs', 0, '', 'https://api.ahrefs.com/v3/public/domain-rating-free', 1, 72, 100, NULL, 'not_configured', '', UTC_TIMESTAMP()),
  ('majestic', 0, '', 'https://api.majestic.com/api/json', 0, 72, 50, NULL, 'not_configured', '', UTC_TIMESTAMP());

SET FOREIGN_KEY_CHECKS = 1;

-- Documented Logical Foreign Key Relationships (from SQLite schemas):
-- FK reference: scan_findings(scan_id) -> scans(id) ON DELETE CASCADE (`scan_id` REFERENCES `scans` (`id`))
-- FK reference: affiliate_commissions(affiliate_id) -> affiliates(id) ON DELETE CASCADE (`affiliate_id` REFERENCES `affiliates` (`id`))
-- FK reference: affiliate_payouts(affiliate_id) -> affiliates(id) ON DELETE CASCADE (`affiliate_id` REFERENCES `affiliates` (`id`))
-- FK reference: affiliate_referrals(referred_user_id) -> users(id) ON DELETE CASCADE (`referred_user_id` REFERENCES `users` (`id`))
-- FK reference: affiliate_referrals(affiliate_id) -> affiliates(id) ON DELETE CASCADE (`affiliate_id` REFERENCES `affiliates` (`id`))
-- FK reference: affiliates(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: ai_models(provider_id) -> ai_providers(id) ON DELETE CASCADE (`provider_id` REFERENCES `ai_providers` (`id`))
-- FK reference: api_keys(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: cms_page_versions(page_id) -> cms_pages(id) ON DELETE CASCADE (`page_id` REFERENCES `cms_pages` (`id`))
-- FK reference: domain_infra_snapshots(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: finance_gateway_fields(gateway_id) -> finance_gateways(id) ON DELETE CASCADE (`gateway_id` REFERENCES `finance_gateways` (`id`))
-- FK reference: invoices(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: managed_websites(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: payments(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: plan_duration_pricing(duration_id) -> billing_durations(id) ON DELETE CASCADE (`duration_id` REFERENCES `billing_durations` (`id`))
-- FK reference: plan_duration_pricing(plan_id) -> plans(id) ON DELETE CASCADE (`plan_id` REFERENCES `plans` (`id`))
-- FK reference: plan_features(plan_id) -> plans(id) ON DELETE CASCADE (`plan_id` REFERENCES `plans` (`id`))
-- FK reference: projects(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: subscriptions(duration_id) -> billing_durations(id) ON DELETE NO ACTION (`duration_id` REFERENCES `billing_durations` (`id`))
-- FK reference: subscriptions(plan_id) -> plans(id) ON DELETE NO ACTION (`plan_id` REFERENCES `plans` (`id`))
-- FK reference: subscriptions(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: uploaded_files(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: uploaded_files(project_id) -> projects(id) ON DELETE CASCADE (`project_id` REFERENCES `projects` (`id`))
-- FK reference: usage_events(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: user_notifications(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: user_sessions(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: website_ai_visibility_observations(test_id) -> website_ai_visibility_tests(id) ON DELETE CASCADE (`test_id` REFERENCES `website_ai_visibility_tests` (`id`))
-- FK reference: website_ai_visibility_tests(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_audit_findings(run_id) -> website_audit_runs(id) ON DELETE CASCADE (`run_id` REFERENCES `website_audit_runs` (`id`))
-- FK reference: website_audit_reports(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_audit_runs(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_backlink_observations(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_business_profiles(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_competitors(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_crawl_jobs(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_crawl_pages(job_id) -> website_crawl_jobs(id) ON DELETE CASCADE (`job_id` REFERENCES `website_crawl_jobs` (`id`))
-- FK reference: website_domains(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
-- FK reference: website_keywords(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_monitor_runs(schedule_id) -> website_monitor_schedules(id) ON DELETE CASCADE (`schedule_id` REFERENCES `website_monitor_schedules` (`id`))
-- FK reference: website_monitor_schedules(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_recommendations(website_id) -> managed_websites(id) ON DELETE CASCADE (`website_id` REFERENCES `managed_websites` (`id`))
-- FK reference: website_scan_jobs(user_id) -> users(id) ON DELETE CASCADE (`user_id` REFERENCES `users` (`id`))
