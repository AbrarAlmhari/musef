import type { AlternativesResult, ChatResult, PhotoResult, ReportResult } from '../../server/schemas';
import type { ErrorCode } from '../../server/http';
import type { Condition, Guidance, Lang, Message, Settings } from './types';

export type Failure = ErrorCode | 'offline';

export class ApiFailure extends Error {
  constructor(readonly code: Failure) {
    super(code);
  }
}

export const failureCode = (error: unknown): Failure => (error instanceof ApiFailure ? error.code : 'ai_unavailable');

async function call<T>(path: string, method: string, body?: unknown): Promise<T> {
  let res: Response;
  try {
    res = await fetch(path, {
      method,
      ...(body !== undefined && { headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(45_000),
    });
  } catch {
    throw new ApiFailure(navigator.onLine ? 'ai_unavailable' : 'offline');
  }
  const data = await res.json().catch(() => null);
  if (!res.ok || !data) throw new ApiFailure((data?.error as Failure) ?? (res.status === 413 ? 'too_large' : 'ai_unavailable'));
  return data as T;
}

/** The only profile details that leave this browser. */
export const about = ({ age, health, medications }: Settings) => {
  const notes = [health.trim(), medications.trim() && `Medications: ${medications.trim()}`].filter(Boolean).join('. ').slice(0, 400);
  return age || notes ? { age, health: notes } : undefined;
};

/** Keeps the latest messages. The first one must be from the user. */
export function forServer(messages: Message[]): Message[] {
  const recent = messages.slice(-40);
  const start = recent.findIndex((m) => m.role === 'user');
  return start < 0 ? [] : recent.slice(start).map(({ role, text }) => ({ role, text: text.slice(0, 4000) }));
}

export const checkAccess = () => call<{ allowed: boolean }>('/api/access', 'GET');
export const enterCode = (code: string) => call<{ allowed: boolean }>('/api/access', 'POST', { code });
export const forgetAccess = () => call<{ allowed: boolean }>('/api/access', 'DELETE');

export async function analyzePhoto(image: string, note: string, condition: Condition, settings: Settings): Promise<Guidance> {
  const r = await call<PhotoResult>('/api/analyze', 'POST', {
    image,
    note,
    ...condition,
    lang: settings.lang,
    about: about(settings),
  });
  return {
    ...condition,
    title: r.title,
    summary: r.what_is_visible,
    urgency: r.urgency,
    reason: r.urgency_reason,
    bleeding: r.bleeding,
    steps: r.steps,
    supplies: r.supplies,
    getHelpIf: r.get_help_if,
  };
}

export const sendChat = (messages: Message[], settings: Settings) =>
  call<ChatResult>('/api/chat', 'POST', { messages: forServer(messages), lang: settings.lang, about: about(settings) });

export async function makeReport(messages: Message[], lang: Lang): Promise<Guidance> {
  const r = await call<ReportResult>('/api/report', 'POST', { messages: forServer(messages), lang });
  return {
    awake: 'unknown',
    breathing: 'unknown',
    bleeding: 'unknown',
    title: r.title,
    summary: r.summary,
    urgency: r.urgency,
    reason: r.urgency_reason,
    steps: r.steps,
    supplies: r.supplies,
    getHelpIf: r.get_help_if,
  };
}

export const findAlternative = (problem: string, step: string, lang: Lang) =>
  call<AlternativesResult>('/api/alternatives', 'POST', { problem: problem.slice(0, 300), step: step.slice(0, 800), lang });

export const getVoiceToken = (lang: Lang) =>
  call<{ token: string; model: string; minutes: number }>('/api/voice-token', 'POST', { lang });
