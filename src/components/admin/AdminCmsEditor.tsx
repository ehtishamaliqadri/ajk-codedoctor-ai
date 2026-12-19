/**
 * AJK CodeDoctor AI — Admin Website Pages / CMS & Developer Profile Editor
 * Manages all public/custom pages, section ordering, publish/draft status,
 * SEO metadata, version history restoration, and factual developer biography.
 */

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Eye,
  EyeOff,
  FileText,
  History,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  User,
} from 'lucide-react';
import {
  deleteAdminCmsPage,
  fetchAdminCmsPages,
  fetchAdminCmsPageVersions,
  fetchAdminDeveloperProfile,
  restoreAdminCmsPageVersion,
  saveAdminCmsPage,
  saveAdminDeveloperProfile,
} from '../../api';
import type {
  CmsPageRecord,
  CmsPageVersionRecord,
  CmsSectionBlock,
  DeveloperProfileRecord,
} from '../../types';

const SECTION_TYPES: CmsSectionBlock['section_type'][] = [
  'hero',
  'about',
  'developer',
  'features',
  'languages',
  'website_scanner',
  'ai_features',
  'desktop_software',
  'pricing',
  'how_it_works',
  'faq',
  'content',
  'cta',
];

interface AdminCmsEditorProps {
  onPreviewPath?: (path: string) => void;
  onStatus?: (msg: string, isError?: boolean) => void;
}

