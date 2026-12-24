import { z } from 'zod';

const short = (max: number) => z.string().trim().max(max);
export const lang = z.enum(['ar', 'en']);
export const answer = z.enum(['yes', 'no', 'unknown']);
export type Lang = z.infer<typeof lang>;
export type Answer = z.infer<typeof answer>;

// ---------- What the browser may send ----------

export const MAX_IMAGE_BASE64 = 3_000_000; // about 2.2 MB of JPEG
export const MAX_IMAGE_BODY = MAX_IMAGE_BASE64 + 10_000;
export const MAX_TEXT_BODY = 120_000;

const about = z
  .strictObject({
    age: z.enum(['', 'child', 'teen', 'adult', 'older']).default(''),
    health: short(400).default(''),
  })
  .optional();

export const messages = z
  .array(z.strictObject({ role: z.enum(['user', 'ai']), text: short(4000).min(1) }))
  .min(1)
  .max(60);

export const analyzeInput = z.strictObject({
  image: z.string().min(100).max(MAX_IMAGE_BASE64).regex(/^\/9j\/[A-Za-z0-9+/]+={0,2}$/), // JPEG only
  note: short(600).default(''),
  awake: answer,
  breathing: answer,
  lang,
  about,
});
export const chatInput = z.strictObject({
  messages: messages.refine((m) => m.at(-1)?.role === 'user' && m.at(-1)!.text.length <= 1500),
  lang,
  about,
});
export const reportInput = z.strictObject({ messages, lang });
export const alternativesInput = z.strictObject({ problem: short(300), step: short(800).min(1), lang });
export const voiceInput = z.strictObject({ lang });
export const accessInput = z.strictObject({ code: short(200).min(1) });

// ---------- What the AI must send back. Anything else counts as a failure. ----------

const line = z.string().trim().min(1).max(1200);
const urgency = z.enum(['emergency', 'see_doctor', 'home_care', 'unclear']);

/** Breathing and consciousness are deliberately missing: only the user can answer those. */
export const photoResult = z.object({
  photo_is_usable: z.boolean(),
  title: line,
  what_is_visible: line,
  urgency,
  urgency_reason: line,
  bleeding: z.enum(['none_visible', 'light', 'heavy', 'unknown']),
  steps: z.array(line).max(10),
  supplies: z.array(line).max(8),
  get_help_if: z.array(line).max(6),
});
export type PhotoResult = z.infer<typeof photoResult>;

export const chatResult = z.object({ reply: line.max(3000), urgency: urgency.or(z.literal('asking')) });
export type ChatResult = z.infer<typeof chatResult>;

export const reportResult = z.object({
  title: line,
  summary: line,
  urgency,
  urgency_reason: line,
  steps: z.array(line).max(10),
  supplies: z.array(line).max(8),
  get_help_if: z.array(line).max(6),
});
export type ReportResult = z.infer<typeof reportResult>;

export const alternativesResult = z.object({ alternative: line });
export type AlternativesResult = z.infer<typeof alternativesResult>;
