import { createHmac } from 'node:crypto';
import { clientIp, HttpError, isLocal } from './http.js';

type Kind = 'ai' | 'voice' | 'code';
type Rule = { max: number; seconds: number };

const RULES: Record<Kind, { visitor: Rule[]; everyone?: () => number }> = {
  ai: {
    visitor: [{ max: 20, seconds: 600 }, { max: 80, seconds: 86_400 }],
    everyone: () => limitFromEnv('DAILY_AI_LIMIT', 400),
  },
  voice: {
    visitor: [{ max: 3, seconds: 600 }, { max: 6, seconds: 86_400 }],
    // Gemini's free tier allows 20 live requests a day, so stop just below it.
    everyone: () => limitFromEnv('DAILY_VOICE_LIMIT', 18),
  },
  code: { visitor: [{ max: 8, seconds: 600 }] },
};

function limitFromEnv(name: string, fallback: number): number {
  const value = Number(process.env[name]);
  return Number.isInteger(value) && value > 0 ? value : fallback;
}

const memory = new Map<string, { count: number; until: number }>();
export const resetMemoryLimits = () => memory.clear();

/** Adds one to each counter and returns the new totals. */
async function countUp(keys: { key: string; seconds: number }[]): Promise<number[]> {
  const url = process.env.KV_REST_API_URL ?? process.env.UPSTASH_REDIS_REST_URL;
  const token = process.env.KV_REST_API_TOKEN ?? process.env.UPSTASH_REDIS_REST_TOKEN;

  if (!url || !token) {
    // Serverless copies do not share memory, so online this would be no limit at all.
    if (!isLocal()) throw new HttpError(503, 'not_configured');
    return keys.map(({ key, seconds }) => {
      const now = Date.now();
      const entry = memory.get(key);
      const next = entry && entry.until > now ? { ...entry, count: entry.count + 1 } : { count: 1, until: now + seconds * 1000 };
      memory.set(key, next);
      return next.count;
    });
  }

  try {
    const res = await fetch(`${url}/pipeline`, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}` },
      body: JSON.stringify(keys.flatMap(({ key, seconds }) => [['INCR', key], ['EXPIRE', key, seconds, 'NX']])),
      signal: AbortSignal.timeout(4000),
    });
    if (!res.ok) throw new Error('redis');
    const rows = (await res.json()) as { result?: number }[];
    return keys.map((_, i) => {
      const count = rows[i * 2]?.result;
      if (typeof count !== 'number') throw new Error('redis');
      return count;
    });
  } catch {
    console.error('Limit store unavailable');
    throw new HttpError(503, 'ai_unavailable');
  }
}

export async function enforceLimits(req: Request, kind: Kind): Promise<void> {
  const rules = RULES[kind];
  const day = new Date().toISOString().slice(0, 10);
  // Visitors are counted under a scrambled ID, so no IP address is stored.
  const visitor = createHmac('sha256', process.env.ACCESS_CODE ?? 'local')
    .update(`${day}:${clientIp(req)}`)
    .digest('hex')
    .slice(0, 24);

  const counts = await countUp(
    rules.visitor.map((r) => ({ key: `musef:${kind}:${r.seconds}:${visitor}`, seconds: r.seconds })),
  );
  const broken = rules.visitor.find((r, i) => counts[i]! > r.max);
  if (broken) throw new HttpError(429, 'visitor_limit', broken.seconds);

  if (rules.everyone) {
    const [total] = await countUp([{ key: `musef:${kind}:all:${day}`, seconds: 172_800 }]);
    if (total! > rules.everyone()) throw new HttpError(429, 'daily_limit', 3600);
  }
}