export function AdminCmsEditor({ onPreviewPath, onStatus }: AdminCmsEditorProps) {
  const [subTab, setSubTab] = useState<'pages' | 'developer'>('pages');
  const [pages, setPages] = useState<CmsPageRecord[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [draft, setDraft] = useState<Partial<CmsPageRecord> | null>(null);
  const [versions, setVersions] = useState<CmsPageVersionRecord[]>([]);
  const [showVersions, setShowVersions] = useState(false);
  const [saving, setSaving] = useState(false);
  const [loading, setLoading] = useState(true);

  const [devProfile, setDevProfile] = useState<DeveloperProfileRecord | null>(null);
  const [devSaving, setDevSaving] = useState(false);

  const notify = (msg: string, isError = false) => onStatus?.(msg, isError);

  const loadPages = async (keepSlug?: string) => {
    setLoading(true);
    try {
      const res = await fetchAdminCmsPages();
      setPages(res.pages);
      const target =
        (keepSlug && res.pages.find((p) => p.slug === keepSlug)) ||
        (selectedId && res.pages.find((p) => p.id === selectedId)) ||
        res.pages[0] ||
        null;
      if (target) {
        setSelectedId(target.id);
        setDraft(structuredClone(target));
      }
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load CMS pages.', true);
    } finally {
      setLoading(false);
    }
  };

  const loadDev = async () => {
    try {
      const res = await fetchAdminDeveloperProfile();
      setDevProfile(res.profile);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load developer profile.', true);
    }
  };

  useEffect(() => {
    void loadPages();
    void loadDev();
  }, []);

  const selectPage = async (page: CmsPageRecord) => {
    setSelectedId(page.id);
    setDraft(structuredClone(page));
    setShowVersions(false);
    setVersions([]);
  };

  const startNewPage = () => {
    setSelectedId(null);
    setShowVersions(false);
    setVersions([]);
    setDraft({
      slug: '',
      route_path: '/page-slug',
      title: 'New Custom Page',
      description: '',
      status: 'draft',
      seo_title: '',
      seo_description: '',
      canonical_url: '',
      og_image: '',
      banner_image: '',
      is_system: false,
      sections: [
        {
          id: `sec_${Date.now()}`,
          section_type: 'content',
          title: 'Page Overview',
          subtitle: '',
          body: 'Add page content here.',
          is_visible: true,
          sort_order: 1,
        },
      ],
    });
  };

  const handleSavePage = async () => {
    if (!draft) return;
    const slug = String(draft.slug || '').trim().toLowerCase();
    const title = String(draft.title || '').trim();
    if (!slug || !title) {
      notify('Page slug and title are required.', true);
      return;
    }
    setSaving(true);
    try {
      const saved = await saveAdminCmsPage({
        ...draft,
        slug,
        title,
        route_path: draft.route_path || `/${slug === 'home' ? '' : slug}`,
        sections: (draft.sections ?? []).map((s, idx) => ({ ...s, sort_order: idx + 1 })),
      });
      await loadPages(saved.slug);
      notify(`Saved CMS page "${saved.title}" (${saved.status}).`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save CMS page.', true);
    } finally {
      setSaving(false);
    }
  };

  const handleDeletePage = async () => {
    if (!draft?.id || draft.is_system) return;
    try {
      await deleteAdminCmsPage(draft.id);
      notify(`Deleted custom page "${draft.title}".`);
      setSelectedId(null);
      await loadPages();
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to delete page.', true);
    }
  };

  const handleOpenVersions = async () => {
    if (!draft?.id) return;
    try {
      const res = await fetchAdminCmsPageVersions(draft.id);
      setVersions(res.versions);
      setShowVersions(true);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to load version history.', true);
    }
  };

  const handleRestoreVersion = async (versionId: string) => {
    if (!draft?.id) return;
    try {
      const restored = await restoreAdminCmsPageVersion(draft.id, versionId);
      setDraft(structuredClone(restored));
      setShowVersions(false);
      await loadPages(restored.slug);
      notify(`Restored "${restored.title}" from previous snapshot.`);
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to restore version.', true);
    }
  };

  const updateSection = (idx: number, patch: Partial<CmsSectionBlock>) => {
    if (!draft) return;
    const next = [...(draft.sections ?? [])];
    next[idx] = { ...next[idx], ...patch };
    setDraft({ ...draft, sections: next });
  };

  const moveSection = (idx: number, dir: -1 | 1) => {
    if (!draft?.sections) return;
    const target = idx + dir;
    if (target < 0 || target >= draft.sections.length) return;
    const next = [...draft.sections];
    [next[idx], next[target]] = [next[target], next[idx]];
    setDraft({ ...draft, sections: next.map((s, i) => ({ ...s, sort_order: i + 1 })) });
  };

  const removeSection = (idx: number) => {
    if (!draft?.sections) return;
    setDraft({
      ...draft,
      sections: draft.sections.filter((_, i) => i !== idx).map((s, i) => ({ ...s, sort_order: i + 1 })),
    });
  };

  const addSection = () => {
    if (!draft) return;
    const next = [...(draft.sections ?? [])];
    next.push({
      id: `sec_${Date.now()}_${next.length}`,
      section_type: 'content',
      title: 'New Section',
      subtitle: '',
      body: '',
      cta_label: '',
      cta_url: '',
      items: [],
      is_visible: true,
      sort_order: next.length + 1,
    });
    setDraft({ ...draft, sections: next });
  };

  const handleUploadDevImage = (file: File | null) => {
    if (!file || !devProfile) return;
    if (!file.type.startsWith('image/') || file.size > 1.5 * 1024 * 1024) {
      notify('Select an image smaller than 1.5 MB.', true);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDevProfile({ ...devProfile, image_data_url: reader.result });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleSaveDevProfile = async () => {
    if (!devProfile) return;
    setDevSaving(true);
    try {
      const saved = await saveAdminDeveloperProfile(devProfile);
      setDevProfile(saved);
      notify('Developer profile saved and synced to public website.');
    } catch (err) {
      notify(err instanceof Error ? err.message : 'Failed to save developer profile.', true);
    } finally {
      setDevSaving(false);
    }
  };

  const inputCls =
    'w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 px-3 py-2 text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/40';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-200 dark:border-slate-800 pb-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">Website Pages &amp; CMS</h2>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Manage homepage sections, individual pages, SEO metadata, version snapshots, and the Developer Profile.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSubTab('pages')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              subTab === 'pages'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <FileText className="w-3.5 h-3.5" />
            Pages ({pages.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('developer')}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium inline-flex items-center gap-1.5 ${
              subTab === 'developer'
                ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                : 'border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            Developer Profile
          </button>
        </div>
      </div>

      {subTab === 'pages' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          <div className="lg:col-span-4 space-y-2">
            <button
              type="button"
              onClick={startNewPage}
              className="w-full px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:border-blue-500 inline-flex items-center justify-center gap-1.5"
            >
              <Plus className="w-3.5 h-3.5" />
              New Custom Page
            </button>
            <div className="border border-slate-200 dark:border-slate-800 rounded-xl divide-y divide-slate-200 dark:divide-slate-800 max-h-[620px] overflow-y-auto bg-white dark:bg-slate-900">
              {loading && <div className="p-4 text-xs text-slate-500">Loading pages...</div>}
              {!loading &&
                pages.map((p) => {
                  const active = selectedId === p.id;
                  return (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => void selectPage(p)}
                      className={`w-full text-left px-3 py-2.5 transition-colors ${
                        active ? 'bg-blue-50 dark:bg-blue-950/40' : 'hover:bg-slate-50 dark:hover:bg-slate-800/60'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.title}</span>
                        <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400 shrink-0">
                          {p.status}
                        </span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {p.route_path} · {p.sections.length} sections {p.is_system ? '· system' : '· custom'}
                      </div>
                    </button>
                  );
                })}
            </div>
          </div>

          <div className="lg:col-span-8 space-y-4">
            {draft ? (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-4 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="text-xs text-slate-500 dark:text-slate-400">
                    {draft.id ? `Editing ${draft.slug}` : 'Creating new custom page'}
                    {draft.updated_at ? ` · Updated ${new Date(draft.updated_at).toLocaleString()}` : ''}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {draft.route_path && onPreviewPath && (
                      <button
                        type="button"
                        onClick={() => onPreviewPath(draft.route_path || '/')}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1"
                      >
                        <Eye className="w-3.5 h-3.5" />
                        Preview
                      </button>
                    )}
                    {draft.id && (
                      <button
                        type="button"
                        onClick={() => void handleOpenVersions()}
                        className="px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1"
                      >
                        <History className="w-3.5 h-3.5" />
                        Versions
                      </button>
                    )}
                    {draft.id && !draft.is_system && (
                      <button
                        type="button"
                        onClick={() => void handleDeletePage()}
                        className="px-2.5 py-1.5 rounded-lg border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 text-xs inline-flex items-center gap-1"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        Delete
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSavePage()}
                      className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
                    >
                      <Save className="w-3.5 h-3.5" />
                      {saving ? 'Saving...' : 'Save Page'}
                    </button>
                  </div>
                </div>

                {showVersions && (
                  <div className="border border-amber-300 dark:border-amber-800/70 bg-amber-50/70 dark:bg-amber-950/20 rounded-lg p-3 space-y-2">
                    <div className="flex items-center justify-between text-xs font-semibold text-amber-900 dark:text-amber-200">
                      <span>Saved Version History</span>
                      <button type="button" onClick={() => setShowVersions(false)} className="underline text-[11px]">
                        Close
                      </button>
                    </div>
                    {versions.length === 0 ? (
                      <div className="text-xs text-slate-600 dark:text-slate-400">No previous snapshots recorded yet.</div>
                    ) : (
                      <div className="space-y-1.5 max-h-40 overflow-y-auto">
                        {versions.map((v) => (
                          <div key={v.id} className="flex items-center justify-between gap-2 text-xs">
                            <span className="text-slate-700 dark:text-slate-300">
                              v{v.version_number} · {v.title} · {new Date(v.created_at).toLocaleString()}
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleRestoreVersion(v.id)}
                              className="inline-flex items-center gap-1 text-blue-600 dark:text-blue-400 hover:underline shrink-0"
                            >
                              <RotateCcw className="w-3 h-3" />
                              Restore
                            </button>
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Title</label>
                    <input
                      className={inputCls}
                      value={draft.title || ''}
                      onChange={(e) => setDraft({ ...draft, title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Slug</label>
                    <input
                      className={inputCls}
                      disabled={Boolean(draft.is_system)}
                      value={draft.slug || ''}
                      onChange={(e) =>
                        setDraft({
                          ...draft,
                          slug: e.target.value.toLowerCase().replace(/[^a-z0-9-_]/g, ''),
                        })
                      }
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Route Path</label>
                    <input
                      className={inputCls}
                      disabled={Boolean(draft.is_system)}
                      value={draft.route_path || ''}
                      onChange={(e) => setDraft({ ...draft, route_path: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Status</label>
                    <select
                      className={inputCls}
                      value={draft.status || 'published'}
                      onChange={(e) => setDraft({ ...draft, status: e.target.value as 'draft' | 'published' })}
                    >
                      <option value="published">Published</option>
                      <option value="draft">Draft</option>
                    </select>
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Summary Description
                    </label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={draft.description || ''}
                      onChange={(e) => setDraft({ ...draft, description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">SEO Title</label>
                    <input
                      className={inputCls}
                      value={draft.seo_title || ''}
                      onChange={(e) => setDraft({ ...draft, seo_title: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Canonical URL</label>
                    <input
                      className={inputCls}
                      value={draft.canonical_url || ''}
                      onChange={(e) => setDraft({ ...draft, canonical_url: e.target.value })}
                    />
                  </div>
                  <div className="md:col-span-2">
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      SEO Meta Description
                    </label>
                    <textarea
                      rows={2}
                      className={inputCls}
                      value={draft.seo_description || ''}
                      onChange={(e) => setDraft({ ...draft, seo_description: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      Banner Image URL
                    </label>
                    <input
                      className={inputCls}
                      value={draft.banner_image || ''}
                      onChange={(e) => setDraft({ ...draft, banner_image: e.target.value })}
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                      OG Share Image URL
                    </label>
                    <input
                      className={inputCls}
                      value={draft.og_image || ''}
                      onChange={(e) => setDraft({ ...draft, og_image: e.target.value })}
                    />
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex items-center justify-between">
                    <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                      Page Sections ({draft.sections?.length ?? 0})
                    </h3>
                    <button
                      type="button"
                      onClick={addSection}
                      className="px-2.5 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs inline-flex items-center gap-1"
                    >
                      <Plus className="w-3.5 h-3.5" />
                      Add Section
                    </button>
                  </div>

                  <div className="space-y-3">
                    {(draft.sections ?? []).map((sec, idx) => (
                      <div
                        key={sec.id}
                        className={`border rounded-lg p-3 space-y-2 ${
                          sec.is_visible
                            ? 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-950/40'
                            : 'border-dashed border-slate-300 dark:border-slate-800 opacity-75'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2 text-xs font-mono text-slate-500">
                            <span>#{idx + 1}</span>
                            <select
                              className="rounded border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-xs"
                              value={sec.section_type}
                              onChange={(e) =>
                                updateSection(idx, {
                                  section_type: e.target.value as CmsSectionBlock['section_type'],
                                })
                              }
                            >
                              {SECTION_TYPES.map((t) => (
                                <option key={t} value={t}>
                                  {t}
                                </option>
                              ))}
                            </select>
                          </div>
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => updateSection(idx, { is_visible: !sec.is_visible })}
                              title={sec.is_visible ? 'Hide section' : 'Show section'}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 text-xs"
                            >
                              {sec.is_visible ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
                            </button>
                            <button
                              type="button"
                              disabled={idx === 0}
                              onClick={() => moveSection(idx, -1)}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                            >
                              <ArrowUp className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              disabled={idx === (draft.sections?.length ?? 1) - 1}
                              onClick={() => moveSection(idx, 1)}
                              className="p-1 rounded border border-slate-300 dark:border-slate-700 disabled:opacity-40"
                            >
                              <ArrowDown className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => removeSection(idx)}
                              className="p-1 rounded border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>

                        <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
                          <input
                            className={inputCls}
                            placeholder="Section Heading"
                            value={sec.title}
                            onChange={(e) => updateSection(idx, { title: e.target.value })}
                          />
                          <input
                            className={inputCls}
                            placeholder="Subtitle (optional)"
                            value={sec.subtitle || ''}
                            onChange={(e) => updateSection(idx, { subtitle: e.target.value })}
                          />
                          <div className="md:col-span-2">
                            <textarea
                              rows={2}
                              className={inputCls}
                              placeholder="Section body text"
                              value={sec.body || ''}
                              onChange={(e) => updateSection(idx, { body: e.target.value })}
                            />
                          </div>
                          <input
                            className={inputCls}
                            placeholder="CTA Button Label (optional)"
                            value={sec.cta_label || ''}
                            onChange={(e) => updateSection(idx, { cta_label: e.target.value })}
                          />
                          <input
                            className={inputCls}
                            placeholder="CTA URL (e.g. /pricing)"
                            value={sec.cta_url || ''}
                            onChange={(e) => updateSection(idx, { cta_url: e.target.value })}
                          />
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            ) : (
              <div className="border border-slate-200 dark:border-slate-800 rounded-xl p-6 text-xs text-slate-500">
                Select a page or create a new custom page.
              </div>
            )}
          </div>
        </div>
      )}

      {subTab === 'developer' && devProfile && (
        <div className="border border-slate-200 dark:border-slate-800 rounded-xl bg-white dark:bg-slate-900 p-5 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">Developer Attribution &amp; Biography</h3>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Displayed on the Homepage, About page, and footer. Enter factual biography details only.
              </p>
            </div>
            <button
              type="button"
              disabled={devSaving}
              onClick={() => void handleSaveDevProfile()}
              className="px-3 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              {devSaving ? 'Saving...' : 'Save Developer Profile'}
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Developer Name</label>
              <input
                className={inputCls}
                value={devProfile.name}
                onChange={(e) => setDevProfile({ ...devProfile, name: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Role / Title</label>
              <input
                className={inputCls}
                value={devProfile.role_title}
                onChange={(e) => setDevProfile({ ...devProfile, role_title: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Website URL</label>
              <input
                className={inputCls}
                placeholder="https://"
                value={devProfile.website_url}
                onChange={(e) => setDevProfile({ ...devProfile, website_url: e.target.value })}
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Profile Image (max 1.5 MB)
              </label>
              <div className="flex items-center gap-3">
                {devProfile.image_data_url && (
                  <img
                    src={devProfile.image_data_url}
                    alt={devProfile.name}
                    className="w-10 h-10 rounded-full object-cover border border-slate-300 dark:border-slate-700"
                  />
                )}
                <input
                  type="file"
                  accept="image/*"
                  className="text-xs text-slate-600 dark:text-slate-300"
                  onChange={(e) => handleUploadDevImage(e.target.files?.[0] ?? null)}
                />
                {devProfile.image_data_url && (
                  <button
                    type="button"
                    onClick={() => setDevProfile({ ...devProfile, image_data_url: '' })}
                    className="text-xs text-rose-600 hover:underline"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">Short Biography</label>
              <textarea
                rows={2}
                className={inputCls}
                value={devProfile.short_bio}
                onChange={(e) => setDevProfile({ ...devProfile, short_bio: e.target.value })}
              />
            </div>
            <div className="md:col-span-2">
              <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Detailed Biography
              </label>
              <textarea
                rows={4}
                className={inputCls}
                value={devProfile.detailed_bio}
                onChange={(e) => setDevProfile({ ...devProfile, detailed_bio: e.target.value })}
              />
            </div>
            <div className="md:col-span-2 flex items-center gap-2">
              <input
                id="dev-visible"
                type="checkbox"
                checked={devProfile.is_visible}
                onChange={(e) => setDevProfile({ ...devProfile, is_visible: e.target.checked })}
              />
              <label htmlFor="dev-visible" className="text-xs text-slate-700 dark:text-slate-300">
                Display About the Developer section on public Homepage
              </label>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
