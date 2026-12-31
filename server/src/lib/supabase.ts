import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import {
  REALTIME_CHANNEL_PREFIX,
  REALTIME_EVENT_NAME,
  type RealtimeSessionEvent,
} from '@quiz-platform/shared';

let cachedClient: SupabaseClient | null = null;

export const STORAGE_BUCKET = 'quiz-media';

function getSupabaseEnv(): { url: string; serviceRoleKey: string } {
  const url = (process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '').trim();
  const serviceRoleKey = (process.env.SUPABASE_SERVICE_ROLE_KEY || '').trim();

  if (!url || !serviceRoleKey) {
    throw new Error(
      'Missing Supabase credentials. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY.'
    );
  }

  return { url, serviceRoleKey };
}

export function getSupabase(): SupabaseClient {
  if (cachedClient) return cachedClient;
  const { url, serviceRoleKey } = getSupabaseEnv();
  cachedClient = createClient(url, serviceRoleKey, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedClient;
}

/**
 * Push a lightweight real-time event to all subscribers on `session:<sessionId>`
 * via Supabase Realtime's HTTP Broadcast API (stateless, Vercel Serverless safe).
 */
export async function broadcastSessionEvent(
  sessionId: string,
  event: RealtimeSessionEvent
): Promise<void> {
  if (process.env.DISABLE_REALTIME_BROADCAST === 'true') return;

  try {
    const { url, serviceRoleKey } = getSupabaseEnv();
    const res = await fetch(`${url.replace(/\/+$/, '')}/realtime/v1/api/broadcast`, {
      method: 'POST',
      headers: {
        apikey: serviceRoleKey,
        Authorization: `Bearer ${serviceRoleKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        messages: [
          {
            topic: `${REALTIME_CHANNEL_PREFIX}${sessionId}`,
            event: REALTIME_EVENT_NAME,
            payload: event,
          },
        ],
      }),
    });

    if (!res.ok) {
      const text = await res.text().catch(() => '');
      console.error(`Supabase realtime broadcast failed (${res.status}): ${text}`);
    }
  } catch (err) {
    console.error('Supabase realtime broadcast error:', err instanceof Error ? err.message : err);
  }
}
