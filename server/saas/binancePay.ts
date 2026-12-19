/**
 * AJK CodeDoctor AI — Official Binance Pay Merchant API v3 & Webhook Integration
 * Supports HMAC-SHA512 signed Order Creation (v3), Server Order Query Reconciliation (v2),
 * and RSA-SHA256 verified Payment Webhook settlement with idempotency protection.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import { generateToken, signBinancePayPayload, verifyRsaSha256Signature } from './cryptoUtils.ts';
import type { PlatformSqliteStore } from './platformStore.ts';

export type FetchLike = typeof fetch;

function buildBinanceHeaders(
  apiKey: string,
  secretKey: string,
  certSn: string,
  bodyJson: string
): Record<string, string> {
  const timestamp = String(Date.now());
  const nonce = generateToken(16); // 32-char hex string matching Binance Pay nonce spec
  const signature = signBinancePayPayload(timestamp, nonce, bodyJson, secretKey);
  return {
    'Content-Type': 'application/json',
    'BinancePay-Timestamp': timestamp,
    'BinancePay-Nonce': nonce,
    'BinancePay-Certificate-SN': certSn || apiKey,
    'BinancePay-Signature': signature,
  };
}

export async function createBinancePayOrder(
  store: PlatformSqliteStore,
  paymentId: string,
  origin: string,
  fetchFn: FetchLike = fetch
): Promise<{
  merchant_trade_no: string;
  prepay_id: string;
  checkout_url: string;
  qr_content: string;
  currency: string;
}> {
  const pay = store.getPaymentByIdOrTradeNo(paymentId);
  if (!pay) throw new Error('Payment order not found.');
  const cfg = store.ext.getBinancePayConfigServerOnly();
  if (!cfg.is_enabled) {
    throw new Error('Binance Pay is currently disabled by the administrator.');
  }
  if (!cfg.api_key || !cfg.secret_key) {
    throw new Error('Binance Pay API credentials are not configured by the administrator.');
  }

  const plan = store.getPlanById(String(pay.plan_id));
  const merchantTradeNo = `AJK${Date.now()}${paymentId.replace(/[^a-zA-Z0-9]/g, '').slice(-8).toUpperCase()}`.slice(0, 32);
  const amountDecimal = (Math.max(0, Number(pay.final_amount_cents || 0)) / 100).toFixed(2);
  const currency = cfg.default_pay_currency || 'USDT';

  const requestBody = {
    env: {
      terminalType: 'WEB',
    },
    merchantTradeNo,
    orderAmount: Number(amountDecimal),
    currency,
    description: `AJK CodeDoctor AI — ${plan?.name || 'Subscription'} (${String(pay.id)})`.slice(0, 250),
    goodsDetails: [
      {
        goodsType: '02',
        goodsCategory: 'D000',
        referenceGoodsId: String(pay.plan_id).slice(0, 32),
        goodsName: `AJK CodeDoctor AI ${plan?.name || 'Plan'}`.slice(0, 200),
      },
    ],
    returnUrl: `${origin.replace(/\/+$/, '')}/workbench/account?payment=${encodeURIComponent(paymentId)}`,
    cancelUrl: `${origin.replace(/\/+$/, '')}/workbench/account?payment=${encodeURIComponent(paymentId)}&cancelled=1`,
    webhookUrl: `${origin.replace(/\/+$/, '')}/api/v1/webhooks/binance-pay`,
  };

  const bodyJson = JSON.stringify(requestBody);
  const headers = buildBinanceHeaders(cfg.api_key, cfg.secret_key, cfg.certificate_sn, bodyJson);
  const endpoint = `${cfg.api_base_url.replace(/\/+$/, '')}/binancepay/openapi/v3/order`;

  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers,
    body: bodyJson,
    signal: AbortSignal.timeout(15000),
  });

  const data = (await response.json()) as {
    status?: string;
    code?: string;
    errorMessage?: string;
    data?: {
      prepayId?: string;
      checkoutUrl?: string;
      universalUrl?: string;
      qrcodeLink?: string;
      qrContent?: string;
    };
  };

  if (!response.ok || data.status !== 'SUCCESS' || !data.data?.prepayId) {
    throw new Error(data.errorMessage || `Binance Pay API rejected order (${data.code || response.status}).`);
  }

  const checkoutUrl = String(data.data.universalUrl || data.data.checkoutUrl || '');
  const qrContent = String(data.data.qrContent || data.data.qrcodeLink || checkoutUrl);
  const prepayId = String(data.data.prepayId);

  store.attachBinanceOrderMeta(paymentId, {
    merchant_trade_no: merchantTradeNo,
    prepay_id: prepayId,
    checkout_url: checkoutUrl,
    qr_content: qrContent,
  });

  return {
    merchant_trade_no: merchantTradeNo,
    prepay_id: prepayId,
    checkout_url: checkoutUrl,
    qr_content: qrContent,
    currency,
  };
}

export async function queryAndReconcileBinanceOrder(
  store: PlatformSqliteStore,
  idOrTradeNo: string,
  actorId: string,
  fetchFn: FetchLike = fetch
): Promise<{ reconciled: boolean; binance_status: string; payment: Record<string, unknown> }> {
  const pay = store.getPaymentByIdOrTradeNo(idOrTradeNo);
  if (!pay) throw new Error('Payment order not found.');
  const tradeNo = String(pay.merchant_trade_no || '');
  if (!tradeNo) throw new Error('Payment does not have a Binance merchantTradeNo yet.');

  const cfg = store.ext.getBinancePayConfigServerOnly();
  if (!cfg.api_key || !cfg.secret_key) {
    throw new Error('Binance Pay API credentials are not configured.');
  }

  const bodyJson = JSON.stringify({ merchantTradeNo: tradeNo });
  const headers = buildBinanceHeaders(cfg.api_key, cfg.secret_key, cfg.certificate_sn, bodyJson);
  const endpoint = `${cfg.api_base_url.replace(/\/+$/, '')}/binancepay/openapi/v2/order/query`;

  const response = await fetchFn(endpoint, {
    method: 'POST',
    headers,
    body: bodyJson,
    signal: AbortSignal.timeout(15000),
  });
  const json = (await response.json()) as {
    status?: string;
    code?: string;
    errorMessage?: string;
    data?: {
      status?: string;
      transactionId?: string;
      prepayId?: string;
    };
  };

  if (!response.ok || json.status !== 'SUCCESS' || !json.data) {
    throw new Error(json.errorMessage || `Binance Pay query failed (${json.code || response.status}).`);
  }

  const binanceStatus = String(json.data.status || 'INITIAL').toUpperCase();
  const paymentId = String(pay.id);

  if (binanceStatus === 'PAID') {
    const updated = store.confirmPaymentAndActivate(
      paymentId,
      actorId,
      String(json.data.transactionId || tradeNo)
    );
    return { reconciled: true, binance_status: binanceStatus, payment: updated };
  }

  if ((binanceStatus === 'CANCELED' || binanceStatus === 'EXPIRED' || binanceStatus === 'ERROR') && String(pay.status) === 'pending') {
    const updated = store.rejectOrRefundPayment(
      paymentId,
      'reject',
      `Binance Pay order status: ${binanceStatus}`,
      actorId
    );
    return { reconciled: true, binance_status: binanceStatus, payment: updated };
  }

  return { reconciled: false, binance_status: binanceStatus, payment: pay };
}

export async function fetchBinancePayWebhookCertificate(
  store: PlatformSqliteStore,
  fetchFn: FetchLike = fetch
): Promise<string | null> {
  const cfg = store.ext.getBinancePayConfigServerOnly();
  if (cfg.webhook_public_cert_pem) return cfg.webhook_public_cert_pem;
  if (!cfg.api_key || !cfg.secret_key) return null;

  try {
    const bodyJson = '{}';
    const headers = buildBinanceHeaders(cfg.api_key, cfg.secret_key, cfg.certificate_sn, bodyJson);
    const res = await fetchFn(`${cfg.api_base_url.replace(/\/+$/, '')}/binancepay/openapi/certificates`, {
      method: 'POST',
      headers,
      body: bodyJson,
      signal: AbortSignal.timeout(10000),
    });
    const json = (await res.json()) as { status?: string; data?: { certPublic?: string }[] };
    const cert = json?.data?.[0]?.certPublic;
    return cert ? String(cert) : null;
  } catch {
    return null;
  }
}

export async function verifyAndProcessBinanceWebhook(
  store: PlatformSqliteStore,
  rawBody: string,
  headers: Record<string, string | string[] | undefined>,
  fetchFn: FetchLike = fetch
): Promise<{
  ok: boolean;
  statusCode: number;
  returnCode?: 'SUCCESS' | 'FAIL';
  returnMessage?: string | null;
  duplicate?: boolean;
  error?: string;
}> {
  const readHeader = (name: string): string => {
    const v = headers[name] ?? headers[name.toLowerCase()];
    return Array.isArray(v) ? String(v[0] || '') : String(v || '');
  };

  const ts = readHeader('binancepay-timestamp');
  const nonce = readHeader('binancepay-nonce');
  const signature = readHeader('binancepay-signature') || readHeader('binancepay-signature-new');

  if (!ts || !nonce || !signature || !rawBody) {
    return { ok: false, statusCode: 400, returnCode: 'FAIL', returnMessage: 'Missing required Binance Pay webhook signature headers.', error: 'Missing required Binance Pay signature headers.' };
  }

  const publicCertPem = await fetchBinancePayWebhookCertificate(store, fetchFn);
  if (!publicCertPem) {
    return { ok: false, statusCode: 503, returnCode: 'FAIL', returnMessage: 'Binance Pay public verification certificate unavailable.', error: 'Binance Pay public verification certificate is not configured.' };
  }

  const signedPayload = `${ts}\n${nonce}\n${rawBody}\n`;
  const sigValid = verifyRsaSha256Signature(signedPayload, signature, publicCertPem);

  let parsedBody: Record<string, unknown> = {};
  let innerData: Record<string, unknown> = {};
  try {
    parsedBody = JSON.parse(rawBody) as Record<string, unknown>;
    innerData =
      typeof parsedBody.data === 'string'
        ? (JSON.parse(parsedBody.data) as Record<string, unknown>)
        : ((parsedBody.data as Record<string, unknown>) || {});
  } catch {
    return { ok: false, statusCode: 400, returnCode: 'FAIL', returnMessage: 'Malformed JSON webhook body.', error: 'Malformed JSON webhook body.' };
  }

  const bizId = String(parsedBody.bizIdStr || parsedBody.bizId || `${ts}_${nonce}`);
  const bizType = String(parsedBody.bizType || 'PAY');
  const bizStatus = String(parsedBody.bizStatus || '');
  const merchantTradeNo = String(innerData.merchantTradeNo || '');
  const pay = merchantTradeNo ? store.getPaymentByIdOrTradeNo(merchantTradeNo) : null;

  if (!sigValid) {
    store.ext.recordSecurityEvent('binance_webhook_invalid_signature', 'HIGH', pay ? String(pay.user_id) : null, '', merchantTradeNo || bizId, {
      bizType,
      bizStatus,
    });
    return { ok: false, statusCode: 401, returnCode: 'FAIL', returnMessage: 'Invalid RSA-SHA256 webhook signature.', error: 'Invalid RSA-SHA256 webhook signature.' };
  }

  const dedup = store.ext.recordWebhookEventOnce({
    provider_key: 'binance_pay',
    event_id: `bpay_${bizId}_${bizStatus}`,
    event_type: `${bizType}:${bizStatus}`,
    payment_id: pay ? String(pay.id) : null,
    merchant_trade_no: merchantTradeNo || null,
    signature_valid: true,
    payload_json: rawBody,
  });

  if (dedup.isDuplicate) {
    return { ok: true, statusCode: 200, duplicate: true, returnCode: 'SUCCESS', returnMessage: null };
  }

  if (pay && bizType === 'PAY') {
    const paymentId = String(pay.id);
    if (bizStatus === 'PAY_SUCCESS') {
      store.confirmPaymentAndActivate(
        paymentId,
        'webhook:binance_pay',
        String(innerData.transactionId || merchantTradeNo)
      );
    } else if (bizStatus === 'PAY_CLOSED' && String(pay.status) === 'pending') {
      store.rejectOrRefundPayment(paymentId, 'reject', 'Binance Pay order closed/expired via webhook', 'webhook:binance_pay');
    }
  }

  return { ok: true, statusCode: 200, returnCode: 'SUCCESS', returnMessage: null };
}

export async function testBinancePayConnection(
  store: PlatformSqliteStore,
  fetchFn: FetchLike = fetch
): Promise<{ ok: boolean; message: string; latency_ms: number }> {
  const cfg = store.ext.getBinancePayConfigServerOnly();
  if (!cfg.api_key || !cfg.secret_key) {
    return { ok: false, message: 'Binance Pay API Key and Secret Key are required before testing connectivity.', latency_ms: 0 };
  }
  const started = Date.now();
  try {
    const bodyJson = '{}';
    const headers = buildBinanceHeaders(cfg.api_key, cfg.secret_key, cfg.certificate_sn, bodyJson);
    const endpoint = `${cfg.api_base_url.replace(/\/+$/, '')}/binancepay/openapi/certificates`;
    const res = await fetchFn(endpoint, {
      method: 'POST',
      headers,
      body: bodyJson,
      signal: AbortSignal.timeout(10000),
    });
    const json = (await res.json()) as { status?: string; code?: string; errorMessage?: string; data?: unknown[] };
    const latency = Date.now() - started;
    if (res.ok && json.status === 'SUCCESS') {
      return {
        ok: true,
        message: `Connected to Binance Pay API cleanly (${Array.isArray(json.data) ? json.data.length : 0} certificate(s) retrieved).`,
        latency_ms: latency,
      };
    }
    return {
      ok: false,
      message: json.errorMessage || `Binance Pay responded with code ${json.code || res.status}.`,
      latency_ms: latency,
    };
  } catch (err) {
    return {
      ok: false,
      message: err instanceof Error ? err.message : 'Unable to reach Binance Pay endpoint.',
      latency_ms: Date.now() - started,
    };
  }
}
