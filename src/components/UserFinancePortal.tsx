/**
 * AJK CodeDoctor AI — User Deposit & Withdrawal Portal
 * Dynamically renders database-backed gateways, transparent exchange-rate/fee calculations,
 * sanitized rich instructions, custom form fields, attachments, wallet balance, and history.
 */

import { useEffect, useState } from 'react';
import { ArrowDownLeft, ArrowUpRight, Wallet } from 'lucide-react';
import {
  calculateFinanceAmount,
  fetchPublicFinanceGateways,
  fetchUserWallet,
  submitUserFinanceRequest,
  type FinanceCalculationBreakdown,
  type FinanceGatewayRecord,
  type FinanceRequestRecord,
  type GatewayKind,
} from '../expandedApi';

export function UserFinancePortal() {
  const [kind, setKind] = useState<GatewayKind>('deposit');
  const [gateways, setGateways] = useState<FinanceGatewayRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string>('');
  const [amountBase, setAmountBase] = useState<number>(25);
  const [breakdown, setBreakdown] = useState<FinanceCalculationBreakdown | null>(null);
  const [formData, setFormData] = useState<Record<string, string>>({});
  const [attachments, setAttachments] = useState<
    { field_key: string; file_name: string; mime_type: string; size_bytes: number; data_url: string }[]
  >([]);
  const [wallet, setWallet] = useState({ available_cents: 0, total_deposited_cents: 0, total_withdrawn_cents: 0, pending_withdrawal_cents: 0 });
  const [requests, setRequests] = useState<FinanceRequestRecord[]>([]);
  const [status, setStatus] = useState<{ msg: string; isError?: boolean } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const loadAll = async (targetKind: GatewayKind) => {
    try {
      const [gws, w] = await Promise.all([fetchPublicFinanceGateways(targetKind), fetchUserWallet()]);
      setGateways(gws);
      setWallet(w.wallet);
      setRequests(w.requests);
      if (gws.length > 0 && !gws.some((g) => g.id === selectedId)) {
        setSelectedId(gws[0].id || '');
      }
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Unable to load wallet.', isError: true });
    }
  };

  useEffect(() => {
    setFormData({});
    setAttachments([]);
    void loadAll(kind);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const selected = gateways.find((g) => g.id === selectedId) || null;

  useEffect(() => {
    if (!selected?.id || !amountBase || amountBase <= 0) {
      setBreakdown(null);
      return;
    }
    void calculateFinanceAmount(selected.id, amountBase)
      .then(setBreakdown)
      .catch(() => setBreakdown(null));
  }, [selected?.id, amountBase]);

  const handleFile = (fieldKey: string, e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setAttachments((prev) => [
          ...prev.filter((a) => a.field_key !== fieldKey),
          { field_key: fieldKey, file_name: file.name, mime_type: file.type || 'application/octet-stream', size_bytes: file.size, data_url: reader.result as string },
        ]);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected?.id) return;
    setSubmitting(true);
    setStatus(null);
    try {
      const idemKey = `req_${kind}_${selected.id}_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
      await submitUserFinanceRequest({
        request_type: kind,
        gateway_id: selected.id,
        amount_base: amountBase,
        form_data: formData,
        attachments,
        idempotency_key: idemKey,
      });
      setStatus({ msg: `${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} request submitted for admin review.` });
      setFormData({});
      setAttachments([]);
      await loadAll(kind);
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Submission failed.', isError: true });
    } finally {
      setSubmitting(false);
    }
  };

  const inputCls = 'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs';

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] text-slate-500 flex items-center gap-1"><Wallet className="w-3.5 h-3.5" /> Available Balance</div>
          <div className="text-lg font-bold tabular-nums">${(wallet.available_cents / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] text-slate-500">Total Deposited</div>
          <div className="text-lg font-bold tabular-nums">${(wallet.total_deposited_cents / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] text-slate-500">Total Withdrawn</div>
          <div className="text-lg font-bold tabular-nums">${(wallet.total_withdrawn_cents / 100).toFixed(2)}</div>
        </div>
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3">
          <div className="text-[11px] text-slate-500">Reserved Pending Withdrawals</div>
          <div className="text-lg font-bold tabular-nums">${(wallet.pending_withdrawal_cents / 100).toFixed(2)}</div>
        </div>
      </div>

      <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-800 p-1 bg-slate-100 dark:bg-slate-950 text-xs">
        <button type="button" onClick={() => setKind('deposit')} className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1 cursor-pointer ${kind === 'deposit' ? 'bg-white dark:bg-slate-800 font-semibold' : ''}`}>
          <ArrowDownLeft className="w-3.5 h-3.5" /> Deposit Funds
        </button>
        <button type="button" onClick={() => setKind('withdrawal')} className={`px-3 py-1.5 rounded-md inline-flex items-center gap-1 cursor-pointer ${kind === 'withdrawal' ? 'bg-white dark:bg-slate-800 font-semibold' : ''}`}>
          <ArrowUpRight className="w-3.5 h-3.5" /> Withdraw Funds
        </button>
      </div>

      {status && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${status.isError ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
          {status.msg}
        </div>
      )}

      {gateways.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
          No {kind} gateways are currently enabled by the administrator.
        </div>
      ) : (
        <form onSubmit={(e) => void handleSubmit(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div>
              <label className="block text-xs font-medium mb-1">Select {kind === 'deposit' ? 'Deposit' : 'Withdrawal'} Gateway</label>
              <select className={inputCls} value={selectedId} onChange={(e) => setSelectedId(e.target.value)}>
                {gateways.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.name} ({g.country} · {g.currency_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium mb-1">Amount ({selected?.base_currency || 'USD'})</label>
              <input
                type="number"
                step="0.01"
                min={selected?.min_amount ?? 1}
                max={selected?.max_amount ?? 100000}
                value={amountBase}
                onChange={(e) => setAmountBase(Number(e.target.value) || 0)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          {breakdown && (
            <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950 p-3 grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs tabular-nums">
              <div><div className="text-[10px] text-slate-500">Exchange Rate</div><div className="font-semibold">1 : {breakdown.exchange_rate} {breakdown.gateway_currency}</div></div>
              <div><div className="text-[10px] text-slate-500">Converted</div><div className="font-semibold">{breakdown.converted_amount_gateway} {breakdown.gateway_currency}</div></div>
              <div><div className="text-[10px] text-slate-500">Total Fee</div><div className="font-semibold">{breakdown.total_fee_amount_gateway} {breakdown.gateway_currency}</div></div>
              <div><div className="text-[10px] text-slate-500">{kind === 'deposit' ? 'Final Payable' : 'Final Payout'}</div><div className="font-bold text-blue-600">{breakdown.final_amount_gateway} {breakdown.gateway_currency}</div></div>
            </div>
          )}

          {selected?.instructions_html_safe && (
            <div
              className="rounded-lg border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 p-3 text-xs leading-relaxed overflow-x-auto [&_h3]:font-bold [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:p-1.5 [&_td]:border [&_td]:p-1.5 [&_a]:underline"
              dangerouslySetInnerHTML={{ __html: selected.instructions_html_safe }}
            />
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {(selected?.fields || []).filter((f) => f.is_enabled && f.field_type !== 'hidden').map((f) => {
              const currentVal = formData[f.field_key] ?? f.default_value ?? '';
              const acceptAttr = f.accepted_formats
                ? f.accepted_formats.split(',').map((ext) => `.${ext.trim().replace(/^\./, '')}`).join(',')
                : f.field_type === 'image' || f.field_type === 'screenshot'
                ? 'image/png,image/jpeg,image/webp,image/gif'
                : undefined;
              return (
                <div key={f.field_key}>
                  <label className="block text-xs font-medium mb-1">
                    {f.field_label} {f.is_required && <span className="text-red-500">*</span>}
                  </label>
                  {f.field_type === 'textarea' || f.field_type === 'message' ? (
                    <textarea
                      required={f.is_required}
                      minLength={f.min_length ?? undefined}
                      maxLength={f.max_length ?? undefined}
                      placeholder={f.placeholder}
                      value={currentVal}
                      onChange={(e) => setFormData({ ...formData, [f.field_key]: e.target.value })}
                      className={inputCls}
                      rows={3}
                    />
                  ) : f.field_type === 'select' ? (
                    <select required={f.is_required} value={currentVal} onChange={(e) => setFormData({ ...formData, [f.field_key]: e.target.value })} className={inputCls}>
                      <option value="">{f.placeholder || 'Select...'}</option>
                      {f.options.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                  ) : f.field_type === 'radio' ? (
                    <div className="flex flex-wrap gap-3 py-1.5 text-xs">
                      {f.options.map((o) => (
                        <label key={o} className="inline-flex items-center gap-1.5 cursor-pointer">
                          <input
                            type="radio"
                            name={f.field_key}
                            required={f.is_required}
                            checked={currentVal === o}
                            onChange={() => setFormData({ ...formData, [f.field_key]: o })}
                          />
                          {o}
                        </label>
                      ))}
                    </div>
                  ) : f.field_type === 'checkbox' ? (
                    <label className="inline-flex items-center gap-2 py-1.5 text-xs cursor-pointer">
                      <input
                        type="checkbox"
                        required={f.is_required}
                        checked={currentVal === 'true' || currentVal === 'yes'}
                        onChange={(e) => setFormData({ ...formData, [f.field_key]: e.target.checked ? 'yes' : '' })}
                      />
                      {f.placeholder || f.field_label}
                    </label>
                  ) : f.field_type === 'file' || f.field_type === 'image' || f.field_type === 'screenshot' ? (
                    <input
                      required={f.is_required}
                      type="file"
                      accept={acceptAttr}
                      onChange={(e) => handleFile(f.field_key, e)}
                      className={inputCls}
                    />
                  ) : (
                    <input
                      required={f.is_required}
                      type={
                        f.field_type === 'number'
                          ? 'number'
                          : f.field_type === 'email'
                          ? 'email'
                          : f.field_type === 'url'
                          ? 'url'
                          : f.field_type === 'date'
                          ? 'date'
                          : f.field_type === 'datetime'
                          ? 'datetime-local'
                          : f.field_type === 'phone'
                          ? 'tel'
                          : f.field_type === 'password'
                          ? 'password'
                          : 'text'
                      }
                      minLength={f.min_length ?? undefined}
                      maxLength={f.max_length ?? undefined}
                      min={f.field_type === 'number' && f.min_value !== null ? f.min_value : undefined}
                      max={f.field_type === 'number' && f.max_value !== null ? f.max_value : undefined}
                      placeholder={f.placeholder}
                      value={currentVal}
                      onChange={(e) => setFormData({ ...formData, [f.field_key]: e.target.value })}
                      className={inputCls}
                    />
                  )}
                  {f.help_text && <p className="text-[11px] text-slate-500 mt-0.5">{f.help_text}</p>}
                </div>
              );
            })}
          </div>

          <button type="submit" disabled={submitting} className="px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60">
            {submitting ? 'Submitting...' : `Submit ${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} Request`}
          </button>
        </form>
      )}

      <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900">
        <table className="w-full text-xs">
          <thead>
            <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500">
              <th className="p-2.5">Type</th>
              <th className="p-2.5">Gateway</th>
              <th className="p-2.5">Base</th>
              <th className="p-2.5">Final</th>
              <th className="p-2.5">Status</th>
              <th className="p-2.5">Reference</th>
            </tr>
          </thead>
          <tbody>
            {requests.map((r) => (
              <tr key={r.id} className="border-b border-slate-100 dark:border-slate-800">
                <td className="p-2.5 capitalize">{r.request_type}</td>
                <td className="p-2.5">{r.gateway_name}</td>
                <td className="p-2.5 tabular-nums">{r.requested_amount_base} {r.base_currency}</td>
                <td className="p-2.5 tabular-nums">{r.final_amount} {r.currency_code}</td>
                <td className="p-2.5 uppercase text-[10px] font-semibold">{r.status}</td>
                <td className="p-2.5 font-mono text-[11px]">{r.tx_reference || '—'}</td>
              </tr>
            ))}
            {requests.length === 0 && (
              <tr><td colSpan={6} className="p-4 text-center text-slate-400">No deposit or withdrawal requests yet.</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
