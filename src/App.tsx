import { Languages, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { Context } from './context';
import { checkAccess } from './lib/api';
import { findCountry } from './lib/countries';
import { HISTORY_SIDE, shrink } from './lib/image';
import { DEFAULTS, loadSettings, saveSettings, saveToHistory } from './lib/store';
import { texts } from './lib/text';
import { UNKNOWN, type Condition, type Guidance, type Message, type Record, type Settings } from './lib/types';
import { Advice, EmergencyBar, Screen } from './parts';
import { CallScreen } from './screens/Call';
import { ChatScreen } from './screens/Chat';
import { GuidanceScreen } from './screens/Guidance';
import { HistoryScreen, RecordScreen } from './screens/History';
import { HomeScreen } from './screens/Home';
import { PhotoScreen } from './screens/Photo';
import { ProfileScreen } from './screens/Profile';
import { SettingsScreen } from './screens/Settings';
import { VoiceScreen } from './screens/Voice';
import { CodeScreen, WelcomeScreen } from './screens/Welcome';

export type Page = 'home' | 'photo' | 'chat' | 'voice' | 'guidance' | 'call' | 'history' | 'record' | 'profile' | 'settings' | 'advice';

export function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [page, setPage] = useState<Page>('home');
  const [allowed, setAllowed] = useState<boolean | null>(null);
  // Kept here so chat and voice share one conversation, and changing screens never restarts it.
  const [messages, setMessages] = useState<Message[]>([]);
  const [emergency, setEmergency] = useState<string | null>(null);
  const [guidance, setGuidance] = useState<Guidance | null>(null);
  const [condition, setCondition] = useState<Condition>(UNKNOWN);
  const [recordId, setRecordId] = useState('');
  const conversation = useRef<{ id: string; kind: 'chat' | 'voice' } | null>(null);

  const t = texts[settings.lang];
  const context = useMemo(
    () => ({
      t,
      settings,
      country: findCountry(settings.country),
      change: (patch: Partial<Settings>) =>
        setSettings((old) => {
          const next = { ...old, ...patch };
          if (next.agreed) saveSettings(next); // nothing is stored before the user agrees
          return next;
        }),
    }),
    [settings, t],
  );

  useEffect(() => {
    document.documentElement.lang = settings.lang;
    document.documentElement.dir = settings.lang === 'ar' ? 'rtl' : 'ltr';
    document.title = t.name;
  }, [settings.lang, t]);

  useEffect(() => {
    checkAccess().then(
      (r) => setAllowed(r.allowed),
      () => setAllowed(false),
    );
  }, []);

  const home = () => setPage('home');
  const newConversation = () => {
    conversation.current = null;
    setMessages([]);
    setEmergency(null);
  };
  const openGuidance = (result: Guidance) => {
    setGuidance(result);
    setPage('guidance');
  };
  const photoDone = (result: Guidance, photo: string, note: string) => {
    openGuidance(result);
    if (!settings.history) return;
    const save = (small?: string) => saveToHistory({ id: crypto.randomUUID(), kind: 'photo', title: result.title, guidance: result, note, photo: small });
    shrink(photo, HISTORY_SIDE).then(save, () => save());
  };
  const chatDone = (result: Guidance) => {
    openGuidance(result);
    const now = conversation.current;
    if (settings.history && now) saveToHistory({ ...now, title: result.title, guidance: result, messages });
  };
  useEffect(() => {
    if (!messages.length || !settings.history) return;
    const isNew = !conversation.current;
    conversation.current ??= { id: crypto.randomUUID(), kind: page === 'voice' ? 'voice' : 'chat' };
    const title = messages.find((m) => m.role === 'user')?.text.slice(0, 80) ?? '';
    // A summary gives the record a better title, so only name it once.
    saveToHistory({ ...conversation.current, messages, ...(isNew && { title }) } as Record);
  }, [messages]);

  const lockOut = () => setAllowed(false);

  const needsCode = !allowed && (page === 'photo' || page === 'chat' || page === 'voice');

  return (
    <Context.Provider value={context}>
      <header className="top">
        <button className="brand" onClick={home}>
          <img src={`/logo-${settings.lang}.svg`} alt={t.name} width="101" height="28" />
        </button>
        <div>
          <button className="text-button" lang={settings.lang === 'ar' ? 'en' : 'ar'} onClick={() => context.change({ lang: settings.lang === 'ar' ? 'en' : 'ar' })}>
            <Languages aria-hidden /> {t.language}
          </button>
          {settings.agreed && (
            <button className="icon-button" onClick={() => setPage('settings')} aria-label={t.settings}>
              <SettingsIcon aria-hidden />
            </button>
          )}
        </div>
      </header>
      <main>
        {!settings.agreed ? (
          <WelcomeScreen />
        ) : needsCode ? (
          <CodeScreen waiting={allowed === null} onBack={home} onAllowed={() => setAllowed(true)} />
        ) : page === 'photo' ? (
          <PhotoScreen condition={condition} setCondition={setCondition} onBack={home} onResult={photoDone} onChat={() => setPage('chat')} onLockOut={lockOut} />
        ) : page === 'chat' ? (
          <ChatScreen
            {...{ messages, setMessages, emergency, setEmergency, newConversation }}
            onBack={home}
            onVoice={() => setPage('voice')}
            onResult={chatDone}
            onLockOut={lockOut}
          />
        ) : page === 'voice' ? (
          <VoiceScreen {...{ messages, setMessages, emergency, setEmergency }} onBack={home} onChat={() => setPage('chat')} onLockOut={lockOut} />
        ) : page === 'guidance' && guidance ? (
          <GuidanceScreen key={guidance.title + guidance.summary} guidance={guidance} onBack={home} onChat={() => setPage('chat')} onCall={() => setPage('call')} />
        ) : page === 'call' ? (
          <CallScreen problem={guidance?.title ?? ''} condition={condition} setCondition={setCondition} onBack={home}
            onEnded={(lines, problem) => settings.history && saveToHistory({ id: crypto.randomUUID(), kind: 'call', title: problem, lines })} />
        ) : page === 'history' ? (
          <HistoryScreen onBack={home} onOpen={(id) => { setRecordId(id); setPage('record'); }} />
        ) : page === 'record' ? (
          <RecordScreen
            id={recordId}
            onBack={() => setPage('history')}
            onSteps={openGuidance}
            onContinue={(record) => {
              newConversation();
              conversation.current = { id: record.id, kind: record.kind === 'voice' ? 'voice' : 'chat' };
              setMessages(record.messages ?? []);
              if (record.guidance?.urgency === 'emergency') setEmergency('');
              setPage('chat');
            }}
            onRemoved={(id) => {
              if (conversation.current?.id === id) newConversation();
              setPage('history');
            }}
          />
        ) : page === 'profile' ? (
          <ProfileScreen onBack={home} />
        ) : page === 'settings' ? (
          <SettingsScreen
            onBack={home}
            onDeleted={() => {
              setSettings({ ...DEFAULTS, lang: settings.lang });
              newConversation();
              setGuidance(null);
              setCondition(UNKNOWN);
              setAllowed(false);
              home();
            }}
          />
        ) : page === 'advice' ? (
          <Screen title={t.general} onBack={home}>
            <Advice heading={false} />
          </Screen>
        ) : (
          <HomeScreen go={(next) => {
            if (next === 'photo' || next === 'call') {
              setCondition(UNKNOWN); // answers about one person must not carry over to the next
              setGuidance(null);
            }
            setPage(next);
          }} />
        )}
      </main>
      <EmergencyBar />
    </Context.Provider>
  );
}
