/**
 * AJK CodeDoctor AI — Modular Server-Side AI Code Assistance Gateway
 * Supports OpenAI-Compatible (OpenAI, OpenRouter, DeepSeek, xAI, Mistral, Together, Fireworks,
 * Groq, Perplexity, Custom), Google Gemini REST, Anthropic Claude Messages, and Cohere v2.
 * Strictly enforces system toggle, subscription entitlement, monthly quota, provider budget,
 * SSRF protection, secret redaction, timeout, health tracking & honest failure reporting.
 */

import { redactSecrets } from '../engine/securityUtils.ts';
import { isSafeHttpUrl } from './cryptoUtils.ts';
import { checkAiActionQuota } from './quotaEngine.ts';
import type { PlatformSqliteStore } from './platformStore.ts';

export type AiApiFormat = 'openai_compatible' | 'gemini_rest' | 'anthropic_messages' | 'cohere_v2';
export type AiAssistAction =
  | 'explain_issue'
  | 'suggest_fix'
  | 'refactoring_guidance'
  | 'report_summary'
  | 'code_analysis'
  | 'security_analysis'
  | 'seo_analysis';

export interface AiAssistRequest {
  action: AiAssistAction;
  finding_check_id?: string;
  finding_title: string;
  finding_description: string;
  finding_file_path: string;
  finding_line?: number | null;
  code_snippet?: string;
  language_hint?: string;
}

export interface AiAssistResult {
  ok: boolean;
  status_code: number;
  error?: string;
  code?: 'AI_SYSTEM_DISABLED' | 'AI_PLAN_REQUIRED' | 'AI_QUOTA_EXCEEDED' | 'AI_NOT_CONFIGURED' | 'AI_PROVIDER_ERROR';
  provider_name?: string;
  model_used?: string;
  response_markdown?: string;
  usage?: {
    prompt_tokens: number;
    completion_tokens: number;
    latency_ms: number;
  };
}

export interface AiConnectionTestResult {
  ok: boolean;
  provider?: string;
  model?: string;
  http_status?: number | null;
  latency_ms: number;
  timestamp: string;
  error_category?: string;
  message: string;
  sample_text?: string;
}

export interface ResolvedAiProviderConfig {
  id: string;
  provider_key: string;
  display_name: string;
  api_format: AiApiFormat;
  base_url: string;
  api_key: string;
  org_id?: string;
  api_version?: string;
  temperature?: number;
  default_model: string;
  fallback_model: string;
  timeout_ms: number;
  max_input_tokens: number;
  max_output_tokens: number;
  daily_budget_requests: number;
  monthly_budget_requests: number;
  allow_local_endpoint: boolean;
}

/**
 * Normalizes OpenAI-compatible URLs so admins entering either
 * "https://api.openai.com/v1" or "https://api.openai.com/v1/chat/completions" both succeed.
 */
export function normalizeOpenAiChatUrl(rawBaseUrl: string): string {
  const clean = rawBaseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/chat/completions')) return clean;
  if (clean.endsWith('/v1') || clean.endsWith('/openai/v1') || clean.endsWith('/api/v1') || clean.endsWith('/inference/v1')) {
    return `${clean}/chat/completions`;
  }
  if (/^https?:\/\/api\.perplexity\.ai$/i.test(clean)) {
    return `${clean}/chat/completions`;
  }
  if (/^https?:\/\/openrouter\.ai\/api$/i.test(clean)) {
    return `${clean}/v1/chat/completions`;
  }
  if (/^https?:\/\/api\.groq\.com\/openai$/i.test(clean)) {
    return `${clean}/v1/chat/completions`;
  }
  if (/^https?:\/\/api\.fireworks\.ai\/inference$/i.test(clean)) {
    return `${clean}/v1/chat/completions`;
  }
  if (/^https?:\/\/[^/]+$/i.test(clean)) {
    return `${clean}/v1/chat/completions`;
  }
  return clean;
}

export function normalizeGeminiBaseUrl(rawBaseUrl: string): string {
  const clean = rawBaseUrl.trim().replace(/\/+$/, '');
  if (clean.includes(':generateContent')) return clean;
  if (/\/v1(beta|alpha)?$/i.test(clean)) return clean;
  if (/^https?:\/\/generativelanguage\.googleapis\.com$/i.test(clean)) {
    return `${clean}/v1beta`;
  }
  return clean;
}

