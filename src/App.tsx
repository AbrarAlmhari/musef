import { Languages, Settings as SettingsIcon } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Context } from './context';
import { checkAccess } from './lib/api';
import { findCountry } from './lib/countries';
import { DEFAULTS, loadSettings, saveSettings } from './lib/store';
import { texts } from './lib/text';
import { UNKNOWN, type Condition, type Guidance, type Message, type Settings } from './lib/types';
import { Advice, EmergencyBar, Screen } from './parts';
import { CallScreen } from './screens/Call';
import { ChatScreen } from './screens/Chat';
import { GuidanceScreen } from './screens/Guidance';
import { HomeScreen } from './screens/Home';
import { PhotoScreen } from './screens/Photo';
import { SavedScreen } from './screens/Saved';
import { SettingsScreen } from './screens/Settings';
import { VoiceScreen } from './screens/Voice';
import { CodeScreen, WelcomeScreen } from './screens/Welcome';

export type Page = 'home' | 'photo' | 'chat' | 'voice' | 'guidance' | 'call' | 'saved' | 'settings' | 'advice';

export function App() {
  const [settings, setSettings] = useState<Settings>(loadSettings);
  const [page, setPage] = useState<Page>('home');
  const [allowed, setAllowed] = useState<boolean | null>(null);
  // Kept here so chat and voice share one conversation, and changing screens never restarts it.
  const [messages, setMessages] = useState<Message[]>([]);
  const [emergency, setEmergency] = useState<string | null>(null);
  const [guidance, setGuidance] = useState<Guidance | null>(null);
  const [condition, setCondition] = useState<Condition>(UNKNOWN);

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
    setMessages([]);
    setEmergency(null);
  };
  const showGuidance = (result: Guidance) => {
    setGuidance(result);
    setPage('guidance');
  };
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
          <PhotoScreen condition={condition} setCondition={setCondition} onBack={home} onResult={showGuidance} onChat={() => setPage('chat')} onLockOut={lockOut} />
        ) : page === 'chat' ? (
          <ChatScreen
            {...{ messages, setMessages, emergency, setEmergency, newConversation }}
            onBack={home}
            onVoice={() => setPage('voice')}
            onResult={showGuidance}
            onLockOut={lockOut}
          />
        ) : page === 'voice' ? (
          <VoiceScreen {...{ messages, setMessages, emergency, setEmergency }} onBack={home} onChat={() => setPage('chat')} onLockOut={lockOut} />
        ) : page === 'guidance' && guidance ? (
          <GuidanceScreen key={guidance.title + guidance.summary} guidance={guidance} onBack={home} onChat={() => setPage('chat')} onCall={() => setPage('call')} />
        ) : page === 'call' ? (
          <CallScreen problem={guidance?.title ?? ''} condition={condition} setCondition={setCondition} onBack={home} />
        ) : page === 'saved' ? (
          <SavedScreen onBack={home} onOpen={showGuidance} />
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
