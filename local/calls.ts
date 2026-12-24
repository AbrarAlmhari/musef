/**
 * Real phone calls for the local demo. This folder is left out of every deployment,
 * and it only works when ENABLE_REAL_CALLS=true is set in .env.local.
 * The number is fixed on the server: the browser cannot choose who is called.
 */
import { z } from 'zod';
import { isLocal, json, readJson, requireSameSite, route } from '../server/http.js';

const PHONE = /^\+[1-9]\d{7,14}$/;
const input = z.strictObject({ text: z.string().trim().min(1).max(1200), lang: z.enum(['ar', 'en']) });
let lastCall = 0;

export function escapeXml(text: string): string {
  const map: Record<string, string> = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' };
  // eslint-disable-next-line no-control-regex
  return text.replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]/g, '').replace(/[&<>"']/g, (c) => map[c]!);
}

export function twiml(text: string, lang: 'ar' | 'en'): string {
  const notice = {
    ar: 'هذه مكالمة تجريبية من مشروع طلابي. ليست حالة طوارئ حقيقية.',
    en: 'This is a test call from a student project. This is not a real emergency.',
  }[lang];
  const say = `<Say language="${lang === 'ar' ? 'arb' : 'en-US'}">`;
  return `<Response>${say}${escapeXml(notice)}</Say>${say}${escapeXml(text)}</Say></Response>`;
}

function settings() {
  const { ENABLE_REAL_CALLS, TWILIO_ACCOUNT_SID: sid, TWILIO_AUTH_TOKEN: token, TWILIO_FROM_NUMBER: from, DEMO_CALL_TO: to } = process.env;
  if (!isLocal() || ENABLE_REAL_CALLS !== 'true') return null;
  if (!sid || !token || !from || !to || !PHONE.test(from) || !PHONE.test(to)) return null;
  const auth = `Basic ${Buffer.from(`${sid}:${token}`).toString('base64')}`;
  return { url: `https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls`, auth, from, to };
}

export const callsEnabled = route(async () => json({ enabled: settings() !== null }));

export const startCall = route(async (req) => {
  requireSameSite(req);
  const config = settings();
  if (!config) return json({ error: 'calls_off' }, 403);
  const parsed = input.safeParse(await readJson(req, 5000));
  if (!parsed.success) return json({ error: 'bad_request' }, 400);
  if (Date.now() - lastCall < 60_000) return json({ error: 'visitor_limit' }, 429);
  lastCall = Date.now();

  const res = await fetch(`${config.url}.json`, {
    method: 'POST',
    headers: { authorization: config.auth },
    body: new URLSearchParams({ To: config.to, From: config.from, Twiml: twiml(parsed.data.text, parsed.data.lang) }),
    signal: AbortSignal.timeout(15_000),
  }).catch(() => null);
  if (!res?.ok) return json({ error: 'call_failed' }, 502);
  const { sid, status } = (await res.json()) as { sid: string; status: string };
  return json({ id: sid, status });
});

/** Twilio's own status, so the screen only claims what really happened. */
export const callStatus = route(async (req) => {
  const config = settings();
  const id = new URL(req.url).searchParams.get('id') ?? '';
  if (!config || !/^CA[0-9a-f]{32}$/.test(id)) return json({ error: 'bad_request' }, 400);
  const res = await fetch(`${config.url}/${id}.json`, {
    headers: { authorization: config.auth },
    signal: AbortSignal.timeout(10_000),
  }).catch(() => null);
  if (!res?.ok) return json({ error: 'call_failed' }, 502);
  return json({ status: ((await res.json()) as { status: string }).status });
});
