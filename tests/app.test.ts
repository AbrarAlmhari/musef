import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { callsEnabled, escapeXml, startCall, twiml } from '../local/calls';
import { about, forServer } from '../src/lib/api';
import { COUNTRIES, findCountry } from '../src/lib/countries';
import { deleteEverything, historyAsText, loadHistory, loadSettings, saveSettings, saveToHistory } from '../src/lib/store';
import { texts } from '../src/lib/text';

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
});

describe('real calls (local demo)', () => {
  const request = (body: unknown = { text: 'help', lang: 'en' }) =>
    new Request('http://localhost:3000/local/calls', {
      method: 'POST',
      headers: { host: 'localhost:3000', origin: 'http://localhost:3000', 'content-type': 'application/json' },
      body: JSON.stringify(body),
    });
  const FAKE = { MUSEF_LOCAL: '1', VERCEL: '', TWILIO_ACCOUNT_SID: 'fake', TWILIO_AUTH_TOKEN: 'fake', TWILIO_FROM_NUMBER: '+1555' + '0100000', DEMO_CALL_TO: '+1555' + '0100001' };
  const set = (values: Record<string, string>) => Object.entries(values).forEach(([k, v]) => vi.stubEnv(k, v));

  it('is off unless switched on, and always off when deployed', async () => {
    const twilio = vi.fn();
    vi.stubGlobal('fetch', twilio);
    for (const extra of [{ ENABLE_REAL_CALLS: '' }, { ENABLE_REAL_CALLS: 'false' }, { ENABLE_REAL_CALLS: 'true', VERCEL: '1' }, { ENABLE_REAL_CALLS: 'true', MUSEF_LOCAL: '' }]) {
      set({ ...FAKE, ...extra });
      expect(await (await callsEnabled(new Request('http://localhost/'))).json()).toEqual({ enabled: false });
      expect((await startCall(request())).status).toBe(403);
    }
    expect(twilio).not.toHaveBeenCalled();
  });

  it('refuses a number from the browser, and reports a failed call as failed', async () => {
    set({ ...FAKE, ENABLE_REAL_CALLS: 'true' });
    const twilio = vi.fn(async (_url: string, _init: RequestInit) => new Response('no', { status: 400 }));
    vi.stubGlobal('fetch', twilio);
    expect((await startCall(request({ text: 'x', lang: 'en', to: FAKE.TWILIO_FROM_NUMBER }))).status).toBe(400);
    expect(twilio).not.toHaveBeenCalled();
    const res = await startCall(request());
    expect([res.status, await res.json()]).toEqual([502, { error: 'call_failed' }]);
    expect((twilio.mock.calls[0]![1].body as URLSearchParams).get('To')).toBe(FAKE.DEMO_CALL_TO);
  });

  it('escapes text so it cannot add its own TwiML', () => {
    expect(escapeXml(`<Dial>&"'\u0001`)).toBe('&lt;Dial&gt;&amp;&quot;&apos;');
    const xml = twiml('</Say><Dial>123</Dial>', 'en');
    expect(xml).not.toContain('<Dial>');
    expect(xml.match(/<Say/g)).toHaveLength(2);
  });
});

