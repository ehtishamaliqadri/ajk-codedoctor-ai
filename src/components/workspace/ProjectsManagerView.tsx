/**
 * AJK CodeDoctor AI — First-Class Project Management Workspace
 * Full Create / Edit / Archive / Delete CRUD with ownership enforcement and inline confirmation.
 * Copyright (c) 2026 Ehtisham Ali Qadri. All Rights Reserved.
 */

import React, { useMemo, useState } from 'react';
import { Archive, FolderPlus, Globe, Pencil, Play, Search, Trash2, X } from 'lucide-react';
import type { EffectiveEntitlements, UserProjectRecord, WorkbenchSection } from '../../types';
import { workspaceApi } from '../../workspaceApi';

interface ProjectsManagerViewProps {
  projects: UserProjectRecord[];
  entitlements: EffectiveEntitlements | null;
  loading: boolean;
  onRefresh: () => Promise<void>;
  onNavigate: (section: WorkbenchSection, intelTab?: string) => void;
}

function fmtBytes(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  if (bytes >= 1024) return `${Math.round(bytes / 1024)} KB`;
  return `${bytes} B`;
}

export function ProjectsManagerView({
  projects,
  entitlements,
  loading,
  onRefresh,
  onNavigate,
}: ProjectsManagerViewProps) {
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'archived'>('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<UserProjectRecord | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const [name, setName] = useState('');
  const [sourceType, setSourceType] = useState('mixed');
  const [websiteUrl, setWebsiteUrl] = useState('');
  const [description, setDescription] = useState('');

  const [busy, setBusy] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const openCreate = () => {
    setEditing(null);
    setName('');
    setSourceType('mixed');
    setWebsiteUrl('');
    setDescription('');
    setErrorMsg(null);
    setShowForm(true);
  };

  const openEdit = (p: UserProjectRecord) => {
    setEditing(p);
    setName(p.name || p.project_label || '');
    setSourceType(p.source_type || 'code');
    setWebsiteUrl(p.website_url || '');
    setDescription(p.description || '');
    setErrorMsg(null);
    setShowForm(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setErrorMsg(null);
    setNotice(null);
    try {
      if (editing) {
        await workspaceApi.updateProject(editing.id, {
          name: name.trim(),
          source_type: sourceType,
          website_url: websiteUrl.trim(),
          description: description.trim(),
        });
        setNotice(`Updated project "${name.trim()}".`);
      } else {
        await workspaceApi.createProject({
          name: name.trim(),
          source_type: sourceType,
          website_url: websiteUrl.trim(),
          description: description.trim(),
        });
        setNotice(`Created project "${name.trim()}".`);
      }
      setShowForm(false);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to save project.');
    } finally {
      setBusy(false);
    }
  };

  const handleToggleArchive = async (p: UserProjectRecord) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      const next = p.status === 'archived' ? 'active' : 'archived';
      await workspaceApi.updateProject(p.id, { status: next });
      setNotice(`Project "${p.name || p.id}" moved to ${next}.`);
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to update project status.');
    } finally {
      setBusy(false);
    }
  };

  const handleDelete = async (id: string) => {
    setBusy(true);
    setErrorMsg(null);
    try {
      await workspaceApi.deleteProject(id);
      setConfirmDeleteId(null);
      setNotice('Project deleted.');
      await onRefresh();
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Unable to delete project.');
    } finally {
      setBusy(false);
    }
  };

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return projects.filter((p) => {
      const st = p.status || 'active';
      if (statusFilter !== 'all' && st !== statusFilter) return false;
      if (!q) return true;
      return (
        (p.name || '').toLowerCase().includes(q) ||
        (p.description || '').toLowerCase().includes(q) ||
        (p.website_url || '').toLowerCase().includes(q) ||
        (p.source_type || '').toLowerCase().includes(q)
      );
    });
  }, [projects, search, statusFilter]);

  const maxProjects = entitlements?.max_projects ?? -1;
  const usedProjects = entitlements?.usage.projects_count ?? projects.length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Projects
          </h1>
          <p className="text-xs text-slate-600 dark:text-slate-400 mt-1 tabular-nums">
            Organize websites, code repositories, ZIP archives, security findings, and SEO audits.
            <span className="mx-1.5" aria-hidden="true">·</span>
            Quota: {usedProjects} / {maxProjects === -1 ? 'Unlimited' : maxProjects}
          </p>
        </div>
        <button
          type="button"
          onClick={openCreate}
          className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer whitespace-nowrap shrink-0"
        >
          <FolderPlus className="w-3.5 h-3.5" /> Create Project
        </button>
      </div>

      {notice && (
        <div className="p-3 rounded-lg border border-emerald-200 dark:border-emerald-900 bg-emerald-50 dark:bg-emerald-950/30 text-xs text-emerald-800 dark:text-emerald-200">
          {notice}
        </div>
      )}
      {errorMsg && (
        <div className="p-3 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 text-xs text-red-700 dark:text-red-300">
          {errorMsg}
        </div>
      )}

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 space-y-4 text-xs"
        >
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-display text-sm font-semibold text-slate-900 dark:text-white">
              {editing ? 'Edit Project' : 'Create New Project'}
            </h2>
            <button type="button" onClick={() => setShowForm(false)} className="p-1 text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Project Name</span>
              <input
                type="text"
                required
                minLength={2}
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="e.g. Company Web Platform"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 block">
              <span className="font-medium text-slate-700 dark:text-slate-300">Project Type</span>
              <select
                value={sourceType}
                onChange={(e) => setSourceType(e.target.value)}
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              >
                <option value="mixed">Website + Code</option>
                <option value="website">Website Only</option>
                <option value="code">Source Code</option>
                <option value="zip">ZIP Archive</option>
                <option value="git">Git Repository</option>
                <option value="files">Uploaded Files</option>
              </select>
            </label>
            <label className="space-y-1 block md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Website URL (Optional)</span>
              <input
                type="url"
                value={websiteUrl}
                onChange={(e) => setWebsiteUrl(e.target.value)}
                placeholder="https://example.com"
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>
            <label className="space-y-1 block md:col-span-2">
              <span className="font-medium text-slate-700 dark:text-slate-300">Description (Optional)</span>
              <textarea
                rows={2}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Notes, target stack, or audit scope..."
                className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100"
              />
            </label>
          </div>
          <div className="flex items-center justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-4 py-2 font-medium border border-slate-300 dark:border-slate-700 rounded-lg cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={busy}
              className="px-4 py-2 font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg disabled:opacity-50 cursor-pointer"
            >
              {busy ? 'Saving…' : editing ? 'Save Changes' : 'Create Project'}
            </button>
          </div>
        </form>
      )}

      {/* Search & Status Filter */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative flex-1 min-w-[220px] max-w-md">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name, URL, or type…"
            className="w-full pl-9 pr-3 py-2 text-xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-slate-100"
          />
        </div>
        <div className="flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-lg text-xs">
          {(['all', 'active', 'archived'] as const).map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`px-3 py-1 rounded-md font-medium capitalize cursor-pointer whitespace-nowrap ${
                statusFilter === st
                  ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-400'
              }`}
            >
              {st}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2].map((i) => (
            <div key={i} className="h-36 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 animate-pulse" />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <section className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-10 text-center space-y-3">
          <h2 className="font-display text-base font-semibold text-slate-900 dark:text-white">
            No Projects Yet
          </h2>
          <p className="text-xs text-slate-600 dark:text-slate-400 max-w-md mx-auto">
            Create your first project to organize your website URLs, uploaded code files, ZIP archives, security findings, and reports.
          </p>
          <button
            type="button"
            onClick={openCreate}
            className="px-4 py-2 text-xs font-semibold text-white bg-blue-700 hover:bg-blue-800 rounded-lg cursor-pointer"
          >
            Create First Project
          </button>
        </section>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {filtered.map((p) => {
            const label = p.name || p.project_label || p.id;
            const isArchived = p.status === 'archived';
            return (
              <div
                key={p.id}
                className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-display text-base font-semibold text-slate-900 dark:text-white truncate">
                        {label}
                      </h3>
                      <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 capitalize tabular-nums">
                        {p.source_type || 'code'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {isArchived ? 'Archived' : 'Active'}
                        <span className="mx-1.5" aria-hidden="true">·</span>
                        {p.total_files ?? p.file_count ?? 0} files ({fmtBytes(p.total_bytes || 0)})
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => openEdit(p)}
                        title="Edit project"
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleToggleArchive(p)}
                        title={isArchived ? 'Restore project' : 'Archive project'}
                        className="p-1.5 rounded-md text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        <Archive className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(p.id)}
                        title="Delete project"
                        className="p-1.5 rounded-md text-slate-500 hover:text-red-600 hover:bg-red-50 dark:hover:bg-red-950/30 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {p.website_url && (
                    <div className="text-xs font-mono text-blue-700 dark:text-blue-400 truncate">
                      {p.website_url}
                    </div>
                  )}
                  {p.description && (
                    <p className="text-xs text-slate-600 dark:text-slate-400 line-clamp-2">
                      {p.description}
                    </p>
                  )}
                  {confirmDeleteId === p.id && (
                    <div className="p-2.5 rounded-lg border border-red-200 dark:border-red-900 bg-red-50 dark:bg-red-950/30 flex items-center justify-between gap-2 text-xs">
                      <span className="text-red-700 dark:text-red-300">Delete this project?</span>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="text-slate-600 dark:text-slate-300 hover:underline cursor-pointer"
                        >
                          Cancel
                        </button>
                        <button
                          type="button"
                          disabled={busy}
                          onClick={() => void handleDelete(p.id)}
                          className="px-2.5 py-1 font-semibold text-white bg-red-600 rounded cursor-pointer"
                        >
                          Confirm
                        </button>
                      </div>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                  <button
                    type="button"
                    onClick={() => onNavigate('new-scan')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 font-medium text-white bg-blue-700 hover:bg-blue-800 rounded-md cursor-pointer whitespace-nowrap"
                  >
                    <Play className="w-3 h-3" /> Code Scan
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('website-scanner')}
                    className="inline-flex items-center gap-1 px-3 py-1.5 font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    <Globe className="w-3 h-3" /> Security
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('seo-intel', 'overview')}
                    className="px-3 py-1.5 font-medium border border-slate-300 dark:border-slate-700 rounded-md hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer whitespace-nowrap"
                  >
                    SEO &amp; AI
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('reports')}
                    className="px-3 py-1.5 font-medium text-slate-600 dark:text-slate-300 hover:underline cursor-pointer whitespace-nowrap"
                  >
                    Reports
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
