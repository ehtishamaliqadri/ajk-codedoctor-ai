/**
 * AJK CodeDoctor AI — Additive Package Entitlement Migrations
 * Creates entitlement_definitions registry table, adds project_kind column on projects
 * (additive ALTER TABLE if missing), and backfills missing plan_features rows for every
 * existing plan without overwriting administrator-configured values.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

import { ENTITLEMENT_DEFINITIONS, resolveTierBucket } from '../../shared/entitlementRegistry.ts';
import type { DbAdapter } from './platformExtensions.ts';

function hasColumn(db: DbAdapter, table: string, column: string): boolean {
  try {
    const rows = db.queryAll(`PRAGMA table_info(${table})`);
    return rows.some((r) => String(r.name) === column);
  } catch {
    return false;
  }
}

export function ensureEntitlementMigrations(db: DbAdapter): void {
  const now = new Date().toISOString();

  db.execRaw(`
    CREATE TABLE IF NOT EXISTS entitlement_definitions (
      feature_key TEXT PRIMARY KEY,
      label TEXT NOT NULL,
      category TEXT NOT NULL,
      description TEXT NOT NULL,
      value_type TEXT NOT NULL,
      unit TEXT NOT NULL DEFAULT '',
      default_free TEXT NOT NULL,
      default_starter TEXT NOT NULL,
      default_professional TEXT NOT NULL,
      default_business TEXT NOT NULL,
      enforcement_rule TEXT NOT NULL DEFAULT '',
      backend_implemented INTEGER NOT NULL DEFAULT 1,
      show_on_pricing INTEGER NOT NULL DEFAULT 0,
      sort_order INTEGER NOT NULL DEFAULT 0,
      updated_at TEXT NOT NULL
    );
  `);

  // Additive column on projects to distinguish PHP projects vs general source code projects
  if (!hasColumn(db, 'projects', 'project_kind')) {
    try {
      db.execRaw(`ALTER TABLE projects ADD COLUMN project_kind TEXT NOT NULL DEFAULT 'php';`);
    } catch {
      // Column already added concurrently
    }
  }

  // Upsert authoritative entitlement metadata (never mutates plan_features overrides)
  for (const def of ENTITLEMENT_DEFINITIONS) {
    db.runStmt(
      `INSERT OR REPLACE INTO entitlement_definitions (
        feature_key, label, category, description, value_type, unit,
        default_free, default_starter, default_professional, default_business,
        enforcement_rule, backend_implemented, show_on_pricing, sort_order, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        def.key,
        def.label,
        def.category,
        def.description,
        def.value_type,
        def.unit,
        def.defaults.free,
        def.defaults.starter,
        def.defaults.professional,
        def.defaults.business,
        def.enforcement_rule,
        def.backend_implemented === false ? 0 : 1,
        def.show_on_pricing ? 1 : 0,
        def.sort_order,
        now,
      ]
    );
  }
}

/**
 * Seeds any missing plan_features rows for every plan in the database.
 * Uses INSERT OR IGNORE so existing administrator edits are strictly preserved.
 */
export function backfillMissingPlanFeatures(db: DbAdapter): void {
  const plans = db.queryAll('SELECT id, slug, is_free FROM plans');
  for (const p of plans) {
    const planId = String(p.id);
    const slug = String(p.slug);
    const isFree = Number(p.is_free) === 1;
    const tier = resolveTierBucket({ is_free: isFree, slug });

    for (const def of ENTITLEMENT_DEFINITIONS) {
      // Check if primary key or any alias already exists for this plan
      const existing = db.queryOne(
        'SELECT id FROM plan_features WHERE plan_id = ? AND feature_key = ? LIMIT 1',
        [planId, def.key]
      );
      if (existing) continue;

      // If an alias row already exists, preserve its exact value under the canonical key
      let valueText = def.defaults[tier];
      let valueType = def.value_type;
      if (def.aliases && def.aliases.length > 0) {
        for (const alias of def.aliases) {
          const aliasRow = db.queryOne(
            'SELECT value_type, value_text FROM plan_features WHERE plan_id = ? AND feature_key = ? LIMIT 1',
            [planId, alias]
          );
          if (aliasRow) {
            valueText = String(aliasRow.value_text);
            valueType = String(aliasRow.value_type) as typeof valueType;
            break;
          }
        }
      }

      if (valueText.toLowerCase() === 'unlimited' || valueText === '-1') {
        valueType = 'unlimited';
      }

      db.runStmt(
        `INSERT OR IGNORE INTO plan_features (
          id, plan_id, feature_key, feature_label, category, value_type, value_text, unit, sort_order
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        [
          `feat_${slug}_${def.key}`,
          planId,
          def.key,
          def.label,
          def.category,
          valueType,
          valueText,
          def.unit,
          def.sort_order,
        ]
      );
    }
  }
}
