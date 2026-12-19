/**
 * AJK CodeDoctor AI — Admin Deposit & Withdrawal Requests Review Queue
 * Displays full exchange-rate & fee snapshots, submitted dynamic fields, attachments,
 * and atomic approve / processing / paid / reject actions with transaction references.
 */

import { useEffect, useState } from 'react';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react';
import {
  fetchAdminFinanceRequests,
  processAdminFinanceRequest,
  type FinanceRequestRecord,
  type GatewayKind,
} from '../../expandedApi';

export function AdminFinanceRequestsPanel({ kind }: { kind: GatewayKind }) {
  const [requests, setRequests] = useState<FinanceRequestRecord[]>([]);
  const [filter, setFilter] = useState('all');
  const [txRefMap, setTxRefMap] = useState<Record<string, string>>({});
  const [notesMap, setNotesMap] = useState<Record<string, string>>({});
  const [statusMsg, setStatusMsg] = useState<{ msg: string; isError?: boolean } | null>(null);

  const load = async () => {
    try {
      const list = await fetchAdminFinanceRequests(kind, filter);
      setRequests(list);
    } catch (err) {
      setStatusMsg({ msg: err instanceof Error ? err.message : 'Unable to load requests.', isError: true });
    }
  };

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind, filter]);

  const act = async (id: string, action: 'processing' | 'approve' | 'paid' | 'reject') => {
    setStatusMsg(null);
    try {
      await processAdminFinanceRequest(id, action, {
        tx_reference: txRefMap[id] || '',
        admin_notes: notesMap[id] || '',
      });
      setStatusMsg({ msg: `Request ${id} updated to "${action}".` });
      await load();
    } catch (err) {
      setStatusMsg({ msg: err instanceof Error ? err.message : 'Action failed.', isError: true });
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {kind === 'deposit' ? 'Deposit Requests' : 'Withdrawal Requests'}
          </h2>
          <p className="text-xs text-slate-500">
            Review submitted dynamic form data, snapshots of exchange rate &amp; fees, and settle atomically.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <select
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending</option>
            <option value="processing">Processing</option>
            <option value="approved">Approved</option>
            <option value="paid">Paid</option>
            <option value="rejected">Rejected</option>
          </select>
          <button
            type="button"
            onClick={() => void load()}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> Refresh
          </button>
        </div>
      </div>

      {statusMsg && (
        <div className={`rounded-lg border px-3 py-2 text-xs ${statusMsg.isError ? 'border-red-300 bg-red-50 text-red-700' : 'border-emerald-300 bg-emerald-50 text-emerald-700'}`}>
          {statusMsg.msg}
        </div>
      )}

      <div className="space-y-3">
        {requests.map((r) => (
          <div key={r.id} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-4 space-y-3 text-xs">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <div className="font-bold text-slate-900 dark:text-white">
                  {r.gateway_name} · {r.requested_amount_base} {r.base_currency} → {r.final_amount} {r.currency_code}
                </div>
                <div className="text-[11px] text-slate-500">
                  {r.user_email || r.user_id} · Rate snapshot: {r.exchange_rate_snapshot} · Fee: {r.total_fee_amount} {r.currency_code} · {new Date(r.created_at).toLocaleString()}
                </div>
              </div>
              <span className="px-2 py-0.5 rounded font-semibold uppercase text-[10px] bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200">
                {r.status}
              </span>
            </div>

            {Object.keys(r.form_data).length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2 p-2.5 rounded-lg bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-800">
                {Object.entries(r.form_data).map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <div className="text-[10px] uppercase text-slate-400">{k}</div>
                    <div className="font-mono text-[11px] break-all">{v}</div>
                  </div>
                ))}
              </div>
            )}

            {r.attachments.length > 0 && (
              <div className="flex flex-wrap gap-2">
                {r.attachments.map((att, i) => (
                  <a key={i} href={att.data_url} download={att.file_name} className="px-2 py-1 rounded border border-blue-200 text-blue-600 text-[11px] underline">
                    {att.field_label}: {att.file_name}
                  </a>
                ))}
              </div>
            )}

            {(r.status === 'pending' || r.status === 'processing') && (
              <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <input
                  placeholder="Transaction / Reference ID"
                  value={txRefMap[r.id] ?? r.tx_reference}
                  onChange={(e) => setTxRefMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  className="flex-1 min-w-[160px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                />
                <input
                  placeholder="Admin note"
                  value={notesMap[r.id] ?? r.admin_notes}
                  onChange={(e) => setNotesMap((prev) => ({ ...prev, [r.id]: e.target.value }))}
                  className="flex-1 min-w-[140px] rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2 py-1 text-xs"
                />
                <button type="button" onClick={() => void act(r.id, 'processing')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-amber-600 text-white font-medium cursor-pointer">
                  <Clock className="w-3 h-3" /> Processing
                </button>
                <button type="button" onClick={() => void act(r.id, kind === 'deposit' ? 'approve' : 'paid')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-emerald-600 text-white font-medium cursor-pointer">
                  <CheckCircle2 className="w-3 h-3" /> {kind === 'deposit' ? 'Approve & Credit' : 'Mark Paid'}
                </button>
                <button type="button" onClick={() => void act(r.id, 'reject')} className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-red-600 text-white font-medium cursor-pointer">
                  <XCircle className="w-3 h-3" /> Reject{kind === 'withdrawal' ? ' & Refund' : ''}
                </button>
              </div>
            )}
          </div>
        ))}
        {requests.length === 0 && (
          <div className="text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center">
            No {kind} requests matching "{filter}".
          </div>
        )}
      </div>
    </div>
  );
}
