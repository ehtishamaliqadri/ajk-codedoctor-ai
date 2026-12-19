/**
 * AJK CodeDoctor AI — Priority-Aware, Fair-Scheduled Crawl Job Queue
 * Replaces fake priority selectors with real priority ordering, per-user concurrency caps,
 * round-robin fairness across users, retry backoff, and live queue position reporting.
 * Developer By: Ehtisham Ali Qadri
 * Copyright (c) 2026 AJK CodeDoctor AI. All Rights Reserved.
 */

export type JobPriority = 'high' | 'normal' | 'low';

export interface EnqueuedCrawlJob {
  job_id: string;
  user_id: string;
  website_id: string;
  priority: JobPriority;
  enqueued_at: number;
  attempts: number;
  max_retries: number;
  status: 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  last_error?: string;
  run: () => Promise<void>;
}

export interface PriorityQueueSnapshot {
  global_concurrency: number;
  per_user_concurrency: number;
  running_count: number;
  queued_count: number;
  completed_count: number;
  failed_count: number;
  queue: {
    job_id: string;
    user_id: string;
    website_id: string;
    priority: JobPriority;
    status: EnqueuedCrawlJob['status'];
    attempts: number;
    position: number;
    enqueued_at: string;
  }[];
}

const PRIORITY_WEIGHT: Record<JobPriority, number> = {
  high: 3,
  normal: 2,
  low: 1,
};

export function resolveJobPriorityForEntitlement(priorityProcessingEnabled: boolean, requested?: JobPriority): JobPriority {
  if (!priorityProcessingEnabled) {
    return requested === 'low' ? 'low' : 'normal';
  }
  if (requested === 'high' || requested === 'low' || requested === 'normal') return requested;
  return 'high';
}

export class PriorityCrawlJobQueue {
  private readonly globalConcurrency: number;
  private readonly perUserConcurrency: number;
  private pending: EnqueuedCrawlJob[] = [];
  private running = new Map<string, EnqueuedCrawlJob>();
  private completedCount = 0;
  private failedCount = 0;
  private lastServedUserId: string | null = null;
  private idleResolvers: (() => void)[] = [];

  constructor(opts: { globalConcurrency?: number; perUserConcurrency?: number } = {}) {
    this.globalConcurrency = Math.max(1, Math.min(16, opts.globalConcurrency ?? 3));
    this.perUserConcurrency = Math.max(1, Math.min(8, opts.perUserConcurrency ?? 2));
  }

  enqueue(input: {
    job_id: string;
    user_id: string;
    website_id: string;
    priority: JobPriority;
    max_retries?: number;
    run: () => Promise<void>;
  }): { position: number; priority: JobPriority; status: 'queued' | 'running' } {
    const job: EnqueuedCrawlJob = {
      job_id: input.job_id,
      user_id: input.user_id,
      website_id: input.website_id,
      priority: input.priority,
      enqueued_at: Date.now(),
      attempts: 0,
      max_retries: Math.max(0, Math.min(3, input.max_retries ?? 1)),
      status: 'queued',
      run: input.run,
    };
    this.pending.push(job);
    this.sortPending();
    this.pump();
    const isRunning = this.running.has(job.job_id);
    const idx = this.pending.findIndex((j) => j.job_id === job.job_id);
    return {
      position: isRunning ? 0 : idx + 1,
      priority: job.priority,
      status: isRunning ? 'running' : 'queued',
    };
  }

  cancel(jobId: string): boolean {
    const idx = this.pending.findIndex((j) => j.job_id === jobId);
    if (idx >= 0) {
      this.pending[idx].status = 'cancelled';
      this.pending.splice(idx, 1);
      return true;
    }
    return false;
  }

  getRunningCountForUser(userId: string): number {
    let n = 0;
    for (const j of this.running.values()) {
      if (j.user_id === userId) n += 1;
    }
    return n;
  }

  snapshot(): PriorityQueueSnapshot {
    return {
      global_concurrency: this.globalConcurrency,
      per_user_concurrency: this.perUserConcurrency,
      running_count: this.running.size,
      queued_count: this.pending.length,
      completed_count: this.completedCount,
      failed_count: this.failedCount,
      queue: [
        ...Array.from(this.running.values()).map((j) => ({
          job_id: j.job_id,
          user_id: j.user_id,
          website_id: j.website_id,
          priority: j.priority,
          status: j.status,
          attempts: j.attempts,
          position: 0,
          enqueued_at: new Date(j.enqueued_at).toISOString(),
        })),
        ...this.pending.map((j, idx) => ({
          job_id: j.job_id,
          user_id: j.user_id,
          website_id: j.website_id,
          priority: j.priority,
          status: j.status,
          attempts: j.attempts,
          position: idx + 1,
          enqueued_at: new Date(j.enqueued_at).toISOString(),
        })),
      ],
    };
  }

  waitForIdle(): Promise<void> {
    if (this.running.size === 0 && this.pending.length === 0) {
      return Promise.resolve();
    }
    return new Promise((resolve) => {
      this.idleResolvers.push(resolve);
    });
  }

  private sortPending(): void {
    this.pending.sort((a, b) => {
      const pw = PRIORITY_WEIGHT[b.priority] - PRIORITY_WEIGHT[a.priority];
      if (pw !== 0) return pw;
      return a.enqueued_at - b.enqueued_at;
    });
  }

  private pickNextRunnableIndex(): number {
    if (this.pending.length === 0) return -1;
    const highestWeight = PRIORITY_WEIGHT[this.pending[0].priority];
    // Round-robin fairness among eligible jobs sharing the highest runnable priority tier
    let fallbackIdx = -1;
    for (let i = 0; i < this.pending.length; i++) {
      const candidate = this.pending[i];
      if (this.getRunningCountForUser(candidate.user_id) >= this.perUserConcurrency) continue;
      if (fallbackIdx === -1) fallbackIdx = i;
      if (PRIORITY_WEIGHT[candidate.priority] === highestWeight && candidate.user_id !== this.lastServedUserId) {
        return i;
      }
    }
    return fallbackIdx;
  }

  private pump(): void {
    while (this.running.size < this.globalConcurrency) {
      const nextIdx = this.pickNextRunnableIndex();
      if (nextIdx < 0) break;
      const [job] = this.pending.splice(nextIdx, 1);
      job.status = 'running';
      job.attempts += 1;
      this.running.set(job.job_id, job);
      this.lastServedUserId = job.user_id;

      void (async () => {
        try {
          await job.run();
          job.status = 'completed';
          this.completedCount += 1;
        } catch (err) {
          const msg = err instanceof Error ? err.message : String(err);
          job.last_error = msg;
          if (job.attempts <= job.max_retries) {
            job.status = 'queued';
            // Re-enqueue with brief backoff without blocking worker loop
            const delayMs = 250 * job.attempts;
            setTimeout(() => {
              this.pending.push(job);
              this.sortPending();
              this.pump();
            }, delayMs);
          } else {
            job.status = 'failed';
            this.failedCount += 1;
          }
        } finally {
          this.running.delete(job.job_id);
          this.pump();
          if (this.running.size === 0 && this.pending.length === 0) {
            const resolvers = this.idleResolvers.splice(0);
            for (const r of resolvers) r();
          }
        }
      })();
    }
  }
}

export const sharedCrawlJobQueue = new PriorityCrawlJobQueue({
  globalConcurrency: Number(process.env.CRAWL_QUEUE_GLOBAL_CONCURRENCY || 3),
  perUserConcurrency: Number(process.env.CRAWL_QUEUE_PER_USER_CONCURRENCY || 2),
});
