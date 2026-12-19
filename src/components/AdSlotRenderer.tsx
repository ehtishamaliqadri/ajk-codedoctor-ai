/**
 * AJK CodeDoctor AI — Subscription-Aware Responsive Advertisement Slot Renderer
 * Only renders ads for eligible free-plan users on approved public/dashboard placements.
 * Paid subscribers and the independent admin dashboard NEVER display platform ads.
 */

import { useEffect, useState } from 'react';
import { ExternalLink } from 'lucide-react';
import { fetchActiveAds, type AdCampaignRecord } from '../expandedApi';

interface AdSlotRendererProps {
  surface: 'public' | 'dashboard' | 'admin';
  placement: AdCampaignRecord['placement'];
  viewerKey?: string;
  className?: string;
}

export function AdSlotRenderer({ surface, placement, viewerKey = '', className = '' }: AdSlotRendererProps) {
  const [ads, setAds] = useState<AdCampaignRecord[]>([]);

  useEffect(() => {
    if (surface === 'admin') {
      setAds([]);
      return;
    }
    let mounted = true;
    void fetchActiveAds(surface, placement)
      .then((res) => {
        if (!mounted) return;
        setAds(res.eligible ? res.ads : []);
      })
      .catch(() => {
        if (mounted) setAds([]);
      });
    return () => {
      mounted = false;
    };
  }, [surface, placement, viewerKey]);

  if (surface === 'admin' || ads.length === 0) return null;

  return (
    <div className={`w-full max-w-full overflow-hidden space-y-2 ${className}`}>
      {ads.map((ad) => {
        const deviceCls =
          ad.device_visibility === 'desktop'
            ? 'hidden md:block'
            : ad.device_visibility === 'mobile'
            ? 'block md:hidden'
            : 'block';

        if (ad.provider_type === 'adsense') {
          return (
            <div
              key={ad.id}
              className={`${deviceCls} rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/60 px-3 py-2 text-[11px] text-slate-500`}
            >
              <div className="uppercase tracking-wider text-[10px] font-semibold mb-1">Advertisement</div>
              <div className="truncate">
                Google AdSense slot {ad.adsense_slot_id || 'pending'} ({ad.provider_client_id || 'unconfigured'})
              </div>
            </div>
          );
        }

        return (
          <div
            key={ad.id}
            className={`${deviceCls} flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 p-3 shadow-xs`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              {ad.image_data_url && (
                <img
                  src={ad.image_data_url}
                  alt={ad.headline || ad.name}
                  className="w-12 h-12 rounded-lg object-cover shrink-0 border border-slate-200 dark:border-slate-700"
                />
              )}
              <div className="min-w-0">
                <div className="text-[10px] uppercase tracking-wider font-semibold text-slate-400">Sponsored · Free Plan</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">{ad.headline || ad.name}</div>
                {ad.body_text && (
                  <p className="text-[11px] text-slate-600 dark:text-slate-400 line-clamp-2">{ad.body_text}</p>
                )}
              </div>
            </div>
            {ad.cta_url && ad.cta_label && (
              <a
                href={ad.cta_url}
                target={ad.cta_url.startsWith('http') ? '_blank' : undefined}
                rel={ad.cta_url.startsWith('http') ? 'noopener noreferrer' : undefined}
                className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-semibold shrink-0"
              >
                {ad.cta_label}
                {ad.cta_url.startsWith('http') && <ExternalLink className="w-3 h-3" />}
              </a>
            )}
          </div>
        );
      })}
    </div>
  );
}
