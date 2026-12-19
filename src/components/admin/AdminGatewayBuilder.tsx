/**
 * AJK CodeDoctor AI — Deposit & Withdrawal Gateway Builder
 * Full dynamic currency, exchange rate, fee calculator, sanitized rich instructions,
 * and Add Field / Generate Form builder with live interactive preview.
 */

import { useEffect, useRef, useState } from 'react';
import { ArrowDown, ArrowUp, Eye, Plus, Save, Trash2, Upload } from 'lucide-react';
import {
  deleteAdminFinanceGateway,
  fetchAdminFinanceGateways,
  saveAdminFinanceGateway,
  type DynamicFieldType,
  type FinanceGatewayRecord,
  type GatewayFieldRecord,
  type GatewayKind,
} from '../../expandedApi';
import { RichContentBuilder } from './RichContentBuilder';

const FIELD_TYPES: { value: DynamicFieldType; label: string }[] = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Textarea' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone Number' },
  { value: 'number', label: 'Number' },
  { value: 'url', label: 'URL' },
  { value: 'password', label: 'Password' },
  { value: 'select', label: 'Select Dropdown' },
  { value: 'radio', label: 'Radio Buttons' },
  { value: 'checkbox', label: 'Checkbox' },
  { value: 'date', label: 'Date' },
  { value: 'datetime', label: 'Date & Time' },
  { value: 'file', label: 'File Upload' },
  { value: 'image', label: 'Image Upload' },
  { value: 'screenshot', label: 'Payment Screenshot' },
  { value: 'transaction_id', label: 'Transaction ID' },
  { value: 'wallet_address', label: 'Wallet Address' },
  { value: 'reference_number', label: 'Reference Number' },
  { value: 'bank_account', label: 'Bank Account Info' },
  { value: 'country', label: 'Country' },
  { value: 'currency', label: 'Currency' },
  { value: 'message', label: 'Additional Message' },
  { value: 'hidden', label: 'Hidden Metadata Field' },
];

function emptyGateway(kind: GatewayKind): FinanceGatewayRecord {
  return {
    kind,
    name: '',
    logo_data_url: '',
    country: 'Global',
    currency_name: 'US Dollar',
    currency_code: 'USD',
    base_currency: 'USD',
    exchange_rate: 1,
    rate_direction: 'base_to_gateway',
    decimal_precision: 2,
    rate_source: 'manual',
    is_default_currency: false,
    min_amount: 5,
    max_amount: 10000,
    fee_fixed_enabled: false,
    fee_fixed_amount: 0,
    fee_percent_enabled: false,
    fee_percent_rate: 0,
    fee_direction: kind === 'withdrawal' ? 'deduct' : 'add',
    instructions_html_safe: '',
    display_order: 0,
    is_enabled: true,
    fields:
      kind === 'deposit'
        ? [
            { field_key: 'transaction_id', field_label: 'Transaction ID', field_type: 'transaction_id', placeholder: 'e.g. TXN-123456', help_text: '', default_value: '', options: [], is_required: true, min_length: 4, max_length: 120, min_value: null, max_value: null, accepted_formats: '', max_file_bytes: 5 * 1024 * 1024, display_order: 0, is_enabled: true },
            { field_key: 'payment_screenshot', field_label: 'Payment Screenshot', field_type: 'screenshot', placeholder: '', help_text: 'Upload PNG/JPG proof', default_value: '', options: [], is_required: false, min_length: null, max_length: null, min_value: null, max_value: null, accepted_formats: 'png,jpg,jpeg,webp', max_file_bytes: 5 * 1024 * 1024, display_order: 1, is_enabled: true },
          ]
        : [
            { field_key: 'account_holder', field_label: 'Account Holder Name', field_type: 'text', placeholder: 'Full legal name', help_text: '', default_value: '', options: [], is_required: true, min_length: 2, max_length: 120, min_value: null, max_value: null, accepted_formats: '', max_file_bytes: 5 * 1024 * 1024, display_order: 0, is_enabled: true },
            { field_key: 'destination_account', field_label: 'Wallet / Account Number', field_type: 'bank_account', placeholder: 'Account or wallet address', help_text: '', default_value: '', options: [], is_required: true, min_length: 5, max_length: 160, min_value: null, max_value: null, accepted_formats: '', max_file_bytes: 5 * 1024 * 1024, display_order: 1, is_enabled: true },
          ],
  };
}

