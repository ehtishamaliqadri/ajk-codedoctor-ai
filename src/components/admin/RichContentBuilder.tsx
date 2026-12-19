/**
 * AJK CodeDoctor AI — Visual Rich Content Builder (Safe HTML)
 * Provides visual toolbar formatting, headings, lists, tables, links, image upload,
 * highlight/warning callout blocks, live sanitized preview, and HTML editing mode.
 */

import { useRef, useState } from 'react';
import {
  AlignCenter,
  AlignLeft,
  AlignRight,
  AlertTriangle,
  Bold,
  Code2,
  Eye,
  Heading2,
  Highlighter,
  Image as ImageIcon,
  Info,
  Italic,
  Link as LinkIcon,
  List,
  ListOrdered,
  Table,
  Underline,
} from 'lucide-react';
import { sanitizeAdminHtmlPreview } from '../../expandedApi';

interface RichContentBuilderProps {
  value: string;
  onChange: (html: string) => void;
  label?: string;
}

export function RichContentBuilder({ value, onChange, label = 'Payment Instructions & Details' }: RichContentBuilderProps) {
  const [mode, setMode] = useState<'visual' | 'html' | 'preview'>('visual');
  const [sanitizedPreview, setSanitizedPreview] = useState('');
  const [textColor, setTextColor] = useState('#1e293b');
  const [bgColor, setBgColor] = useState('#fef08a');
  const [imgWidth, setImgWidth] = useState('320px');
  const [previewErr, setPreviewErr] = useState('');
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const insertSnippet = (before: string, after = '', placeholder = 'text') => {
    const el = textareaRef.current;
    if (!el) {
      onChange(`${value}${before}${placeholder}${after}`);
      return;
    }
    const start = el.selectionStart ?? value.length;
    const end = el.selectionEnd ?? value.length;
    const selected = value.slice(start, end) || placeholder;
    const next = `${value.slice(0, start)}${before}${selected}${after}${value.slice(end)}`;
    onChange(next);
    setTimeout(() => {
      el.focus();
      el.setSelectionRange(start + before.length, start + before.length + selected.length);
    }, 0);
  };

  const handleImageUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!/^image\/(png|jpeg|jpg|webp|gif)$/i.test(file.type)) return;
    if (file.size > 1_000_000) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        const safeW = /^\d{1,4}(px|%)$/.test(imgWidth.trim()) ? imgWidth.trim() : '320px';
        insertSnippet(`<img src="${reader.result}" alt="${file.name.replace(/"/g, '')}" style="max-width:${safeW};width:${safeW}" />`, '', '');
      }
    };
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const openPreview = async () => {
    setMode('preview');
    setPreviewErr('');
    try {
      const safe = await sanitizeAdminHtmlPreview(value);
      setSanitizedPreview(safe);
    } catch (err) {
      setSanitizedPreview('');
      setPreviewErr(err instanceof Error ? err.message : 'Unable to generate server-sanitized preview.');
    }
  };

  const btnCls =
    'p-1.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 cursor-pointer';

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label className="text-xs font-semibold text-slate-800 dark:text-slate-200">{label}</label>
        <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 p-0.5 bg-slate-100 dark:bg-slate-950 text-[11px]">
          <button
            type="button"
            onClick={() => setMode('visual')}
            className={`px-2 py-1 rounded cursor-pointer ${mode === 'visual' ? 'bg-white dark:bg-slate-800 font-semibold' : ''}`}
          >
            Visual Builder
          </button>
          <button
            type="button"
            onClick={() => setMode('html')}
            className={`px-2 py-1 rounded cursor-pointer inline-flex items-center gap-1 ${mode === 'html' ? 'bg-white dark:bg-slate-800 font-semibold' : ''}`}
          >
            <Code2 className="w-3 h-3" /> HTML
          </button>
          <button
            type="button"
            onClick={() => void openPreview()}
            className={`px-2 py-1 rounded cursor-pointer inline-flex items-center gap-1 ${mode === 'preview' ? 'bg-white dark:bg-slate-800 font-semibold' : ''}`}
          >
            <Eye className="w-3 h-3" /> Sanitized Preview
          </button>
        </div>
      </div>

      {mode !== 'preview' && (
        <div className="flex flex-wrap items-center gap-1 p-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950">
          <button type="button" title="Heading 1" className={`${btnCls} text-[10px] font-bold px-2`} onClick={() => insertSnippet('<h1>', '</h1>', 'Payment Guide')}>H1</button>
          <button type="button" title="Heading 2" className={btnCls} onClick={() => insertSnippet('<h2>', '</h2>', 'Account Details')}><Heading2 className="w-3.5 h-3.5" /></button>
          <button type="button" title="Heading 3" className={`${btnCls} text-[10px] font-bold px-2`} onClick={() => insertSnippet('<h3>', '</h3>', 'Step Title')}>H3</button>
          <button type="button" title="Paragraph" className={`${btnCls} text-[10px] font-bold px-2`} onClick={() => insertSnippet('<p>', '</p>', 'Enter details here')}>P</button>
          <button type="button" title="Bold" className={btnCls} onClick={() => insertSnippet('<strong>', '</strong>', 'Bold text')}><Bold className="w-3.5 h-3.5" /></button>
          <button type="button" title="Italic" className={btnCls} onClick={() => insertSnippet('<em>', '</em>', 'Italic text')}><Italic className="w-3.5 h-3.5" /></button>
          <button type="button" title="Underline" className={btnCls} onClick={() => insertSnippet('<u>', '</u>', 'Underlined')}><Underline className="w-3.5 h-3.5" /></button>
          <label className="inline-flex items-center gap-1 px-1 text-[10px] border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" title="Text Color">
            <span>A</span>
            <input type="color" value={textColor} onChange={(e) => setTextColor(e.target.value)} className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer" />
            <button type="button" className="font-semibold text-blue-600 cursor-pointer" onClick={() => insertSnippet(`<span style="color:${textColor}">`, '</span>', 'Colored text')}>Apply</button>
          </label>
          <label className="inline-flex items-center gap-1 px-1 text-[10px] border border-slate-200 dark:border-slate-700 rounded bg-white dark:bg-slate-900" title="Highlight Color">
            <Highlighter className="w-3 h-3" />
            <input type="color" value={bgColor} onChange={(e) => setBgColor(e.target.value)} className="w-4 h-4 p-0 border-0 bg-transparent cursor-pointer" />
            <button type="button" className="font-semibold text-blue-600 cursor-pointer" onClick={() => insertSnippet(`<mark style="background-color:${bgColor}">`, '</mark>', 'Highlighted')}>Apply</button>
          </label>
          <button type="button" title="Align Left" className={btnCls} onClick={() => insertSnippet('<p style="text-align:left">', '</p>', 'Paragraph')}><AlignLeft className="w-3.5 h-3.5" /></button>
          <button type="button" title="Align Center" className={btnCls} onClick={() => insertSnippet('<p style="text-align:center">', '</p>', 'Centered')}><AlignCenter className="w-3.5 h-3.5" /></button>
          <button type="button" title="Align Right" className={btnCls} onClick={() => insertSnippet('<p style="text-align:right">', '</p>', 'Right aligned')}><AlignRight className="w-3.5 h-3.5" /></button>
          <button type="button" title="Bullet List" className={btnCls} onClick={() => insertSnippet('<ul>\n  <li>', '</li>\n  <li>Step 2</li>\n</ul>', 'Step 1')}><List className="w-3.5 h-3.5" /></button>
          <button type="button" title="Numbered List" className={btnCls} onClick={() => insertSnippet('<ol>\n  <li>', '</li>\n  <li>Confirm reference ID</li>\n</ol>', 'Send payment')}><ListOrdered className="w-3.5 h-3.5" /></button>
          <button type="button" title="Link" className={btnCls} onClick={() => insertSnippet('<a href="https://">', '</a>', 'Official Guide')}><LinkIcon className="w-3.5 h-3.5" /></button>
          <button type="button" title="Insert Table" className={btnCls} onClick={() => insertSnippet('<table><thead><tr><th>Field</th><th>Value</th></tr></thead><tbody><tr><td>Receiver</td><td>', '</td></tr><tr><td>Account / Wallet</td><td>Enter account number</td></tr></tbody></table>', 'Account Holder Name')}><Table className="w-3.5 h-3.5" /></button>
          <button type="button" title="Info Box" className={btnCls} onClick={() => insertSnippet('<div class="p-3 rounded border border-blue-200 bg-blue-50">', '</div>', 'Please include your registered email or reference ID.')}><Info className="w-3.5 h-3.5" /></button>
          <button type="button" title="Warning Box" className={btnCls} onClick={() => insertSnippet('<div class="p-3 rounded border border-amber-300 bg-amber-50">', '</div>', 'Warning: Send only using the exact network and currency listed above.')}><AlertTriangle className="w-3.5 h-3.5" /></button>
          <div className="inline-flex items-center gap-1 pl-1">
            <select
              value={imgWidth}
              onChange={(e) => setImgWidth(e.target.value)}
              title="Inserted image width"
              className="rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-1 text-[10px]"
            >
              <option value="160px">160px</option>
              <option value="320px">320px</option>
              <option value="480px">480px</option>
              <option value="100%">100%</option>
            </select>
            <button type="button" title="Upload Image" className={btnCls} onClick={() => fileRef.current?.click()}><ImageIcon className="w-3.5 h-3.5" /></button>
          </div>
          <input ref={fileRef} type="file" accept="image/png,image/jpeg,image/webp,image/gif" className="hidden" onChange={handleImageUpload} />
        </div>
      )}

      {mode === 'preview' ? (
        previewErr ? (
          <div className="rounded-lg border border-red-300 bg-red-50 text-red-700 p-3 text-xs">
            {previewErr}
          </div>
        ) : (
          <div
            className="min-h-[140px] rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-950 p-4 text-xs leading-relaxed text-slate-800 dark:text-slate-200 overflow-x-auto [&_h1]:text-lg [&_h1]:font-bold [&_h1]:mb-2 [&_h2]:text-base [&_h2]:font-bold [&_h2]:mb-1.5 [&_h3]:text-sm [&_h3]:font-bold [&_h3]:mb-1 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_table]:w-full [&_table]:border-collapse [&_th]:border [&_th]:border-slate-300 [&_th]:p-1.5 [&_td]:border [&_td]:border-slate-300 [&_td]:p-1.5 [&_a]:text-blue-600 [&_a]:underline [&_mark]:px-1"
            dangerouslySetInnerHTML={{ __html: sanitizedPreview || '<p class="text-slate-400">No instructions entered yet.</p>' }}
          />
        )
      ) : (
        <textarea
          ref={textareaRef}
          rows={7}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Add receiver name, account/wallet number, network info, rules, and confirmation instructions..."
          className={`w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 p-3 text-xs text-slate-900 dark:text-slate-100 ${mode === 'html' ? 'font-mono' : ''}`}
        />
      )}
      <p className="text-[11px] text-slate-500">
        HTML is sanitized on the server on save (scripts, iframes, embeds, entity-encoded URL bypasses, and inline event handlers are stripped automatically).
      </p>
    </div>
  );
}
