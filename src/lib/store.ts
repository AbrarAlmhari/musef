import type { Guidance, Settings } from './types';

const SETTINGS = 'musef.settings';
const SAVED = 'musef.saved';
/** Left behind by the hackathon version, which stored photos and ID numbers. */
const OLD_KEYS = ['firstaid_ai_incident_history', 'firstaid_ai_dispatch_history', 'firstaid_ai_user_profile'];

export interface SavedItem {
  id: string;
  date: string;
  guidance: Guidance;
}

export const DEFAULTS: Settings = {
  lang: 'ar',
  country: 'SA',
  agreed: false,
  age: '',
  health: '',
  contactName: '',
  contactPhone: '',
};

function read<T>(key: string, fallback: T): T {
  try {
    const value = JSON.parse(localStorage.getItem(key) ?? 'null');
    return value && typeof value === 'object' ? value : fallback;
  } catch {
    return fallback; // private mode or damaged data
  }
}

function write(key: string, value: unknown): boolean {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

export const loadSettings = (): Settings => ({ ...DEFAULTS, ...read<Partial<Settings>>(SETTINGS, {}) });
export const saveSettings = (settings: Settings) => write(SETTINGS, settings);

export const loadSaved = (): SavedItem[] => {
  const items = read<unknown>(SAVED, []);
  return Array.isArray(items) ? (items as SavedItem[]) : [];
};
export const addSaved = (guidance: Guidance): boolean =>
  write(SAVED, [{ id: crypto.randomUUID(), date: new Date().toISOString(), guidance }, ...loadSaved()].slice(0, 30));
export const removeSaved = (id: string) => write(SAVED, loadSaved().filter((item) => item.id !== id));

export function deleteEverything(): boolean {
  try {
    for (const key of [SETTINGS, SAVED, ...OLD_KEYS]) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