function emptyField(order: number): GatewayFieldRecord {
  return {
    field_key: '',
    field_label: '',
    field_type: 'text',
    placeholder: '',
    help_text: '',
    default_value: '',
    options: [],
    is_required: false,
    min_length: null,
    max_length: null,
    min_value: null,
    max_value: null,
    accepted_formats: '',
    max_file_bytes: 5 * 1024 * 1024,
    display_order: order,
    is_enabled: true,
  };
}

export function AdminGatewayBuilder({ kind }: { kind: GatewayKind }) {
  const [gateways, setGateways] = useState<FinanceGatewayRecord[]>([]);
  const [draft, setDraft] = useState<FinanceGatewayRecord>(() => emptyGateway(kind));
  const [newField, setNewField] = useState<GatewayFieldRecord>(() => emptyField(0));
  const [newOptionsText, setNewOptionsText] = useState('');
  const [editingFieldIdx, setEditingFieldIdx] = useState<number | null>(null);
  const [showPreview, setShowPreview] = useState(false);
  const [sampleBase, setSampleBase] = useState(100);
  const [status, setStatus] = useState<{ msg: string; isError?: boolean } | null>(null);
  const [saving, setSaving] = useState(false);
  const logoRef = useRef<HTMLInputElement | null>(null);

  const reload = async () => {
    try {
      const list = await fetchAdminFinanceGateways(kind);
      setGateways(list);
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Failed to load gateways.', isError: true });
    }
  };

  useEffect(() => {
    setDraft(emptyGateway(kind));
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [kind]);

  const handleLogoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type) || file.size > 500_000) {
      setStatus({ msg: 'Logo must be a PNG/JPG/WebP/GIF under 500 KB.', isError: true });
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDraft((prev) => ({ ...prev, logo_data_url: reader.result as string }));
      }
    };
    reader.readAsDataURL(file);
  };

  const addFieldToDraft = () => {
    const label = newField.field_label.trim();
    if (!label) {
      setStatus({ msg: 'Enter a field label before adding.', isError: true });
      return;
    }
    const key =
      (newField.field_key.trim() || label)
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '') || `field_${draft.fields.length}`;
    const opts = newOptionsText
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
    setDraft((prev) => {
      const entry: GatewayFieldRecord = {
        ...newField,
        field_key: key,
        field_label: label,
        options: opts,
        display_order: editingFieldIdx !== null ? editingFieldIdx : prev.fields.length,
      };
      if (editingFieldIdx !== null && prev.fields[editingFieldIdx]) {
        const next = [...prev.fields];
        next[editingFieldIdx] = entry;
        return { ...prev, fields: next };
      }
      return { ...prev, fields: [...prev.fields, entry] };
    });
    setEditingFieldIdx(null);
    setNewField(emptyField(draft.fields.length + 1));
    setNewOptionsText('');
  };

  const moveField = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= draft.fields.length) return;
    const copy = [...draft.fields];
    const tmp = copy[idx];
    copy[idx] = copy[target];
    copy[target] = tmp;
    setDraft((prev) => ({ ...prev, fields: copy.map((f, i) => ({ ...f, display_order: i })) }));
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setStatus(null);
    try {
      const saved = await saveAdminFinanceGateway({ ...draft, kind });
      setDraft(saved);
      setStatus({ msg: `${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} gateway "${saved.name}" saved to database.` });
      await reload();
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Save failed.', isError: true });
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await deleteAdminFinanceGateway(id);
      if (draft.id === id) setDraft(emptyGateway(kind));
      setStatus({ msg: 'Gateway removed (or disabled if referenced by historical requests).' });
      await reload();
    } catch (err) {
      setStatus({ msg: err instanceof Error ? err.message : 'Delete failed.', isError: true });
    }
  };

  const rate = draft.exchange_rate > 0 ? draft.exchange_rate : 1;
  const converted = draft.rate_direction === 'gateway_to_base' ? sampleBase / rate : sampleBase * rate;
  const fixedFee = draft.fee_fixed_enabled ? draft.fee_fixed_amount : 0;
  const pctFee = draft.fee_percent_enabled ? (converted * draft.fee_percent_rate) / 100 : 0;
  const totalFee = fixedFee + pctFee;
  const finalPreview = draft.fee_direction === 'deduct' ? Math.max(0, converted - totalFee) : converted + totalFee;

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-2.5 py-1.5 text-xs text-slate-900 dark:text-slate-100';

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold text-slate-900 dark:text-white">
            {kind === 'deposit' ? 'Deposit Gateway Builder' : 'Withdrawal Gateway Builder'}
          </h2>
          <p className="text-xs text-slate-500">
            Configure custom logos, countries, currencies, exchange rates, fees, sanitized instructions, and dynamic form fields.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setDraft(emptyGateway(kind))}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
        >
          <Plus className="w-3.5 h-3.5" /> New {kind === 'deposit' ? 'Deposit' : 'Withdrawal'} Gateway
        </button>
      </div>

      {status && (
        <div
          className={`rounded-lg border px-3 py-2 text-xs ${
            status.isError
              ? 'border-red-300 bg-red-50 text-red-700 dark:bg-red-950/30 dark:text-red-300'
              : 'border-emerald-300 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
          }`}
        >
          {status.msg}
        </div>
      )}

      {/* Existing gateways list */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
        {gateways.map((g) => (
          <div
            key={g.id}
            className={`rounded-xl border p-3 bg-white dark:bg-slate-900 flex flex-col gap-2 ${
              draft.id === g.id ? 'border-blue-500 ring-1 ring-blue-500/30' : 'border-slate-200 dark:border-slate-800'
            }`}
          >
            <div className="flex items-center gap-2.5">
              {g.logo_data_url ? (
                <img src={g.logo_data_url} alt={g.name} className="w-9 h-9 rounded-lg object-contain border border-slate-200 bg-white p-0.5" />
              ) : (
                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-xs font-bold text-slate-600">
                  {g.currency_code}
                </div>
              )}
              <div className="min-w-0 flex-1">
                <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{g.name}</div>
                <div className="text-[11px] text-slate-500 truncate">
                  {g.country} · {g.currency_code} · Rate {g.exchange_rate}
                </div>
              </div>
              <span className={`text-[10px] font-semibold px-2 py-0.5 rounded ${g.is_enabled ? 'bg-emerald-100 text-emerald-700' : 'bg-slate-200 text-slate-600'}`}>
                {g.is_enabled ? 'Enabled' : 'Disabled'}
              </span>
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Range: {g.min_amount}–{g.max_amount} {g.base_currency} · Fields: {g.fields.length}
            </div>
            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setDraft(g)}
                className="flex-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
              >
                Edit
              </button>
              {g.id && (
                <button
                  type="button"
                  onClick={() => void handleDelete(g.id!)}
                  className="px-2 py-1 rounded border border-red-200 text-red-600 hover:bg-red-50 cursor-pointer"
                  title="Delete or disable"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
          </div>
        ))}
        {gateways.length === 0 && (
          <div className="col-span-full text-xs text-slate-500 border border-dashed border-slate-300 dark:border-slate-700 rounded-xl p-6 text-center">
            No {kind} gateways configured yet. Create your first gateway below (e.g. EasyPaisa PKR, JazzCash, USDT TRC20, Bank Transfer).
          </div>
        )}
      </div>

      {/* Builder form */}
      <form onSubmit={(e) => void handleSave(e)} className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-5 space-y-5">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Gateway Name *</label>
            <input className={inputCls} required value={draft.name} onChange={(e) => setDraft({ ...draft, name: e.target.value })} placeholder="e.g. EasyPaisa" />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Country</label>
            <input className={inputCls} value={draft.country} onChange={(e) => setDraft({ ...draft, country: e.target.value })} placeholder="Pakistan" />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Currency Name</label>
            <input className={inputCls} value={draft.currency_name} onChange={(e) => setDraft({ ...draft, currency_name: e.target.value })} placeholder="Pakistani Rupee" />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Currency Code</label>
            <input className={inputCls} value={draft.currency_code} onChange={(e) => setDraft({ ...draft, currency_code: e.target.value.toUpperCase() })} placeholder="PKR" />
          </div>
        </div>

        {/* Logo upload */}
        <div className="flex flex-wrap items-center gap-3 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          {draft.logo_data_url ? (
            <img src={draft.logo_data_url} alt="Gateway logo" className="w-12 h-12 rounded-lg object-contain bg-white border border-slate-200 p-1" />
          ) : (
            <div className="w-12 h-12 rounded-lg border border-dashed border-slate-300 flex items-center justify-center text-[10px] text-slate-400">Logo</div>
          )}
          <div className="flex-1 min-w-[200px] space-y-1">
            <input className={inputCls} value={draft.logo_data_url} onChange={(e) => setDraft({ ...draft, logo_data_url: e.target.value })} placeholder="Or paste https:// logo URL" />
            <div className="flex items-center gap-2">
              <button type="button" onClick={() => logoRef.current?.click()} className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-[11px] cursor-pointer">
                <Upload className="w-3 h-3" /> Upload Logo
              </button>
              <input ref={logoRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleLogoUpload} />
              <label className="inline-flex items-center gap-1.5 text-xs ml-auto cursor-pointer">
                <input type="checkbox" checked={draft.is_enabled} onChange={(e) => setDraft({ ...draft, is_enabled: e.target.checked })} /> Enabled
              </label>
              <label className="inline-flex items-center gap-1.5 text-xs cursor-pointer">
                <input type="checkbox" checked={draft.is_default_currency} onChange={(e) => setDraft({ ...draft, is_default_currency: e.target.checked })} /> Default Currency
              </label>
            </div>
          </div>
        </div>

        {/* Exchange Rate & Limits */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div>
            <label className="block text-[11px] font-medium mb-1">Base Currency</label>
            <input className={inputCls} value={draft.base_currency} onChange={(e) => setDraft({ ...draft, base_currency: e.target.value.toUpperCase() })} />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Exchange Rate</label>
            <input type="number" step="0.000001" min="0.000001" className={`${inputCls} tabular-nums`} value={draft.exchange_rate} onChange={(e) => setDraft({ ...draft, exchange_rate: Number(e.target.value) })} />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Rate Direction</label>
            <select className={inputCls} value={draft.rate_direction} onChange={(e) => setDraft({ ...draft, rate_direction: e.target.value as 'base_to_gateway' | 'gateway_to_base' })}>
              <option value="base_to_gateway">1 {draft.base_currency} = {draft.exchange_rate} {draft.currency_code}</option>
              <option value="gateway_to_base">1 {draft.currency_code} = {draft.exchange_rate} {draft.base_currency}</option>
            </select>
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Min ({draft.base_currency})</label>
            <input type="number" step="0.01" min="0" className={`${inputCls} tabular-nums`} value={draft.min_amount} onChange={(e) => setDraft({ ...draft, min_amount: Number(e.target.value) })} />
          </div>
          <div>
            <label className="block text-[11px] font-medium mb-1">Max ({draft.base_currency})</label>
            <input type="number" step="0.01" min="0" className={`${inputCls} tabular-nums`} value={draft.max_amount} onChange={(e) => setDraft({ ...draft, max_amount: Number(e.target.value) })} />
          </div>
        </div>

        {/* Fees & Live Conversion Preview */}
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <div className="space-y-2.5 text-xs">
            <div className="font-semibold">Charges &amp; Fees</div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={draft.fee_fixed_enabled} onChange={(e) => setDraft({ ...draft, fee_fixed_enabled: e.target.checked })} />
                Fixed Fee ({draft.currency_code})
              </label>
              <input type="number" step="0.01" min="0" className="w-28 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums" value={draft.fee_fixed_amount} onChange={(e) => setDraft({ ...draft, fee_fixed_amount: Number(e.target.value) })} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <label className="inline-flex items-center gap-1.5 cursor-pointer">
                <input type="checkbox" checked={draft.fee_percent_enabled} onChange={(e) => setDraft({ ...draft, fee_percent_enabled: e.target.checked })} />
                Percent Fee (%)
              </label>
              <input type="number" step="0.01" min="0" max="100" className="w-28 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums" value={draft.fee_percent_rate} onChange={(e) => setDraft({ ...draft, fee_percent_rate: Number(e.target.value) })} />
            </div>
            <div className="flex flex-wrap items-center gap-3">
              <select className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs" value={draft.fee_direction} onChange={(e) => setDraft({ ...draft, fee_direction: e.target.value as 'add' | 'deduct' })}>
                <option value="add">Add fee on top of amount</option>
                <option value="deduct">Deduct fee from payout</option>
              </select>
              <label className="inline-flex items-center gap-1.5">
                Decimals:
                <input type="number" min="0" max="8" className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums" value={draft.decimal_precision} onChange={(e) => setDraft({ ...draft, decimal_precision: Number(e.target.value) })} />
              </label>
              <label className="inline-flex items-center gap-1.5">
                Order:
                <input type="number" className="w-16 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs tabular-nums" value={draft.display_order} onChange={(e) => setDraft({ ...draft, display_order: Number(e.target.value) })} />
              </label>
            </div>
          </div>

          <div className="space-y-1.5 text-xs tabular-nums">
            <div className="flex items-center justify-between">
              <span className="font-semibold">Live Calculation Preview</span>
              <input type="number" min="1" className="w-24 rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-0.5 text-xs" value={sampleBase} onChange={(e) => setSampleBase(Number(e.target.value) || 0)} />
            </div>
            <div className="flex justify-between"><span>Base Amount:</span><span>{sampleBase.toFixed(2)} {draft.base_currency}</span></div>
            <div className="flex justify-between"><span>Converted:</span><span>{converted.toFixed(draft.decimal_precision)} {draft.currency_code}</span></div>
            <div className="flex justify-between"><span>Total Fee:</span><span>{totalFee.toFixed(draft.decimal_precision)} {draft.currency_code}</span></div>
            <div className="flex justify-between font-bold border-t border-slate-200 dark:border-slate-700 pt-1">
              <span>{kind === 'deposit' ? 'Final Payable:' : 'Final Payout:'}</span>
              <span>{finalPreview.toFixed(draft.decimal_precision)} {draft.currency_code}</span>
            </div>
          </div>
        </div>

        {/* Rich Content Instructions Builder */}
        <RichContentBuilder
          value={draft.instructions_html_safe}
          onChange={(html) => setDraft({ ...draft, instructions_html_safe: html })}
          label={`${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} Instructions & Details`}
        />

        {/* Dynamic Form Builder */}
        <div className="space-y-3 pt-3 border-t border-slate-200 dark:border-slate-800">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">Dynamic Form Builder ({draft.fields.length} fields)</h3>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-slate-300 dark:border-slate-700 text-xs cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" /> {showPreview ? 'Hide' : 'Preview'} Generated Form
            </button>
          </div>

          <div className="space-y-2 p-3 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
              <input className={inputCls} placeholder="Field Label (e.g. Sender Name)" value={newField.field_label} onChange={(e) => setNewField({ ...newField, field_label: e.target.value })} />
              <input className={inputCls} placeholder="Field Key (optional)" value={newField.field_key} onChange={(e) => setNewField({ ...newField, field_key: e.target.value })} />
              <select className={inputCls} value={newField.field_type} onChange={(e) => setNewField({ ...newField, field_type: e.target.value as DynamicFieldType })}>
                {FIELD_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <input className={inputCls} placeholder="Placeholder" value={newField.placeholder} onChange={(e) => setNewField({ ...newField, placeholder: e.target.value })} />
              <input className={inputCls} placeholder={newField.field_type === 'select' || newField.field_type === 'radio' ? 'Options (comma-separated)' : 'Accepted ext (e.g. png,jpg,pdf)'} value={newField.field_type === 'select' || newField.field_type === 'radio' ? newOptionsText : newField.accepted_formats} onChange={(e) => newField.field_type === 'select' || newField.field_type === 'radio' ? setNewOptionsText(e.target.value) : setNewField({ ...newField, accepted_formats: e.target.value })} />
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2">
              <input className={inputCls} placeholder="Help text" value={newField.help_text} onChange={(e) => setNewField({ ...newField, help_text: e.target.value })} />
              <input className={inputCls} placeholder="Default value" value={newField.default_value} onChange={(e) => setNewField({ ...newField, default_value: e.target.value })} />
              <input type="number" className={inputCls} placeholder="Min len" value={newField.min_length ?? ''} onChange={(e) => setNewField({ ...newField, min_length: e.target.value === '' ? null : Number(e.target.value) })} />
              <input type="number" className={inputCls} placeholder="Max len" value={newField.max_length ?? ''} onChange={(e) => setNewField({ ...newField, max_length: e.target.value === '' ? null : Number(e.target.value) })} />
              <input type="number" className={inputCls} placeholder="Max file MB" value={Math.round((newField.max_file_bytes || 5242880) / (1024 * 1024))} onChange={(e) => setNewField({ ...newField, max_file_bytes: Math.max(1, Number(e.target.value) || 5) * 1024 * 1024 })} />
              <div className="flex items-center gap-2">
                <label className="inline-flex items-center gap-1 text-[11px] shrink-0 cursor-pointer">
                  <input type="checkbox" checked={newField.is_required} onChange={(e) => setNewField({ ...newField, is_required: e.target.checked })} /> Req
                </label>
                <button type="button" onClick={addFieldToDraft} className="flex-1 inline-flex items-center justify-center gap-1 px-2.5 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-semibold cursor-pointer">
                  <Plus className="w-3.5 h-3.5" /> {editingFieldIdx !== null ? 'Update' : 'Add'}
                </button>
                {editingFieldIdx !== null && (
                  <button type="button" onClick={() => { setEditingFieldIdx(null); setNewField(emptyField(draft.fields.length)); setNewOptionsText(''); }} className="px-2 py-1.5 rounded border border-slate-300 text-[11px] cursor-pointer">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>

          <div className="overflow-x-auto">
            <table className="w-full text-xs border-collapse">
              <thead>
                <tr className="border-b border-slate-200 dark:border-slate-800 text-left text-[11px] text-slate-500">
                  <th className="py-1.5 pr-2">Label</th>
                  <th className="py-1.5 pr-2">Key</th>
                  <th className="py-1.5 pr-2">Type</th>
                  <th className="py-1.5 pr-2">Required</th>
                  <th className="py-1.5 pr-2">Enabled</th>
                  <th className="py-1.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {draft.fields.map((f, idx) => (
                  <tr key={`${f.field_key}_${idx}`} className="border-b border-slate-100 dark:border-slate-800">
                    <td className="py-1.5 pr-2 font-medium">{f.field_label}</td>
                    <td className="py-1.5 pr-2 font-mono text-[11px] text-slate-500">{f.field_key}</td>
                    <td className="py-1.5 pr-2">{f.field_type}</td>
                    <td className="py-1.5 pr-2">
                      <input type="checkbox" checked={f.is_required} onChange={(e) => {
                        const next = [...draft.fields];
                        next[idx] = { ...f, is_required: e.target.checked };
                        setDraft({ ...draft, fields: next });
                      }} />
                    </td>
                    <td className="py-1.5 pr-2">
                      <input type="checkbox" checked={f.is_enabled} onChange={(e) => {
                        const next = [...draft.fields];
                        next[idx] = { ...f, is_enabled: e.target.checked };
                        setDraft({ ...draft, fields: next });
                      }} />
                    </td>
                    <td className="py-1.5 text-right space-x-1 whitespace-nowrap">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingFieldIdx(idx);
                          setNewField({ ...f });
                          setNewOptionsText((f.options || []).join(', '));
                        }}
                        className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 text-[11px] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        Edit
                      </button>
                      <button type="button" onClick={() => moveField(idx, -1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><ArrowUp className="w-3 h-3" /></button>
                      <button type="button" onClick={() => moveField(idx, 1)} className="p-1 rounded hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"><ArrowDown className="w-3 h-3" /></button>
                      <button type="button" onClick={() => setDraft({ ...draft, fields: draft.fields.filter((_, i) => i !== idx) })} className="p-1 rounded text-red-600 hover:bg-red-50 cursor-pointer"><Trash2 className="w-3 h-3" /></button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {showPreview && (
            <div className="p-4 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-3">
              <div className="text-xs font-bold text-blue-800 dark:text-blue-300">Live Generated Form Preview ({draft.name || 'Untitled Gateway'})</div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {draft.fields.filter((f) => f.is_enabled && f.field_type !== 'hidden').map((f) => (
                  <div key={f.field_key}>
                    <label className="block text-[11px] font-medium mb-1">
                      {f.field_label} {f.is_required && <span className="text-red-500">*</span>}
                    </label>
                    {f.field_type === 'textarea' || f.field_type === 'message' ? (
                      <textarea disabled rows={2} placeholder={f.placeholder} className={inputCls} />
                    ) : f.field_type === 'select' ? (
                      <select disabled className={inputCls}>
                        <option>{f.placeholder || 'Select...'}</option>
                        {f.options.map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : f.field_type === 'radio' ? (
                      <div className="flex flex-wrap gap-3 text-xs">
                        {(f.options.length ? f.options : ['Option 1', 'Option 2']).map((o) => (
                          <label key={o} className="inline-flex items-center gap-1"><input disabled type="radio" /> {o}</label>
                        ))}
                      </div>
                    ) : f.field_type === 'checkbox' ? (
                      <label className="inline-flex items-center gap-2 text-xs"><input disabled type="checkbox" /> {f.placeholder || f.field_label}</label>
                    ) : f.field_type === 'file' || f.field_type === 'image' || f.field_type === 'screenshot' ? (
                      <input disabled type="file" className={inputCls} />
                    ) : (
                      <input
                        disabled
                        type={f.field_type === 'number' ? 'number' : f.field_type === 'email' ? 'email' : f.field_type === 'url' ? 'url' : f.field_type === 'date' ? 'date' : f.field_type === 'datetime' ? 'datetime-local' : f.field_type === 'phone' ? 'tel' : f.field_type === 'password' ? 'password' : 'text'}
                        placeholder={f.placeholder}
                        defaultValue={f.default_value}
                        className={inputCls}
                      />
                    )}
                    {f.help_text && <p className="text-[10px] text-slate-500 mt-0.5">{f.help_text}</p>}
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="flex justify-end pt-2">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-blue-600 text-white text-xs font-semibold cursor-pointer disabled:opacity-60"
          >
            <Save className="w-3.5 h-3.5" /> {saving ? 'Saving...' : `Save ${kind === 'deposit' ? 'Deposit' : 'Withdrawal'} Gateway`}
          </button>
        </div>
      </form>
    </div>
  );
}
