import { Mic, MicOff } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context';
import { VoiceCall, type VoiceEnd, type VoiceState } from '../lib/voice';
import { voiceEndText } from '../lib/text';
import { Danger, Screen } from '../parts';
import type { Conversation } from './Chat';

interface Props extends Conversation {
  onBack(): void;
  onChat(): void;
  onLockOut(): void;
}

export function VoiceScreen({ messages, setMessages, emergency, setEmergency, onBack, onChat, onLockOut }: Props) {
  const { t, settings } = useApp();
  const [state, setState] = useState<VoiceState | null>(null);
  const [ended, setEnded] = useState<VoiceEnd | null>(null);
  const [live, setLive] = useState({ user: '', ai: '' });
  const call = useRef<VoiceCall | null>(null);
  const log = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Leaving the page, or tapping an ambulance link, must free the microphone for the phone call.
    const stop = () => call.current?.end('user');
    const onClick = (event: MouseEvent) => (event.target as Element).closest?.('a[href^="tel:"]') && stop();
    window.addEventListener('pagehide', stop);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('click', onClick, true);
      stop();
    };
  }, []);
  useEffect(() => {
    log.current?.scrollTo(0, log.current.scrollHeight); // only the log scrolls, so the microphone button stays in view
  }, [messages, live]);

  const start = () => {
    setEnded(null);
    const next = new VoiceCall(settings.lang, {
      onState: setState,
      onLive: (user, ai) => setLive({ user, ai }),
      onMessages: (added) => setMessages((old) => [...old, ...added]),
      onEmergency: setEmergency,
      onEnd: (reason) => {
        call.current = null;
        setState(null);
        setEnded(reason);
        if (reason === 'access_needed') onLockOut();
      },
    });
    call.current = next;
    void next.start();
  };

  return (
    <Screen title={t.voiceTitle} onBack={onBack}>
      {emergency !== null && <Danger reason={emergency} />}
      <div className={`voice ${state ?? 'off'}`} role="status">
        <span className="mic-disc">{state ? <Mic aria-hidden /> : <MicOff aria-hidden />}</span>
        <p>{state ? t.voiceState[state] : ended ? voiceEndText(t, ended) : t.voiceReady}</p>
        {!state && ended && <p className="small">{t.micOff}</p>}
      </div>
      {state ? (
        <button className="button primary" onClick={() => call.current?.end('user')}>{t.endTalking}</button>
      ) : (
        <button className="button primary" onClick={start}>{ended && ended !== 'user' ? t.retry : t.startTalking}</button>
      )}
      <button className="text-button" onClick={onChat}>{t.continueChat}</button>
      {(messages.length > 0 || live.user || live.ai) && <div className="messages voice-log" ref={log} tabIndex={0} role="log" aria-label={t.conversation}>
        {messages.map((m, i) => <p key={i} className={`message ${m.role}`} dir="auto">{m.text}</p>)}
        {live.user && <p className="message user" dir="auto">{live.user}</p>}
        {live.ai && <p className="message ai" dir="auto">{live.ai}</p>}
      </div>}
      <p className="small center">{t.aiNote}</p>
    </Screen>
  );
}
