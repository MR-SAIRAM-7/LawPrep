/**
 * "Report a problem" on a question. Reports go to the backend (admin page → Reports); when
 * the phone is offline they wait in local storage and are sent with the next sync.
 */
import Constants from 'expo-constants';
import Storage from 'expo-sqlite/kv-store';

import { isSyncConfigured } from '@/config/env';

import { api } from './remote/api';

export const REPORT_REASONS = ['wrong_answer', 'typo', 'unclear', 'outdated', 'telugu', 'other'] as const;
export type ReportReason = (typeof REPORT_REASONS)[number];

export const REPORT_REASON_LABELS: Record<ReportReason, string> = {
  wrong_answer: 'Wrong answer key',
  typo: 'Typo',
  unclear: 'Unclear question',
  outdated: 'Outdated (law or facts changed)',
  telugu: 'Telugu translation',
  other: 'Something else',
};

interface PendingReport {
  questionId: string;
  reason: ReportReason;
  note?: string;
  appVersion?: string;
}

const KEY = 'lawprep.pendingReports';
const MAX_QUEUE = 50;

function readQueue(): PendingReport[] {
  try {
    return JSON.parse(Storage.getItemSync(KEY) ?? '[]') as PendingReport[];
  } catch {
    return [];
  }
}

const writeQueue = (items: PendingReport[]) =>
  Storage.setItemSync(KEY, JSON.stringify(items.slice(-MAX_QUEUE)));

export const reportService = {
  /** Sends a report now, or queues it. Resolves to `sent` or `queued`. */
  async submit(questionId: string, reason: ReportReason, note?: string): Promise<'sent' | 'queued'> {
    const report: PendingReport = {
      questionId,
      reason,
      note: note?.trim().slice(0, 500) || undefined,
      appVersion: Constants.expoConfig?.version,
    };
    if (isSyncConfigured()) {
      try {
        await api.report(report);
        return 'sent';
      } catch {
        // fall through to the queue
      }
    }
    writeQueue([...readQueue(), report]);
    return 'queued';
  },

  pendingCount: () => readQueue().length,

  async flush(): Promise<number> {
    if (!isSyncConfigured()) return 0;
    const queue = readQueue();
    let sent = 0;
    const left: PendingReport[] = [];
    for (const r of queue) {
      try {
        await api.report(r);
        sent += 1;
      } catch {
        left.push(r);
      }
    }
    writeQueue(left);
    return sent;
  },
};
