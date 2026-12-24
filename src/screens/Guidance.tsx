import { Bookmark, BookmarkCheck, PhoneCall, Replace, Volume2, VolumeX } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useApp } from '../context';
import { failureCode, findAlternative, type Failure } from '../lib/api';
import { addSaved } from '../lib/store';
import type { Guidance } from '../lib/types';
import { Danger, Details, Screen } from '../parts';

interface Props {
  guidance: Guidance;
  onBack(): void;
  onChat(): void;
  onCall(): void;
}

export function GuidanceScreen({ guidance: g, onBack, onChat, onCall }: Props) {
  const { t } = useApp();
  const [step, setStep] = useState(-1);
  const [saved, setSaved] = useState<boolean | null>(null);

  if (step >= 0) return <Steps guidance={g} step={step} setStep={setStep} onDone={onBack} />;
  return (
    <Screen title={g.title} onBack={onBack} actions={
      <button className="icon-button" disabled={saved === true} onClick={() => setSaved(addSaved(g))} aria-label={saved ? t.savedDone : t.save}>
        {saved ? <BookmarkCheck aria-hidden /> : <Bookmark aria-hidden />}
      </button>
    }>
      {g.urgency === 'emergency' ? <Danger reason={g.reason} /> : (
        <div className={`urgency ${g.urgency}`}>
          <strong>{t.urgency[g.urgency]}</strong>
          <p>{g.reason}</p>
        </div>
      )}
      <p>{g.summary}</p>
      {g.steps.length ? (
        <button className="button primary" onClick={() => setStep(0)}>{t.startSteps}</button>
      ) : (
        <>
          <p className="small">{t.noSteps}</p>
          <button className="button primary" onClick={onChat}>{t.continueChat}</button>
        </>
      )}
      <List title={t.getHelpIf} items={g.getHelpIf} />
      <Details title={t.details}>
        <dl className="answers">
          <div><dt>{t.awake}</dt><dd>{t[g.awake]}</dd></div>
          <div><dt>{t.breathing}</dt><dd>{t[g.breathing]}</dd></div>
          <div><dt>{t.bleeding}</dt><dd>{t.bleedingValue[g.bleeding]}</dd></div>
        </dl>
        <List title={t.supplies} items={g.supplies} />
        <button className="text-button" onClick={onCall}><PhoneCall aria-hidden /> {t.practice}</button>
      </Details>
      <p className="small center">{t.aiNote}</p>
      {saved === false && <p className="error" role="alert">{t.saveFailed}</p>}
    </Screen>
  );
}

function List({ title, items }: { title: string; items: string[] }) {
  if (!items.length) return null;
  return (
    <div>
      <h2>{title}</h2>
      <ul className="facts">{items.map((item, i) => <li key={i}>{item}</li>)}</ul>
    </div>
  );
}

function Steps({ guidance: g, step, setStep, onDone }: { guidance: Guidance; step: number; setStep(n: number): void; onDone(): void }) {
  const { t, settings } = useApp();
  const [help, setHelp] = useState<{ step: number; text?: string; failure?: Failure } | null>(null);
  const [speaking, setSpeaking] = useState(false);
  const [noVoice, setNoVoice] = useState(false);
  const heading = useRef<HTMLParagraphElement>(null);
  const current = g.steps[step]!;
  const mine = help?.step === step ? help : null;

  const quiet = () => {
    window.speechSynthesis?.cancel();
    setSpeaking(false);
  };
  useEffect(() => {
    heading.current?.focus();
    return () => window.speechSynthesis?.cancel();
  }, [step]);

  const move = (next: number) => {
    quiet();
    setStep(next);
  };
  const read = () => {
    if (speaking) return quiet();
    const voice = window.speechSynthesis?.getVoices().find((v) => v.lang.toLowerCase().startsWith(settings.lang));
    if (!voice) return setNoVoice(true);
    const speech = new SpeechSynthesisUtterance([current, mine?.text].filter(Boolean).join('. '));
    speech.voice = voice;
    speech.lang = voice.lang;
    speech.rate = 0.95;
    speech.onend = speech.onerror = () => setSpeaking(false);
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(speech);
    setSpeaking(true);
  };
  const ask = async () => {
    setHelp({ step });
    try {
      const { alternative } = await findAlternative(g.title, current, settings.lang);
      setHelp((now) => (now?.step === step ? { step, text: alternative } : now));
    } catch (error) {
      setHelp((now) => (now?.step === step ? { step, failure: failureCode(error) } : now));
    }
  };

  return (
    <Screen title={g.title} onBack={() => move(step - 1)}>
      {g.urgency === 'emergency' && <p className="error strong">{t.urgency.emergency}</p>}
      <div className="tape" aria-hidden>{g.steps.map((_, i) => <span key={i} className={i <= step ? 'on' : ''} />)}</div>
      <p className="step-count" ref={heading} tabIndex={-1}>{t.step(step + 1, g.steps.length)}</p>
      <p className="step-text">{current}</p>
      <div className="step-tools">
        <button className="text-button" onClick={read}>{speaking ? <VolumeX aria-hidden /> : <Volume2 aria-hidden />}{speaking ? t.stopReading : t.readAloud}</button>
        <button className="text-button" onClick={ask} disabled={Boolean(mine && !mine.text && !mine.failure)}>
          <Replace aria-hidden />{mine && !mine.text && !mine.failure ? t.finding : t.missing}
        </button>
      </div>
      {noVoice && <p className="small" role="status">{t.noVoiceForLanguage}</p>}
      {mine?.text && <div className="card" role="status"><h2>{t.alternative}</h2><p>{mine.text}</p><p className="small">{t.aiNote}</p></div>}
      {mine?.failure && <p className="error" role="alert">{t.failTitle}. {t.fail[mine.failure]}</p>}
      <div className="step-nav">
        {step > 0 && <button className="button" onClick={() => move(step - 1)}>{t.previous}</button>}
        {step < g.steps.length - 1 ? (
          <button className="button primary" onClick={() => move(step + 1)}>{t.next}</button>
        ) : (
          <button className="button primary" onClick={() => { quiet(); onDone(); }}>{t.finish}</button>
        )}
      </div>
    </Screen>
  );
}
