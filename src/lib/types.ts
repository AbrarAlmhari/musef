import type { Answer, Lang } from '../../server/schemas';
import type { CallLine } from './practice';

export type { Answer, Lang };
export type Urgency = 'emergency' | 'see_doctor' | 'home_care' | 'unclear';
export type Age = '' | 'child' | 'teen' | 'adult' | 'older';

export type Gender = '' | 'female' | 'male';

export interface Settings {
  lang: Lang;
  country: string;
  agreed: boolean;
  age: Age;
  health: string;
  medications: string;
  /** Everything below stays in this browser. It is never sent to the server or the AI. */
  name: string;
  photo: string;
  gender: Gender;
  address: string;
  /** Whether to keep a history in this browser. */
  history: boolean;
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

export type RecordKind = 'photo' | 'chat' | 'voice' | 'call';

/** One entry in the history on this device. */
export interface Record {
  id: string;
  date: string;
  kind: RecordKind;
  title: string;
  photo?: string;
  note?: string;
  messages?: Message[];
  guidance?: Guidance;
  /** What was said in a practice call. */
  lines?: CallLine[];
}
