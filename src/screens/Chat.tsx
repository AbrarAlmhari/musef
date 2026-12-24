import { Mic, SendHorizontal, SquarePen } from 'lucide-react';
import { useEffect, useRef, useState, type Dispatch, type FormEvent, type SetStateAction } from 'react';
import { useApp } from '../context';
import { failureCode, makeReport, sendChat, type Failure } from '../lib/api';
import type { Guidance, Message } from '../lib/types';
import { Danger, FailureNotice, Screen } from '../parts';

export interface Conversation {
  messages: Message[];
  setMessages: Dispatch<SetStateAction<Message[]>>;
  emergency: string | null;
  setEmergency(reason: string): void;
}

interface Props extends Conversation {
  newConversation(): void;
  onBack(): void;
  onVoice(): void;
  onResult(result: Guidance): void;
  onLockOut(): void;
}

export function ChatScreen({ messages, setMessages, emergency, setEmergency, newConversation, onBack, onVoice, onResult, onLockOut }: Props) {
  const { t, settings } = useApp();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState<'' | 'reply' | 'summary'>('');
  const [failure, setFailure] = useState<{ code: Failure; during: 'reply' | 'summary' } | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const problem = useRef<HTMLDivElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  useEffect(() => {
    // Braces matter: newer browsers return a promise here, which React must not receive.
    if (failure) problem.current?.scrollIntoView({ block: 'start' });
    else end.current?.scrollIntoView({ block: 'end' });
  }, [messages, busy, failure]);

  const fail = (error: unknown, during: 'reply' | 'summary') => {
    if (!mounted.current) return;
    const code = failureCode(error);
    if (code === 'access_needed') onLockOut();
    setFailure({ code, during });
    setBusy('');
  };

  const reply = async (conversation: Message[]) => {
    setBusy('reply');
    setFailure(null);
    try {
      const answer = await sendChat(conversation, settings);
      if (!mounted.current) return;
      setMessages([...conversation, { role: 'ai', text: answer.reply }]);
      if (answer.urgency === 'emergency') setEmergency('');
      setBusy('');
    } catch (error) {
      fail(error, 'reply');
    }
  };

  const send = (event: FormEvent) => {
    event.preventDefault();
    if (!text.trim() || busy) return;
    const next: Message[] = [...messages, { role: 'user', text: text.trim() }];
    setMessages(next); // kept even if the AI fails, so "Try again" never loses it
    setText('');
    void reply(next);
  };

  const summarize = async () => {
    setBusy('summary');
    setFailure(null);
    try {
      const result = await makeReport(messages, settings.lang);
      if (mounted.current) onResult(result);
    } catch (error) {
      fail(error, 'summary');
    }
  };

  const waitingForAi = messages.at(-1)?.role === 'user';
  return (
    <Screen title={t.chat} onBack={onBack} actions={<>
      {messages.length > 0 && <button className="icon-button" disabled={Boolean(busy)} onClick={() => { newConversation(); setFailure(null); }} aria-label={t.newChat}><SquarePen aria-hidden /></button>}
      <button className="icon-button" disabled={Boolean(busy)} onClick={onVoice} aria-label={t.switchVoice}><Mic aria-hidden /></button>
    </>}>
      <div className="messages" aria-live="polite">
        <p className="message ai">{t.chatHello}</p>
        {messages.map((m, i) => <p key={i} className={`message ${m.role}`} dir="auto">{m.text}</p>)}
        {busy && <p className="status">{busy === 'reply' ? t.thinking : t.summarizing}</p>}
      </div>
      {emergency !== null && <Danger reason={emergency} />}
      {failure && (
        <div className="stack" ref={problem}>
          <FailureNotice code={failure.code} onRetry={() => (failure.during === 'reply' ? reply(messages) : summarize())} />
        </div>
      )}
      {!failure && !busy && waitingForAi && <button className="button" onClick={() => reply(messages)}>{t.retry}</button>}

      {messages.some((m) => m.role === 'ai') && !busy && <button className="button outline" onClick={summarize}>{t.summary}</button>}
      <p className="small center">{t.aiNote}</p>
      <div ref={end} />
      <form className="composer" onSubmit={send}>
        <input value={text} onChange={(e) => setText(e.target.value)} maxLength={1500} placeholder={t.messagePlaceholder} aria-label={t.message} dir="auto" />
        <button className="icon-button filled" disabled={!text.trim() || Boolean(busy)} aria-label={t.send}><SendHorizontal className="flip-send" aria-hidden /></button>
      </form>
    </Screen>
  );
}
