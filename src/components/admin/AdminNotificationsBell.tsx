/**
 * AJK CodeDoctor AI — Real-Time Admin Notification Bell & Dropdown
 * Polls DB-backed admin_notifications every 20s with unread counter, mark-read, and mark-all-read.
 */

import React, { useEffect, useState } from 'react';
import { Bell, CheckCheck } from 'lucide-react';
import {
  fetchAdminNotifications,
  markAdminNotificationRead,
  markAllAdminNotificationsRead,
} from '../../api';
import type { AdminNotificationRecord } from '../../types';

export function AdminNotificationsBell() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<AdminNotificationRecord[]>([]);
  const [unread, setUnread] = useState(0);

  const load = async () => {
    try {
      const res = await fetchAdminNotifications(false);
      setItems(res.notifications);
      setUnread(res.unread_count);
    } catch {
      // Quiet retry on next poll
    }
  };

  useEffect(() => {
    void load();
    const timer = window.setInterval(() => void load(), 20_000);
    return () => window.clearInterval(timer);
  }, []);

  const handleRead = async (id: string) => {
    await markAdminNotificationRead(id);
    await load();
  };

  const handleReadAll = async () => {
    await markAllAdminNotificationsRead();
    await load();
  };

  return (
    <div className="relative">
      <button
        type="button"
        onClick={() => {
          setOpen((v) => !v);
          if (!open) void load();
        }}
        className="relative inline-flex items-center gap-1.5 px-2.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
        aria-label="Admin notifications"
      >
        <Bell className="w-4 h-4 text-slate-700 dark:text-slate-200" />
        {unread > 0 && (
          <span className="text-[11px] font-mono font-bold text-rose-600 dark:text-rose-400 tabular-nums">
            {unread}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-xl z-50 overflow-hidden">
          <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
            <span className="text-xs font-bold text-slate-900 dark:text-white">
              Admin Notifications ({unread} unread)
            </span>
            {unread > 0 && (
              <button
                type="button"
                onClick={() => void handleReadAll()}
                className="text-[11px] text-blue-600 dark:text-blue-400 hover:underline inline-flex items-center gap-1 cursor-pointer"
              >
                <CheckCheck className="w-3 h-3" />
                Mark all read
              </button>
            )}
          </div>
          <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
            {items.length === 0 ? (
              <div className="p-4 text-xs text-slate-500">No notifications recorded yet.</div>
            ) : (
              items.slice(0, 20).map((n) => (
                <button
                  key={n.id}
                  type="button"
                  onClick={() => {
                    if (!n.is_read) void handleRead(n.id);
                  }}
                  className={`w-full text-left px-3.5 py-2.5 hover:bg-slate-50 dark:hover:bg-slate-800/60 transition-colors cursor-pointer ${
                    !n.is_read ? 'bg-blue-50/50 dark:bg-blue-950/20' : ''
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="font-semibold text-slate-900 dark:text-white truncate">{n.title}</span>
                    <span className="font-mono text-slate-500 shrink-0">{n.severity}</span>
                  </div>
                  <div className="text-[11px] text-slate-600 dark:text-slate-400 mt-0.5 line-clamp-2">{n.message}</div>
                  <div className="text-[10px] text-slate-400 mt-1">
                    {n.category} · {new Date(n.created_at).toLocaleString()}
                  </div>
                </button>
              ))
            )}
          </div>
        </div>
      )}
    </div>
  );
}
