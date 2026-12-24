import type { Content } from '@google/genai';
import type { z } from 'zod';
import { accessCookie, checkCode, hasAccess } from './access.js';
import { askForJson, createVoiceToken, VOICE_MINUTES, VOICE_MODEL } from './gemini.js';
import { HttpError, json, readJson, requireSameSite, route } from './http.js';
import { enforceLimits } from './limits.js';
import * as prompts from './prompts.js';
import * as s from './schemas.js';

async function readInput<T extends z.ZodType>(req: Request, schema: T, maxBytes: number): Promise<z.infer<T>> {
  const parsed = schema.safeParse(await readJson(req, maxBytes));
  if (!parsed.success) throw new HttpError(400, 'bad_request');
  return parsed.data;
}

/** Same checks for every AI route. Input is checked before counting, so a mistake costs no quota. */
function aiRoute<T extends z.ZodType>(
  schema: T,
  maxBytes: number,
  kind: 'ai' | 'voice',
  answer: (input: z.infer<T>) => Promise<unknown>,
) {
  return route(async (req) => {
    requireSameSite(req);
    if (!hasAccess(req)) throw new HttpError(401, 'access_needed');
    const input = await readInput(req, schema, maxBytes);
    await enforceLimits(req, kind);
    return json(await answer(input));
  });
}

const user = (text: string): Content => ({ role: 'user', parts: [{ text }] });

export const analyze = aiRoute(s.analyzeInput, s.MAX_IMAGE_BODY, 'ai', async (input) => {
  const result = await askForJson(s.photoResult, prompts.photoSystem(input.lang), [
    {
      role: 'user',
      parts: [
        { inlineData: { mimeType: 'image/jpeg', data: input.image } },
        { text: prompts.photoPrompt(input.note, input.awake, input.breathing, input.about) },
      ],
    },
  ]);
  // The user's own answers outrank whatever the AI saw in the photo.
  if (input.awake === 'no' || input.breathing === 'no') result.urgency = 'emergency';
  else if (!result.photo_is_usable) result.urgency = 'unclear';
  return result;
});

export const chat = aiRoute(s.chatInput, s.MAX_TEXT_BODY, 'ai', (input) =>
  askForJson(
    s.chatResult,
    prompts.chatSystem(input.lang, input.about),
    input.messages.map((m) => ({ role: m.role === 'ai' ? 'model' : 'user', parts: [{ text: m.text }] })),
  ),
);

export const report = aiRoute(s.reportInput, s.MAX_TEXT_BODY, 'ai', (input) =>
  askForJson(s.reportResult, prompts.reportSystem(input.lang), [
    user(input.messages.map((m) => `${m.role === 'ai' ? 'Musef' : 'User'}: ${m.text}`).join('\n')),
  ]),
);

export const alternatives = aiRoute(s.alternativesInput, s.MAX_TEXT_BODY, 'ai', (input) =>
  askForJson(s.alternativesResult, prompts.alternativesSystem(input.lang), [
    user(`Problem: ${JSON.stringify(input.problem)}\nStep: ${JSON.stringify(input.step)}`),
  ]),
);

export const voiceToken = aiRoute(s.voiceInput, 1000, 'voice', async (input) => ({
  token: await createVoiceToken(input.lang),
  model: VOICE_MODEL,
  minutes: VOICE_MINUTES,
}));

export const accessStatus = route(async (req) => json({ allowed: hasAccess(req) }));

export const enterCode = route(async (req) => {
  requireSameSite(req);
  const { code } = await readInput(req, s.accessInput, 1000);
  await enforceLimits(req, 'code');
  if (!checkCode(code)) throw new HttpError(401, 'wrong_code');
  return json({ allowed: true }, 200, { 'set-cookie': accessCookie() });
});

export const forgetAccess = route(async (req) => {
  requireSameSite(req);
  return json({ allowed: false }, 200, { 'set-cookie': accessCookie(true) });
});
