import { beforeEach, describe, expect, it, vi } from 'vitest';

const generateContent = vi.fn();
const createToken = vi.fn();
vi.mock('@google/genai', async (original) => ({
  ...(await original<typeof import('@google/genai')>()),
  GoogleGenAI: class {
    models = { generateContent };
    authTokens = { create: createToken };
  },
}));

import { ApiError } from '@google/genai';
import { BACKUP_MODEL, resetModelChoice, TEXT_MODEL } from '../server/gemini';
import { resetMemoryLimits } from '../server/limits';
import * as routes from '../server/routes';

const SITE = 'https://musef.test';
const JPEG = '/9j/' + 'A'.repeat(200);
const photo = {
  photo_is_usable: true, title: 'Small cut', what_is_visible: 'A small cut', urgency: 'home_care',
  urgency_reason: 'It looks shallow', bleeding: 'light', steps: ['Wash it'], supplies: ['Water'], get_help_if: ['It keeps bleeding'],
};

function post(path: string, body: unknown, headers: Record<string, string> = {}) {
  return new Request(`${SITE}${path}`, {
    method: 'POST',
    headers: { host: 'musef.test', origin: SITE, 'content-type': 'application/json', 'x-real-ip': '1.1.1.1', ...headers },
    body: typeof body === 'string' ? body : JSON.stringify(body),
  });
}
const answer = (value: unknown) => generateContent.mockResolvedValue({ text: typeof value === 'string' ? value : JSON.stringify(value) });
const result = async (res: Response) => ({ status: res.status, body: await res.json() });
const chatBody = { messages: [{ role: 'user', text: 'I cut my finger' }], lang: 'en' };
const analyzeBody = { image: JPEG, note: '', awake: 'unknown', breathing: 'unknown', lang: 'en' };

beforeEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.stubEnv('MUSEF_LOCAL', '1');
  vi.stubEnv('VERCEL', '');
  vi.stubEnv('ACCESS_CODE', '');
  vi.stubEnv('GEMINI_API_KEY', 'test-only');
  for (const name of ['KV_REST_API_URL', 'KV_REST_API_TOKEN', 'UPSTASH_REDIS_REST_URL', 'UPSTASH_REDIS_REST_TOKEN', 'DAILY_AI_LIMIT', 'DAILY_VOICE_LIMIT']) vi.stubEnv(name, '');
  resetMemoryLimits();
  resetModelChoice();
  generateContent.mockReset();
  createToken.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('who may use the API', () => {
  it('refuses other sites and requests with no origin', async () => {
    expect((await routes.chat(post('/api/chat', chatBody, { origin: 'https://evil.test' }))).status).toBe(403);
    const none = post('/api/chat', chatBody);
    none.headers.delete('origin');
    expect((await routes.chat(none)).status).toBe(403);
    expect(generateContent).not.toHaveBeenCalled();
  });

  it('needs the access code, and rejects a wrong code or a forged cookie', async () => {
    vi.stubEnv('ACCESS_CODE', 'correct-horse');
    expect((await result(await routes.chat(post('/api/chat', chatBody)))).body.error).toBe('access_needed');
    expect((await routes.enterCode(post('/api/access', { code: 'nope' }))).status).toBe(401);
    const forged = post('/api/chat', chatBody, { cookie: `musef_access=${Date.now() + 1e6}.${'0'.repeat(64)}` });
    expect((await routes.chat(forged)).status).toBe(401);

    const ok = await routes.enterCode(post('/api/access', { code: 'correct-horse' }));
    const cookie = ok.headers.get('set-cookie')!;
    expect(cookie).toContain('HttpOnly');
    answer({ reply: 'Wash it', urgency: 'home_care' });
    expect((await routes.chat(post('/api/chat', chatBody, { cookie: cookie.split(';')[0]! }))).status).toBe(200);
  });

  it('limits guesses of the access code', async () => {
    vi.stubEnv('ACCESS_CODE', 'correct-horse');
    for (let i = 0; i < 8; i++) await routes.enterCode(post('/api/access', { code: 'x' }));
    expect((await routes.enterCode(post('/api/access', { code: 'correct-horse' }))).status).toBe(429);
  });

  it('stays closed online when the code or the limit store is missing', async () => {
    vi.stubEnv('MUSEF_LOCAL', '');
    expect((await result(await routes.chat(post('/api/chat', chatBody)))).body.error).toBe('not_configured');
    vi.stubEnv('ACCESS_CODE', 'correct-horse');
    expect((await result(await routes.enterCode(post('/api/access', { code: 'correct-horse' })))).body.error).toBe('not_configured');
  });
});

