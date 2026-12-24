import { ApiError, GoogleGenAI, Modality, ThinkingLevel, Type, type Content } from '@google/genai';
import { z } from 'zod';
import { HttpError } from './http.js';
import { voiceSystem } from './prompts.js';
import type { Lang } from './schemas.js';

export const TEXT_MODEL = 'gemini-3.6-flash';
/** Lighter and quicker. Answers when the main model is overloaded or too slow. */
export const BACKUP_MODEL = 'gemini-3.5-flash-lite';
export const VOICE_MODEL = 'gemini-live-1';
export const VOICE_MINUTES = 8;

function client(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey) throw new HttpError(503, 'not_configured');
  return new GoogleGenAI({ apiKey, httpOptions: { apiVersion: 'v1beta' } });
}

/** Logs only a status number, never the request or Google's message. */
function asHttpError(error: unknown): HttpError {
  if (error instanceof HttpError) return error;
  const status = error instanceof ApiError ? error.status : 0;
  console.error('Gemini request failed. Status:', status || (error instanceof Error ? error.name : 'unknown'));
  return status === 429 ? new HttpError(503, 'ai_busy') : new HttpError(502, 'ai_unavailable');
}

async function askModel<T extends z.ZodType>(model: string, ms: number, schema: T, system: string, contents: Content[]) {
  const response = await client().models.generateContent({
    model,
    contents,
    config: {
      systemInstruction: system,
      responseMimeType: 'application/json',
      responseJsonSchema: z.toJSONSchema(schema),
      thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      maxOutputTokens: 4000,
      abortSignal: AbortSignal.timeout(ms),
    },
  });
  return schema.parse(JSON.parse(response.text ?? '')) as z.infer<T>;
}

let skipMainUntil = 0;
export const resetModelChoice = () => void (skipMainUntil = 0);

/**
 * Asks for JSON and checks it. A blocked, cut-off or malformed answer is an error, never a guess.
 * If the main model fails, the backup answers and the main model rests for a minute.
 */
export async function askForJson<T extends z.ZodType>(schema: T, system: string, contents: Content[]): Promise<z.infer<T>> {
  if (Date.now() >= skipMainUntil) {
    try {
      return await askModel(TEXT_MODEL, 10_000, schema, system, contents);
    } catch (error) {
      if (error instanceof HttpError) throw error; // not set up: a second model cannot help
      asHttpError(error);
      skipMainUntil = Date.now() + 60_000;
    }
  }
  // "Overloaded" comes back at once and often clears in seconds, so wait and try again. Other errors do not clear.
  for (const wait of [700, 2000, 0]) {
    try {
      return await askModel(BACKUP_MODEL, 15_000, schema, system, contents);
    } catch (error) {
      if (!wait || !(error instanceof ApiError && error.status === 503)) throw asHttpError(error);
      await new Promise((resolve) => setTimeout(resolve, wait));
    }
  }
  throw new HttpError(502, 'ai_unavailable');
}

/**
 * Makes a token that starts one voice session within a minute and stops working soon after.
 * lockAdditionalFields is left out on purpose: the SDK then locks the whole setup below,
 * so a visitor cannot swap in another model or other instructions.
 */
export async function createVoiceToken(lang: Lang): Promise<string> {
  try {
    const token = await client().authTokens.create({
      config: {
        uses: 1,
        newSessionExpireTime: new Date(Date.now() + 60_000).toISOString(),
        expireTime: new Date(Date.now() + (VOICE_MINUTES + 2) * 60_000).toISOString(),
        abortSignal: AbortSignal.timeout(15_000),
        liveConnectConstraints: {
          model: VOICE_MODEL,
          config: {
            responseModalities: [Modality.AUDIO],
            systemInstruction: voiceSystem(lang),
            inputAudioTranscription: {},
            outputAudioTranscription: {},
            tools: [
              {
                functionDeclarations: [
                  {
                    name: 'show_emergency_help',
                    description: 'Shows the emergency panel with the ambulance button. It does not call anyone.',
                    parameters: {
                      type: Type.OBJECT,
                      properties: { reason: { type: Type.STRING, description: 'The danger sign, in a few words.' } },
                      required: ['reason'],
                    },
                  },
                ],
              },
            ],
          },
        },
      },
    });
    if (!token.name) throw new Error('no token');
    return token.name;
  } catch (error) {
    throw asHttpError(error);
  }
}