export function normalizeAnthropicMessagesUrl(rawBaseUrl: string): string {
  const clean = rawBaseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/messages')) return clean;
  if (clean.endsWith('/v1')) return `${clean}/messages`;
  return `${clean}/v1/messages`;
}

export function normalizeCohereChatUrl(rawBaseUrl: string): string {
  const clean = rawBaseUrl.trim().replace(/\/+$/, '');
  if (clean.endsWith('/v2/chat') || clean.endsWith('/chat')) return clean;
  if (clean.endsWith('/v2')) return `${clean}/chat`;
  return `${clean}/v2/chat`;
}

function sanitizeAiResponseText(raw: string): string {
  return raw
    .replace(/<script[\s\S]*?>[\s\S]*?<\/script>/gi, '')
    .replace(/<iframe[\s\S]*?>[\s\S]*?<\/iframe>/gi, '')
    .trim()
    .slice(0, 8000);
}

function sanitizeSafeError(raw: string, apiKey: string): string {
  let msg = raw || 'Provider request failed.';
  if (apiKey && apiKey.length >= 4) {
    msg = msg.split(apiKey).join('[REDACTED]');
  }
  return msg
    .replace(/(Bearer\s+)[A-Za-z0-9._\-]{8,}/gi, '$1[REDACTED]')
    .replace(/(x-api-key[:=]\s*)[A-Za-z0-9._\-]{8,}/gi, '$1[REDACTED]')
    .slice(0, 260);
}

function classifyAiError(httpStatus: number | null, message: string): string {
  if (httpStatus === 401 || httpStatus === 403) return 'auth_error';
  if (httpStatus === 404) return 'endpoint_or_model_not_found';
  if (httpStatus === 429) return 'rate_limited';
  if (httpStatus && httpStatus >= 500) return 'provider_server_error';
  if (/abort|timeout/i.test(message)) return 'timeout';
  if (/unsafe|blocked|https required/i.test(message)) return 'ssrf_blocked';
  if (/model/i.test(message) && /not found|invalid/i.test(message)) return 'invalid_model';
  if (/key/i.test(message)) return 'auth_error';
  return 'provider_error';
}

function buildPrompt(req: AiAssistRequest, maxInputChars: number): { system: string; user: string } {
  const safeSnippet = redactSecrets(String(req.code_snippet || '')).slice(0, maxInputChars);
  const safeDesc = redactSecrets(String(req.finding_description || '')).slice(0, 1000);
  const safeTitle = String(req.finding_title || '').slice(0, 200);
  const safeFile = String(req.finding_file_path || '').slice(0, 200);

  const actionFocus: Record<AiAssistAction, string> = {
    explain_issue: 'Explain clearly why this static analysis finding matters, what runtime risk or bug it causes, and any false-positive conditions to verify.',
    suggest_fix: 'Provide a concise, secure code remediation example with explanation. Do not invent non-existent APIs.',
    refactoring_guidance: 'Recommend safe refactoring steps to improve maintainability, error handling, or framework compliance.',
    report_summary: 'Summarize remediation priorities cleanly for the engineering team based on this diagnostic finding.',
    code_analysis: 'Perform a focused technical review of the provided code snippet for correctness, edge cases, and PHP/JS best practices.',
    security_analysis: 'Assess concrete security risks present in the provided snippet, cite root causes, and propose minimal defensive fixes.',
    seo_analysis: 'Provide practical, evidence-grounded SEO, AEO, and GEO recommendations based strictly on the supplied audit context without inventing rankings or traffic metrics.',
  };

  const system =
    'You are the code quality assistant for AJK CodeDoctor AI. Analyze ONLY the redacted static finding context provided. Never output executable tracking scripts. Respond in crisp, practical engineering prose and fenced code snippets where helpful.';

  const user = [
    `Action: ${req.action}`,
    `Guidance: ${actionFocus[req.action] || actionFocus.explain_issue}`,
    `Check ID: ${req.finding_check_id || 'N/A'}`,
    `Title: ${safeTitle}`,
    `File: ${safeFile}${req.finding_line ? `:${req.finding_line}` : ''}`,
    req.language_hint ? `Language: ${req.language_hint}` : '',
    `Description: ${safeDesc}`,
    safeSnippet ? `Redacted Context Snippet:\n\`\`\`\n${safeSnippet}\n\`\`\`` : '',
  ]
    .filter(Boolean)
    .join('\n\n');

  return { system, user };
}

class ProviderHttpError extends Error {
  status: number | null;
  constructor(message: string, status: number | null) {
    super(message);
    this.status = status;
  }
}