describe('input checks', () => {
  it.each([
    ['not a JPEG', { ...analyzeBody, image: 'iVBOR' + 'A'.repeat(200) }],
    ['unknown field', { ...analyzeBody, extra: 1 }],
    ['wrong language', { ...analyzeBody, lang: 'fr' }],
    ['condition left out', { ...analyzeBody, awake: undefined }],
  ])('refuses a photo request: %s', async (_name, body) => {
    expect((await routes.analyze(post('/api/analyze', body))).status).toBe(400);
  });

  it('refuses oversized photos, even without an honest content-length', async () => {
    const big = { ...analyzeBody, image: '/9j/' + 'A'.repeat(3_100_000) };
    expect((await routes.analyze(post('/api/analyze', big))).status).toBe(413);
    expect((await routes.analyze(post('/api/analyze', big, { 'content-length': '10' }))).status).toBe(413);
  });

  it('refuses broken JSON, empty chats and chats that do not end with the user', async () => {
    expect((await routes.chat(post('/api/chat', '{oops'))).status).toBe(400);
    expect((await routes.chat(post('/api/chat', { messages: [], lang: 'en' }))).status).toBe(400);
    expect((await routes.chat(post('/api/chat', { messages: [{ role: 'ai', text: 'hi' }], lang: 'en' }))).status).toBe(400);
    expect(generateContent).not.toHaveBeenCalled();
  });
});

describe('limits', () => {
  it('stops one visitor without stopping others', async () => {
    generateContent.mockResolvedValue({ text: JSON.stringify({ reply: 'ok', urgency: 'asking' }) });
    for (let i = 0; i < 20; i++) expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(200);
    const blocked = await routes.chat(post('/api/chat', chatBody));
    expect(blocked.headers.get('retry-after')).toBe('600');
    expect((await result(blocked)).body.error).toBe('visitor_limit');
    expect((await routes.chat(post('/api/chat', chatBody, { 'x-real-ip': '2.2.2.2' }))).status).toBe(200);
  });

  it('stops everyone at the daily voice limit', async () => {
    vi.stubEnv('DAILY_VOICE_LIMIT', '2');
    createToken.mockResolvedValue({ name: 'auth_tokens/x' });
    for (const ip of ['1', '2']) expect((await routes.voiceToken(post('/api/voice-token', { lang: 'ar' }, { 'x-real-ip': ip }))).status).toBe(200);
    const third = await routes.voiceToken(post('/api/voice-token', { lang: 'ar' }, { 'x-real-ip': '3' }));
    expect((await result(third)).body.error).toBe('daily_limit');
    expect(createToken).toHaveBeenCalledTimes(2);
  });

  it('uses Redis online, without sending the IP address, and closes if Redis fails', async () => {
    vi.stubEnv('KV_REST_API_URL', 'https://redis.test');
    vi.stubEnv('KV_REST_API_TOKEN', 't');
    const redis = vi.fn(async (_url: string, init: RequestInit) =>
      new Response(JSON.stringify((JSON.parse(init.body as string) as unknown[]).map(() => ({ result: 1 })))));
    vi.stubGlobal('fetch', redis);
    answer({ reply: 'ok', urgency: 'asking' });
    expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(200);
    expect(redis).toHaveBeenCalled();
    expect(JSON.stringify(redis.mock.calls)).not.toContain('1.1.1.1');

    vi.stubGlobal('fetch', async () => new Response('down', { status: 500 }));
    expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(503);
  });
});