describe('ambulance numbers', () => {
  it('uses 997 for Saudi Arabia, with 911 second', () => {
    expect(findCountry('SA')).toMatchObject({ ambulance: '997', other: '911' });
  });
  it('has a number and a source for every country', () => {
    for (const c of COUNTRIES) {
      expect(c.ambulance).toMatch(/^\d{2,3}$/);
      expect(c.source).toMatch(/^https?:\/\//);
    }
  });
});

describe('text', () => {
  const flat = (value: unknown, path = ''): [string, string][] =>
    typeof value === 'function'
      ? [[path, JSON.stringify(value(...(/script|callLines/.test(path) ? [{ awake: 'no', breathing: 'unknown', problem: 'fall', place: 'x', number: '997' }] : [1, 2])))]]
      : typeof value === 'object'
        ? Object.entries(value as object).flatMap(([k, v]) => flat(v, `${path}.${k}`))
        : [[path, String(value)]];

  it('has the same entries in both languages', () => {
    expect(flat(texts.ar).map(([k]) => k)).toEqual(flat(texts.en).map(([k]) => k));
  });
  it('says the real answers and place in the practice call, and never guesses', () => {
    const said = (t: typeof texts.en, p: object) =>
      t.callLines({ awake: 'unknown', breathing: 'unknown', problem: '', place: '', number: '997', ...p }).map((l) => l.text).join(' ');
    expect(said(texts.ar, { awake: 'no', breathing: 'no', problem: 'وقعت', place: 'الدمام' })).toMatch(/وقعت.*غير واعٍ.*ولا يتنفس.*الدمام.*997/);
    expect(said(texts.en, { awake: 'yes', breathing: 'no' })).toMatch(/is awake.*not breathing normally.*do not know my exact location/);
    expect(said(texts.en, {})).toMatch(/do not know if the person is awake.*do not know if they are breathing/);
  });
  it('makes no false claims and has no old names', () => {
    const all = [...flat(texts.en), ...flat(texts.ar)].map(([, v]) => v).join('\n');
    expect(all).not.toMatch(/dispatched|confirmed|transmission|confidence|national emergency|first aid ai|aidmergency|emergency response system|gemini|google/i);
  });
});

describe('browser data', () => {
  beforeEach(() => {
    const data = new Map<string, string>();
    vi.stubGlobal('localStorage', {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
      get size() { return data.size; },
    });
  });

  it('deletes everything, including data left by the old version', () => {
    localStorage.setItem('firstaid_ai_user_profile', '{"id_number":"1"}');
    saveSettings({ ...loadSettings(), agreed: true });
    saveToHistory({ id: 'a', kind: 'chat', title: 'x' });
    expect(loadHistory()).toHaveLength(1);
    expect(deleteEverything()).toBe(true);
    expect((localStorage as unknown as { size: number }).size).toBe(0);
  });
  it('survives damaged data', () => {
    localStorage.setItem('musef.settings', '{oops');
    localStorage.setItem('musef.history', '{"a":1}');
    expect(loadSettings().country).toBe('SA');
    expect(loadHistory()).toEqual([]);
  });
  it('updates one conversation instead of adding copies, and keeps guidance saved before', () => {
    localStorage.setItem('musef.saved', JSON.stringify([{ id: 'old', date: '2026-01-01T00:00:00Z', guidance: { title: 'Burn', urgency: 'home_care', reason: '', summary: '', steps: ['Cool it'] } }]));
    saveToHistory({ id: 'c', kind: 'chat', title: 'cut', messages: [{ role: 'user', text: 'cut' }] });
    saveToHistory({ id: 'c', kind: 'chat', title: 'cut', messages: [{ role: 'user', text: 'cut' }, { role: 'ai', text: 'press' }] });
    expect(loadHistory().map((r) => [r.id, r.title, r.messages?.length])).toEqual([['c', 'cut', 2], ['old', 'Burn', undefined]]);
    expect(historyAsText(loadHistory(), texts.en, (d) => d)).toContain('Musef: press');
  });
  it('drops the oldest photos first when the browser is full', () => {
    const set = localStorage.setItem.bind(localStorage);
    localStorage.setItem = (k, v) => {
      if (v.length > 2500) throw new Error('full');
      set(k, v);
    };
    for (const id of ['1', '2', '3', '4']) expect(saveToHistory({ id, kind: 'photo', title: id, photo: 'p'.repeat(900) })).toBe(true);
    expect(loadHistory().map((r) => [r.id, Boolean(r.photo)])).toEqual([['4', true], ['3', true], ['2', false], ['1', false]]);
  });
  it('sends only age and health details to the AI, never the rest of the profile', () => {
    const me = { ...loadSettings(), age: 'adult' as const, health: 'asthma', medications: 'inhaler', name: 'NAME', address: 'STREET', contactPhone: 'PHONE', photo: 'FACE' };
    expect(about(me)).toEqual({ age: 'adult', health: 'asthma. Medications: inhaler' });
    expect(about({ ...me, health: 'x'.repeat(400) })!.health).toHaveLength(400);
  });
});

describe('conversation sent to the server', () => {
  it('starts with the user and keeps the newest messages', () => {
    const many = Array.from({ length: 50 }, (_, i) => ({ role: i % 2 ? 'user' : 'ai', text: String(i) }) as const);
    const sent = forServer(many);
    expect(sent[0]!.role).toBe('user');
    expect(sent.at(-1)!.text).toBe('49');
    expect(sent.length).toBeLessThanOrEqual(40);
    expect(forServer([{ role: 'ai', text: 'hi' }])).toEqual([]);
  });
});
