import type { Answer, Lang } from '../../server/schemas';

export type { Answer, Lang };
export type Urgency = 'emergency' | 'see_doctor' | 'home_care' | 'unclear';
export type Age = '' | 'child' | 'teen' | 'adult' | 'older';

export interface Settings {
  lang: Lang;
  country: string;
  agreed: boolean;
  age: Age;
  health: string;
  /** Stays in this browser. Never sent to the server or the AI. */
  contactName: string;
  contactPhone: string;
}

export interface Message {
  role: 'user' | 'ai';
  text: string;
}

/** What the user told us. "unknown" until they answer. */
export interface Condition {
  awake: Answer;
  breathing: Answer;
}
export const UNKNOWN: Condition = { awake: 'unknown', breathing: 'unknown' };

export interface Guidance extends Condition {
  title: string;
  summary: string;
  urgency: Urgency;
  reason: string;
  bleeding: 'none_visible' | 'light' | 'heavy' | 'unknown';
  steps: string[];
  supplies: string[];
  getHelpIf: string[];
}
