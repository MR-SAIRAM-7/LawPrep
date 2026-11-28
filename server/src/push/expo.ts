/**
 * "New content" notifications through Expo's push service (works for Android builds made
 * with EAS). Tokens that Expo reports as no longer registered are switched off.
 */
import { eq, inArray } from 'drizzle-orm';

import type { Config } from '../config';
import type { Db } from '../db/client';
import { devices } from '../db/schema';

const EXPO_PUSH_URL = 'https://exp.host/--/api/v2/push/send';
export const EXPO_TOKEN_PATTERN = /^Expo(nent)?PushToken\[[A-Za-z0-9_-]{10,}\]$/;

export interface PushMessage {
  title: string;
  body: string;
  data?: Record<string, unknown>;
}

export interface PushResult {
  sent: number;
  failed: number;
  disabled: number;
  skipped?: string;
}

interface Ticket {
  status: 'ok' | 'error';
  message?: string;
  details?: { error?: string };
}

export class PushService {
  constructor(
    private readonly db: Db,
    private readonly config: Pick<Config, 'PUSH_ENABLED' | 'EXPO_ACCESS_TOKEN'>,
    private readonly fetchImpl: typeof fetch = fetch,
  ) {}

  async broadcast(message: PushMessage): Promise<PushResult> {
    if (!this.config.PUSH_ENABLED) return { sent: 0, failed: 0, disabled: 0, skipped: 'PUSH_ENABLED is off' };
    const tokens = (
      await this.db.select({ token: devices.token }).from(devices).where(eq(devices.enabled, 1))
    ).map((r) => r.token);
    if (!tokens.length) return { sent: 0, failed: 0, disabled: 0, skipped: 'no registered devices' };

    const result: PushResult = { sent: 0, failed: 0, disabled: 0 };
    const dead: string[] = [];
    for (let i = 0; i < tokens.length; i += 100) {
      const chunk = tokens.slice(i, i + 100);
      const res = await this.fetchImpl(EXPO_PUSH_URL, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          ...(this.config.EXPO_ACCESS_TOKEN
            ? { Authorization: `Bearer ${this.config.EXPO_ACCESS_TOKEN}` }
            : {}),
        },
        body: JSON.stringify(
          chunk.map((to) => ({
            to,
            title: message.title,
            body: message.body,
            data: message.data ?? {},
            sound: 'default',
            channelId: 'study',
            priority: 'default',
          })),
        ),
        signal: AbortSignal.timeout(20_000),
      });
      if (!res.ok) {
        result.failed += chunk.length;
        continue;
      }
      const tickets = ((await res.json()) as { data?: Ticket[] }).data ?? [];
      tickets.forEach((t, j) => {
        if (t.status === 'ok') result.sent += 1;
        else {
          result.failed += 1;
          if (t.details?.error === 'DeviceNotRegistered') dead.push(chunk[j]);
        }
      });
    }
    if (dead.length) {
      await this.db.update(devices).set({ enabled: 0 }).where(inArray(devices.token, dead));
      result.disabled = dead.length;
    }
    return result;
  }
}