describe('honest AI answers', () => {
  it.each([
    ['network error', () => generateContent.mockRejectedValue(new Error('secret detail')), 502, 'ai_unavailable'],
    ['Google limit', () => generateContent.mockRejectedValue(new ApiError({ status: 429, message: 'secret detail' })), 503, 'ai_busy'],
    ['empty answer', () => answer(''), 502, 'ai_unavailable'],
    ['cut-off answer', () => answer('{"title":"Sm'), 502, 'ai_unavailable'],
    ['missing fields', () => answer({ title: 'Cut' }), 502, 'ai_unavailable'],
    ['invented urgency', () => answer({ ...photo, urgency: 'Moderate' }), 502, 'ai_unavailable'],
  ])('reports a failure and no result: %s', async (_name, setup, status, code) => {
    setup();
    expect(await result(await routes.analyze(post('/api/analyze', analyzeBody)))).toEqual({ status, body: { error: code } });
  });

  it('uses the backup model when the main one fails, then lets the main one rest', async () => {
    generateContent.mockRejectedValueOnce(new ApiError({ status: 503, message: 'busy' }));
    answer({ reply: 'ok', urgency: 'asking' });
    expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(200);
    expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(200);
    expect(generateContent.mock.calls.map(([c]) => c.model)).toEqual([TEXT_MODEL, BACKUP_MODEL, BACKUP_MODEL]);
  });

  it('tries an overloaded backup once more, and only once', async () => {
    generateContent.mockRejectedValue(new ApiError({ status: 503, message: 'busy' }));
    expect((await routes.chat(post('/api/chat', chatBody))).status).toBe(502);
    expect(generateContent).toHaveBeenCalledTimes(3);
  });

  it('never returns breathing or consciousness from a photo', async () => {
    answer({ ...photo, breathing: 'Normal', conscious: true });
    const { body } = await result(await routes.analyze(post('/api/analyze', analyzeBody)));
    expect(body).not.toHaveProperty('breathing');
    expect(body).not.toHaveProperty('conscious');
  });

  it('treats "not awake" or "not breathing" as an emergency whatever the AI says', async () => {
    for (const patch of [{ awake: 'no' }, { breathing: 'no' }]) {
      answer(photo);
      expect((await result(await routes.analyze(post('/api/analyze', { ...analyzeBody, ...patch })))).body.urgency).toBe('emergency');
    }
  });

  it('calls an unusable photo unclear', async () => {
    answer({ ...photo, photo_is_usable: false });
    expect((await result(await routes.analyze(post('/api/analyze', analyzeBody)))).body.urgency).toBe('unclear');
  });

  it('sends the whole conversation and the chosen language', async () => {
    answer({ reply: 'نعم', urgency: 'asking' });
    const messages = [{ role: 'user', text: 'one' }, { role: 'ai', text: 'two' }, { role: 'user', text: 'three' }];
    await routes.chat(post('/api/chat', { messages, lang: 'ar' }));
    const sent = generateContent.mock.calls[0]![0];
    expect(sent.contents.map((c: { role: string; parts: { text: string }[] }) => [c.role, c.parts[0]!.text])).toEqual([['user', 'one'], ['model', 'two'], ['user', 'three']]);
    expect(sent.config.systemInstruction).toContain('Arabic');
  });
});

describe('voice token', () => {
  it('is single-use, short-lived and locked to our model and instructions', async () => {
    createToken.mockResolvedValueOnce({ name: 'auth_tokens/x' });
    const { body } = await result(await routes.voiceToken(post('/api/voice-token', { lang: 'en' })));
    expect(JSON.stringify(body)).not.toContain('test-only');
    const { config } = createToken.mock.calls[0]![0];
    expect(config.uses).toBe(1);
    expect(new Date(config.newSessionExpireTime).getTime() - Date.now()).toBeLessThanOrEqual(60_000);
    expect(new Date(config.expireTime).getTime() - Date.now()).toBeLessThanOrEqual(600_000);
    expect(config.liveConnectConstraints.model).toBe('gemini-live-1');
    expect(config.liveConnectConstraints.config.systemInstruction).toContain('Musef');
    expect(config).not.toHaveProperty('lockAdditionalFields');
  });
});
