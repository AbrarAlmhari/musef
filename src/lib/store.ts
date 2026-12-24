import type { Text } from './text';
import type { Guidance, Record, Settings } from './types';

const SETTINGS = 'musef.settings';
const HISTORY = 'musef.history';
/** Guidance saved by hand before the history came back. Moved into the history when read. */
const SAVED = 'musef.saved';
const MAX_RECORDS = 60;
/** Left behind by the hackathon version, which stored photos and ID numbers. */
const OLD_KEYS = ['firstaid_ai_incident_history', 'firstaid_ai_dispatch_history', 'firstaid_ai_user_profile'];

export const DEFAULTS: Settings = {
  lang: 'ar',
  country: 'SA',
  agreed: false,
  age: '',
  health: '',
  medications: '',
  name: '',
  photo: '',
  gender: '',
  address: '',
  history: true,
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

const list = (key: string): Record[] => {
  const items = read<unknown>(key, []);
  return Array.isArray(items) ? items.filter((r) => r && typeof r.id === 'string') : [];
};

export function loadHistory(): Record[] {
  const history = list(HISTORY);
  const saved = list(SAVED);
  if (!saved.length) return history;
  const moved = saved.map((r): Record => ({ ...r, kind: 'chat', title: r.guidance?.title ?? '' }));
  const all = [...history, ...moved].sort((a, b) => b.date.localeCompare(a.date));
  if (write(HISTORY, all)) localStorage.removeItem(SAVED);
  return all;
}

/** Adds a record, or updates the one with the same id. When the browser is full, the oldest photos go first, then the oldest records. */
export function saveToHistory(record: Omit<Record, 'date'>): boolean {
  const old = loadHistory();
  const before = old.find((r) => r.id === record.id);
  const items = [
    { ...before, ...record, date: before?.date ?? new Date().toISOString() },
    ...old.filter((r) => r.id !== record.id),
  ].slice(0, MAX_RECORDS);
  while (!write(HISTORY, items)) {
    const photo = items.findLastIndex((r, i) => i > 0 && r.photo);
    if (photo > 0) delete items[photo]!.photo;
    else if (items.length > 1) items.pop();
    else return false;
  }
  return true;
}
export const removeFromHistory = (id: string) => write(HISTORY, loadHistory().filter((r) => r.id !== id));

/** The history as plain text, for the download button. */
export function historyAsText(items: Record[], t: Text, when: (date: string) => string): string {
  const guide = (g: Guidance) => [`${t.urgency[g.urgency]}. ${g.reason}`, g.summary, ...g.steps.map((step, i) => `${i + 1}. ${step}`)];
  return [
    `${t.name}: ${t.history}\n${t.prototype} ${t.aiNote}`,
    ...items.map((r) =>
      [
        `${when(r.date)} | ${t.kinds[r.kind]} | ${r.title || t.practice}`,
        r.note,
        ...(r.guidance ? guide(r.guidance) : []),
        ...(r.messages ?? []).map((m) => `${m.role === 'user' ? t.caller : t.name}: ${m.text}`),
        ...(r.lines ?? []).map((l) => `${l.who === 'caller' ? t.caller : t.operator}: ${l.text}`),
      ].filter(Boolean).join('\n'),
    ),
  ].join('\n\n----------\n\n');
}

export function deleteEverything(): boolean {
  try {
    for (const key of [SETTINGS, HISTORY, SAVED, ...OLD_KEYS]) localStorage.removeItem(key);
    return true;
  } catch {
    return false;
  }
}
