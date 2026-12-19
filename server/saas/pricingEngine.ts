/**
 * AJK CodeDoctor AI — Subscription Pricing, Duration & Discount Engine
 * Performs deterministic integer-cent pricing calculations and validates zero negative totals.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

export type DiscountType = 'none' | 'percent' | 'fixed';

export interface PricingRuleInput {
  base_price_cents: number;
  discount_type: DiscountType;
  discount_value: number; // percent (0-100) or cents for fixed
  promo_starts_at?: string | null;
  promo_ends_at?: string | null;
  is_available?: boolean;
}

export interface CouponRuleInput {
  id?: string;
  code: string;
  discount_type: 'percent' | 'fixed';
  discount_value: number;
  is_active: boolean;
  starts_at?: string | null;
  expires_at?: string | null;
  max_redemptions?: number | null;
  redemptions_count?: number;
  per_user_limit?: number | null;
  user_redemptions_count?: number;
  first_purchase_only?: boolean;
  user_has_prior_purchase?: boolean;
  min_plan_slug?: string | null;
  applicable_plan_ids?: string[];
  applicable_duration_ids?: string[];
  min_purchase_cents?: number;
  max_discount_cents?: number | null;
}

export interface ComputedPriceBreakdown {
  base_price_cents: number;
  plan_discount_cents: number;
  coupon_discount_cents: number;
  total_discount_cents: number;
  final_price_cents: number;
  promo_active: boolean;
  effective_monthly_cents: number;
  coupon_applied: boolean;
  coupon_rejection_reason?: string;
}

export function isPromoWindowActive(
  startsAt?: string | null,
  endsAt?: string | null,
  nowMs = Date.now()
): boolean {
  if (startsAt) {
    const startMs = Date.parse(startsAt);
    if (!Number.isNaN(startMs) && nowMs < startMs) return false;
  }
  if (endsAt) {
    const endMs = Date.parse(endsAt);
    if (!Number.isNaN(endMs) && nowMs > endMs) return false;
  }
  return true;
}

export function validatePricingRuleInput(input: PricingRuleInput): string | null {
  if (!Number.isInteger(input.base_price_cents) || input.base_price_cents < 0) {
    return 'Base price must be a non-negative integer in cents.';
  }
  if (!['none', 'percent', 'fixed'].includes(input.discount_type)) {
    return 'Invalid discount type.';
  }
  if (!Number.isFinite(input.discount_value) || input.discount_value < 0) {
    return 'Discount value cannot be negative.';
  }
  if (input.discount_type === 'percent' && input.discount_value > 100) {
    return 'Percentage discount cannot exceed 100%.';
  }
  if (input.discount_type === 'fixed' && input.discount_value > input.base_price_cents) {
    return 'Fixed discount cannot exceed the base price.';
  }
  return null;
}

export function validateCouponEligibility(
  coupon: CouponRuleInput,
  ctx: {
    subtotalCents: number;
    planId?: string;
    planSlug?: string;
    durationId?: string;
    nowMs?: number;
  }
): { eligible: boolean; reason?: string } {
  const nowMs = ctx.nowMs ?? Date.now();
  if (!coupon.is_active) {
    return { eligible: false, reason: 'Coupon code is disabled.' };
  }
  if (coupon.starts_at) {
    const startMs = Date.parse(coupon.starts_at);
    if (!Number.isNaN(startMs) && nowMs < startMs) {
      return { eligible: false, reason: 'Coupon is not active yet.' };
    }
  }
  if (coupon.expires_at) {
    const expMs = Date.parse(coupon.expires_at);
    if (!Number.isNaN(expMs) && nowMs > expMs) {
      return { eligible: false, reason: 'Coupon has expired.' };
    }
  }
  if (
    typeof coupon.max_redemptions === 'number' &&
    coupon.max_redemptions > 0 &&
    (coupon.redemptions_count ?? 0) >= coupon.max_redemptions
  ) {
    return { eligible: false, reason: 'Coupon total usage limit reached.' };
  }
  if (
    typeof coupon.per_user_limit === 'number' &&
    coupon.per_user_limit > 0 &&
    (coupon.user_redemptions_count ?? 0) >= coupon.per_user_limit
  ) {
    return { eligible: false, reason: 'You have reached the per-user redemption limit for this coupon.' };
  }
  if (coupon.first_purchase_only && coupon.user_has_prior_purchase) {
    return { eligible: false, reason: 'This coupon is valid for first-time purchases only.' };
  }
  if (coupon.min_plan_slug && ctx.planSlug && coupon.min_plan_slug !== ctx.planSlug) {
    return { eligible: false, reason: `Coupon requires the ${coupon.min_plan_slug} package.` };
  }
  if (
    Array.isArray(coupon.applicable_plan_ids) &&
    coupon.applicable_plan_ids.length > 0 &&
    ctx.planId &&
    !coupon.applicable_plan_ids.includes(ctx.planId)
  ) {
    return { eligible: false, reason: 'Coupon is not valid for the selected subscription package.' };
  }
  if (
    Array.isArray(coupon.applicable_duration_ids) &&
    coupon.applicable_duration_ids.length > 0 &&
    ctx.durationId &&
    !coupon.applicable_duration_ids.includes(ctx.durationId)
  ) {
    return { eligible: false, reason: 'Coupon is not valid for the selected billing duration.' };
  }
  if (
    typeof coupon.min_purchase_cents === 'number' &&
    coupon.min_purchase_cents > 0 &&
    ctx.subtotalCents < coupon.min_purchase_cents
  ) {
    return {
      eligible: false,
      reason: `Minimum purchase of $${(coupon.min_purchase_cents / 100).toFixed(2)} is required for this coupon.`,
    };
  }
  return { eligible: true };
}

export function calculateSubscriptionPrice(
  rule: PricingRuleInput,
  months: number,
  coupon?: CouponRuleInput | null,
  planSlug?: string,
  nowMs = Date.now(),
  extraContext?: { planId?: string; durationId?: string }
): ComputedPriceBreakdown {
  const safeMonths = Math.max(1, Math.floor(months));
  const base = Math.max(0, Math.round(rule.base_price_cents));
  const promoActive = isPromoWindowActive(rule.promo_starts_at, rule.promo_ends_at, nowMs);

  let planDiscount = 0;
  if (promoActive && rule.discount_type === 'percent') {
    const pct = Math.min(100, Math.max(0, rule.discount_value));
    planDiscount = Math.round((base * pct) / 100);
  } else if (promoActive && rule.discount_type === 'fixed') {
    planDiscount = Math.min(base, Math.max(0, Math.round(rule.discount_value)));
  }

  const subtotalAfterPlan = Math.max(0, base - planDiscount);

  let couponDiscount = 0;
  let couponApplied = false;
  let couponRejectionReason: string | undefined;

  if (coupon) {
    const check = validateCouponEligibility(coupon, {
      subtotalCents: subtotalAfterPlan,
      planId: extraContext?.planId,
      planSlug,
      durationId: extraContext?.durationId,
      nowMs,
    });
    if (check.eligible) {
      couponApplied = true;
      if (coupon.discount_type === 'percent') {
        const pct = Math.min(100, Math.max(0, coupon.discount_value));
        couponDiscount = Math.round((subtotalAfterPlan * pct) / 100);
      } else {
        couponDiscount = Math.min(subtotalAfterPlan, Math.max(0, Math.round(coupon.discount_value)));
      }
      if (typeof coupon.max_discount_cents === 'number' && coupon.max_discount_cents > 0) {
        couponDiscount = Math.min(couponDiscount, Math.round(coupon.max_discount_cents));
      }
    } else {
      couponRejectionReason = check.reason;
    }
  }

  const finalPrice = Math.max(0, subtotalAfterPlan - couponDiscount);
  const totalDiscount = base - finalPrice;

  return {
    base_price_cents: base,
    plan_discount_cents: planDiscount,
    coupon_discount_cents: couponDiscount,
    total_discount_cents: totalDiscount,
    final_price_cents: finalPrice,
    promo_active: promoActive && planDiscount > 0,
    effective_monthly_cents: Math.round(finalPrice / safeMonths),
    coupon_applied: couponApplied,
    coupon_rejection_reason: couponRejectionReason,
  };
}

export function computeTransactionFeeCents(
  amountCents: number,
  feeType: 'none' | 'percent' | 'fixed',
  feeValue: number
): number {
  if (amountCents <= 0 || feeType === 'none' || !Number.isFinite(feeValue) || feeValue <= 0) return 0;
  if (feeType === 'percent') {
    return Math.max(0, Math.round((amountCents * Math.min(50, feeValue)) / 100));
  }
  return Math.max(0, Math.round(feeValue));
}

export function addDurationMonths(startDate: Date, months: number): Date {
  const result = new Date(startDate.getTime());
  result.setUTCMonth(result.getUTCMonth() + Math.max(1, Math.floor(months)));
  return result;
}