export async function invokeProviderHttp(
  provider: ResolvedAiProviderConfig,
  model: string,
  systemPrompt: string,
  userPrompt: string,
  fetchFn: typeof fetch = fetch,
  opts?: { maxTokensOverride?: number }
): Promise<{ text: string; prompt_tokens: number; completion_tokens: number; http_status: number }> {
  if (!isSafeHttpUrl(provider.base_url, provider.allow_local_endpoint)) {
    throw new ProviderHttpError('Blocked unsafe AI provider endpoint URL (HTTPS required for remote providers).', null);
  }
  if (!provider.api_key && !provider.allow_local_endpoint) {
    throw new ProviderHttpError('AI provider API key is not configured.', 401);
  }

  const maxOut = opts?.maxTokensOverride ?? provider.max_output_tokens;
  const temperature = Number.isFinite(Number(provider.temperature)) ? Number(provider.temperature) : 0.2;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), provider.timeout_ms);

  try {
    if (provider.api_format === 'gemini_rest') {
      const cleanBase = normalizeGeminiBaseUrl(provider.base_url);
      const endpoint = cleanBase.includes(':generateContent')
        ? cleanBase
        : `${cleanBase}/models/${encodeURIComponent(model)}:generateContent`;
      const resp = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-goog-api-key': provider.api_key,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: systemPrompt }] },
          contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
          generationConfig: { maxOutputTokens: maxOut, temperature },
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new ProviderHttpError(`Gemini API returned HTTP ${resp.status}: ${sanitizeSafeError(body, provider.api_key)}`, resp.status);
      }
      const data = (await resp.json()) as {
        candidates?: { content?: { parts?: { text?: string }[] }; finishReason?: string }[];
        promptFeedback?: { blockReason?: string };
        usageMetadata?: { promptTokenCount?: number; candidatesTokenCount?: number };
      };
      const text = data.candidates?.[0]?.content?.parts?.map((p) => p.text || '').join('') || '';
      if (!text.trim()) {
        const reason = data.promptFeedback?.blockReason || data.candidates?.[0]?.finishReason || 'unknown';
        throw new ProviderHttpError(`Gemini provider returned an empty response payload (reason: ${reason}).`, resp.status);
      }
      return {
        text: sanitizeAiResponseText(text),
        prompt_tokens: Number(data.usageMetadata?.promptTokenCount || 0),
        completion_tokens: Number(data.usageMetadata?.candidatesTokenCount || 0),
        http_status: resp.status,
      };
    }

    if (provider.api_format === 'anthropic_messages') {
      const endpoint = normalizeAnthropicMessagesUrl(provider.base_url);
      const resp = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-api-key': provider.api_key,
          'anthropic-version': provider.api_version || '2023-06-01',
        },
        body: JSON.stringify({
          model,
          max_tokens: maxOut,
          system: systemPrompt,
          messages: [{ role: 'user', content: userPrompt }],
          temperature,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new ProviderHttpError(`Anthropic API returned HTTP ${resp.status}: ${sanitizeSafeError(body, provider.api_key)}`, resp.status);
      }
      const data = (await resp.json()) as {
        content?: { type?: string; text?: string }[];
        usage?: { input_tokens?: number; output_tokens?: number };
      };
      const text = (data.content || []).map((c) => c.text || '').join('');
      if (!text.trim()) throw new ProviderHttpError('Anthropic provider returned an empty response payload.', resp.status);
      return {
        text: sanitizeAiResponseText(text),
        prompt_tokens: Number(data.usage?.input_tokens || 0),
        completion_tokens: Number(data.usage?.output_tokens || 0),
        http_status: resp.status,
      };
    }

    if (provider.api_format === 'cohere_v2') {
      const endpoint = normalizeCohereChatUrl(provider.base_url);
      const resp = await fetchFn(endpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${provider.api_key}`,
        },
        body: JSON.stringify({
          model,
          messages: [
            { role: 'system', content: systemPrompt },
            { role: 'user', content: userPrompt },
          ],
          max_tokens: maxOut,
          temperature,
        }),
        signal: controller.signal,
      });
      if (!resp.ok) {
        const body = await resp.text().catch(() => '');
        throw new ProviderHttpError(`Cohere API returned HTTP ${resp.status}: ${sanitizeSafeError(body, provider.api_key)}`, resp.status);
      }
      const data = (await resp.json()) as {
        message?: { content?: { text?: string }[] };
        usage?: { tokens?: { input_tokens?: number; output_tokens?: number } };
      };
      const text = (data.message?.content || []).map((c) => c.text || '').join('');
      if (!text.trim()) throw new ProviderHttpError('Cohere provider returned an empty response payload.', resp.status);
      return {
        text: sanitizeAiResponseText(text),
        prompt_tokens: Number(data.usage?.tokens?.input_tokens || 0),
        completion_tokens: Number(data.usage?.tokens?.output_tokens || 0),
        http_status: resp.status,
      };
    }

    // OpenAI-compatible chat completions (OpenAI, OpenRouter, DeepSeek, xAI, Mistral, Together, Fireworks, Groq, Perplexity, Custom)
    const endpoint = normalizeOpenAiChatUrl(provider.base_url);
    const headers: Record<string, string> = {
      'Content-Type': 'application/json',
    };
    if (provider.api_key) {
      headers.Authorization = `Bearer ${provider.api_key}`;
    }
    if (provider.org_id) {
      headers['OpenAI-Organization'] = provider.org_id;
    }

    const isReasoningModel = /^(o1|o3|o4|gpt-5)([-.]|$)/i.test(model.trim());
    const openAiBody: Record<string, unknown> = {
      model,
      messages: [
        { role: 'system', content: systemPrompt },
        { role: 'user', content: userPrompt },
      ],
    };
    if (isReasoningModel) {
      openAiBody.max_completion_tokens = maxOut;
    } else {
      openAiBody.max_tokens = maxOut;
      openAiBody.temperature = temperature;
    }

    const resp = await fetchFn(endpoint, {
      method: 'POST',
      headers,
      body: JSON.stringify(openAiBody),
      signal: controller.signal,
    });
    if (!resp.ok) {
      const body = await resp.text().catch(() => '');
      throw new ProviderHttpError(`Provider HTTP ${resp.status}: ${sanitizeSafeError(body, provider.api_key)}`, resp.status);
    }
    const data = (await resp.json()) as {
      choices?: { message?: { content?: string; refusal?: string }; finish_reason?: string }[];
      usage?: { prompt_tokens?: number; completion_tokens?: number };
    };
    const text = data.choices?.[0]?.message?.content || '';
    if (!text.trim()) {
      const reason = data.choices?.[0]?.message?.refusal || data.choices?.[0]?.finish_reason || 'unknown';
      throw new ProviderHttpError(`AI provider returned an empty completion payload (reason: ${reason}).`, resp.status);
    }
    return {
      text: sanitizeAiResponseText(text),
      prompt_tokens: Number(data.usage?.prompt_tokens || 0),
      completion_tokens: Number(data.usage?.completion_tokens || 0),
      http_status: resp.status,
    };
  } finally {
    clearTimeout(timer);
  }
}

export async function executeAuthorizedAiAssist(
  store: PlatformSqliteStore,
  userId: string,
  req: AiAssistRequest,
  fetchFn: typeof fetch = fetch
): Promise<AiAssistResult> {
  const settings = store.getAllSettings();
  if (!settings.ai_system_enabled) {
    return {
      ok: false,
      status_code: 503,
      code: 'AI_SYSTEM_DISABLED',
      error: 'AI assistance is currently disabled globally by the platform administrator.',
    };
  }

  const ent = store.getUserEffectiveEntitlements(userId);
  if (!ent.account_active) {
    return {
      ok: false,
      status_code: 403,
      code: 'AI_PLAN_REQUIRED',
      error: 'Account is suspended.',
    };
  }

  const actionUsedMonth = store.getAiUsageCountByAction(userId, req.action);
  const preQuota = checkAiActionQuota(ent, { action: req.action, actionUsedMonth });
  if (!preQuota.allowed) {
    return {
      ok: false,
      status_code: preQuota.code === 'PLAN_UPGRADE_REQUIRED' || preQuota.code === 'ACCOUNT_SUSPENDED' ? 403 : 429,
      code: preQuota.code === 'PLAN_UPGRADE_REQUIRED' || preQuota.code === 'ACCOUNT_SUSPENDED' ? 'AI_PLAN_REQUIRED' : 'AI_QUOTA_EXCEEDED',
      error: preQuota.error || `AI request blocked on your ${ent.plan.name} plan.`,
    };
  }

  const provider = store.getActiveAiProviderServerOnly();
  if (!provider) {
    return {
      ok: false,
      status_code: 503,
      code: 'AI_NOT_CONFIGURED',
      error: 'No AI provider is currently enabled and configured by the administrator. Local static scanning remains fully available.',
    };
  }

  const providerQuota = checkAiActionQuota(ent, {
    action: req.action,
    actionUsedMonth,
    providerKey: provider.provider_key,
    modelName: provider.default_model,
  });
  if (!providerQuota.allowed) {
    return {
      ok: false,
      status_code: providerQuota.code === 'PLAN_UPGRADE_REQUIRED' ? 403 : 429,
      code: providerQuota.code === 'PLAN_UPGRADE_REQUIRED' ? 'AI_PLAN_REQUIRED' : 'AI_QUOTA_EXCEEDED',
      error: providerQuota.error || `AI provider/model not permitted on your ${ent.plan.name} plan.`,
    };
  }

  const budgets = store.getGlobalAiBudgetCounts();
  if (budgets.daily >= provider.daily_budget_requests || budgets.monthly >= provider.monthly_budget_requests) {
    return {
      ok: false,
      status_code: 429,
      code: 'AI_QUOTA_EXCEEDED',
      error: 'Platform AI safety budget ceiling reached. Try again later or ask the administrator to adjust provider limits.',
    };
  }

  const maxChars = Math.min(provider.max_input_tokens * 3, 12000);
  const { system, user } = buildPrompt(req, maxChars);
  const started = Date.now();

  try {
    const out = await invokeProviderHttp(provider, provider.default_model, system, user, fetchFn);
    const latency = Date.now() - started;
    store.logAiUsage({
      user_id: userId,
      provider_id: provider.id,
      model: provider.default_model,
      action_type: req.action,
      status: 'success',
      prompt_tokens: out.prompt_tokens,
      completion_tokens: out.completion_tokens,
      latency_ms: latency,
    });
    return {
      ok: true,
      status_code: 200,
      provider_name: provider.display_name,
      model_used: provider.default_model,
      response_markdown: out.text,
      usage: {
        prompt_tokens: out.prompt_tokens,
        completion_tokens: out.completion_tokens,
        latency_ms: latency,
      },
    };
  } catch (primaryErr: unknown) {
    if (provider.fallback_model) {
      try {
        const fallbackOut = await invokeProviderHttp(provider, provider.fallback_model, system, user, fetchFn);
        const latency = Date.now() - started;
        store.logAiUsage({
          user_id: userId,
          provider_id: provider.id,
          model: provider.fallback_model,
          action_type: req.action,
          status: 'success',
          prompt_tokens: fallbackOut.prompt_tokens,
          completion_tokens: fallbackOut.completion_tokens,
          latency_ms: latency,
        });
        return {
          ok: true,
          status_code: 200,
          provider_name: provider.display_name,
          model_used: provider.fallback_model,
          response_markdown: fallbackOut.text,
          usage: {
            prompt_tokens: fallbackOut.prompt_tokens,
            completion_tokens: fallbackOut.completion_tokens,
            latency_ms: latency,
          },
        };
      } catch {
        // Fall through to honest error return below
      }
    }

    const latency = Date.now() - started;
    const rawMsg = primaryErr instanceof Error ? primaryErr.message : 'Provider invocation failed.';
    const safeMsg = sanitizeSafeError(rawMsg, provider.api_key);
    store.logAiUsage({
      user_id: userId,
      provider_id: provider.id,
      model: provider.default_model,
      action_type: req.action,
      status: 'error',
      latency_ms: latency,
      error_message: safeMsg,
    });
    store.cms.notifyAdmins({
      category: 'ai_failure',
      severity: 'warning',
      title: `AI Request Failed: ${provider.display_name}`,
      message: safeMsg,
      metadata: { provider_id: provider.id, model: provider.default_model },
    });
    return {
      ok: false,
      status_code: 502,
      code: 'AI_PROVIDER_ERROR',
      error: `AI provider request failed honestly: ${safeMsg}`,
    };
  }
}

/**
 * Tests either a saved provider (even if currently DISABLED so admins can verify before enabling!)
 * or unsaved draft credentials passed directly by the administrator.
 */
export async function testAiProviderConnection(
  store: PlatformSqliteStore,
  providerId?: string,
  fetchFnOrDraft?:
    | typeof fetch
    | {
        provider_key?: string;
        display_name?: string;
        api_format?: AiApiFormat;
        base_url?: string;
        api_key?: string;
        org_id?: string;
        api_version?: string;
        default_model?: string;
        allow_local_endpoint?: boolean;
        timeout_ms?: number;
      },
  maybeFetchFn: typeof fetch = fetch
): Promise<AiConnectionTestResult> {
  const fetchFn = typeof fetchFnOrDraft === 'function' ? fetchFnOrDraft : maybeFetchFn;
  const draft = typeof fetchFnOrDraft === 'object' && fetchFnOrDraft !== null ? fetchFnOrDraft : undefined;

  const saved = providerId ? store.getAiProviderByIdServerOnly(providerId) : null;
  if (!saved && !draft?.base_url) {
    return {
      ok: false,
      latency_ms: 0,
      timestamp: new Date().toISOString(),
      error_category: 'not_found',
      message: 'Provider not found and no draft endpoint supplied.',
    };
  }

  const cfg: ResolvedAiProviderConfig = {
    id: saved?.id || 'draft',
    provider_key: draft?.provider_key || saved?.provider_key || 'draft',
    display_name: draft?.display_name || saved?.display_name || 'AI Provider',
    api_format: draft?.api_format || saved?.api_format || 'openai_compatible',
    base_url: draft?.base_url || saved?.base_url || '',
    api_key: draft?.api_key?.trim() ? draft.api_key.trim() : saved?.api_key || '',
    org_id: draft?.org_id ?? saved?.org_id ?? '',
    api_version: draft?.api_version ?? saved?.api_version ?? '',
    temperature: 0,
    default_model: draft?.default_model || saved?.default_model || '',
    fallback_model: saved?.fallback_model || '',
    timeout_ms: Math.min(draft?.timeout_ms ?? saved?.timeout_ms ?? 15000, 20000),
    max_input_tokens: 1000,
    max_output_tokens: 32,
    daily_budget_requests: 999999,
    monthly_budget_requests: 999999,
    allow_local_endpoint: draft?.allow_local_endpoint ?? saved?.allow_local_endpoint ?? false,
  };

  const started = Date.now();
  const timestamp = new Date().toISOString();

  try {
    const out = await invokeProviderHttp(
      cfg,
      cfg.default_model,
      'Connectivity health check.',
      'Reply with exactly: OK',
      fetchFn,
      { maxTokensOverride: cfg.api_format === 'gemini_rest' ? 256 : 64 }
    );
    const latency = Date.now() - started;

    if (saved) {
      store.recordAiProviderTestResult(saved.id, {
        ok: true,
        http_status: out.http_status,
        latency_ms: latency,
        error_message: '',
      });
      store.logAiUsage({
        user_id: 'system_test',
        provider_id: saved.id,
        model: cfg.default_model,
        action_type: 'connection_test',
        status: 'success',
        prompt_tokens: out.prompt_tokens,
        completion_tokens: out.completion_tokens,
        latency_ms: latency,
      });
    }

    return {
      ok: true,
      provider: cfg.display_name,
      model: cfg.default_model,
      http_status: out.http_status,
      latency_ms: latency,
      timestamp,
      message: `Connected to ${cfg.display_name} (${cfg.default_model}) · HTTP ${out.http_status}`,
      sample_text: out.text.slice(0, 80),
    };
  } catch (err: unknown) {
    const latency = Date.now() - started;
    const httpStatus = err instanceof ProviderHttpError ? err.status : null;
    const rawMsg = err instanceof Error ? err.message : 'Connectivity test failed.';
    const safeMsg = sanitizeSafeError(rawMsg, cfg.api_key);
    const category = classifyAiError(httpStatus, safeMsg);

    if (saved) {
      store.recordAiProviderTestResult(saved.id, {
        ok: false,
        http_status: httpStatus,
        latency_ms: latency,
        error_message: safeMsg,
      });
      store.logAiUsage({
        user_id: 'system_test',
        provider_id: saved.id,
        model: cfg.default_model,
        action_type: 'connection_test',
        status: 'error',
        latency_ms: latency,
        error_message: safeMsg,
      });
      store.cms.notifyAdmins({
        category: 'ai_failure',
        severity: 'warning',
        title: `AI Provider Test Failed: ${cfg.display_name}`,
        message: `${category}: ${safeMsg}`,
        metadata: { provider_id: saved.id, model: cfg.default_model, http_status: httpStatus },
      });
    }

    return {
      ok: false,
      provider: cfg.display_name,
      model: cfg.default_model,
      http_status: httpStatus,
      latency_ms: latency,
      timestamp,
      error_category: category,
      message: safeMsg,
    };
  }
}
