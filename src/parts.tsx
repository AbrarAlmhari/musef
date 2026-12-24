import { ArrowRight, Phone, TriangleAlert } from 'lucide-react';
import { useEffect, useRef, type ReactNode } from 'react';
import { useApp } from './context';
import type { Failure } from './lib/api';
import type { Answer, Condition } from './lib/types';

/** Always on screen. The link opens the phone's dialer with the official number. */
export function EmergencyBar() {
  const { t, country } = useApp();
  return (
    <footer className="emergency-bar">
      <div className="call-row">
        <a className="button call" href={`tel:${country.ambulance}`}>
          <Phone aria-hidden />
          <span>{t.callAmbulance}</span> <bdi>{country.ambulance}</bdi>
        </a>
        {country.other && (
          <a className="button call-other" href={`tel:${country.other}`} aria-label={`${t.callAmbulance} ${country.other}`}>
            <bdi>{country.other}</bdi>
          </a>
        )}
      </div>
      <p>{country.code === 'XX' ? `${t.otherCountryNote} ${t.prototype}` : t.prototype}</p>
    </footer>
  );
}

export function Screen({ title, onBack, children }: { title: string; onBack?: () => void; children: ReactNode }) {
  const { t } = useApp();
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    heading.current?.focus({ preventScroll: true });
    heading.current?.closest('main')?.scrollTo(0, 0);
  }, []);
  return (
    <section className="screen">
      <div className="screen-head">
        {onBack && (
          <button className="icon-button" onClick={onBack} aria-label={t.back}>
            <ArrowRight className="flip" aria-hidden />
          </button>
        )}
        <h1 ref={heading} tabIndex={-1}>
          {title}
        </h1>
      </div>
      {children}
    </section>
  );
}

export function Danger({ reason }: { reason?: string }) {
  const { t, country } = useApp();
  return (
    <div className="danger" role="alert">
      <h2>
        <TriangleAlert aria-hidden /> {t.dangerTitle}
      </h2>
      {reason && <p dir="auto">{reason}</p>}
      <p>{t.dangerText}</p>
      <a className="button call" href={`tel:${country.ambulance}`}>
        <Phone aria-hidden />
        <span>{t.callAmbulance}</span> <bdi>{country.ambulance}</bdi>
      </a>
      <p className="small">{t.prototype}</p>
    </div>
  );
}

export function Advice({ heading = true }: { heading?: boolean }) {
  const { t } = useApp();
  return (
    <div className="card">
      {heading && <h2>{t.adviceTitle}</h2>}
      <ol className="plain-steps">
        {t.advice.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ol>
    </div>
  );
}

/** Shown for every AI failure: says what went wrong and falls back to fixed advice, never to an invented result. */
export function FailureNotice({ code, onRetry }: { code: Failure; onRetry?: () => void }) {
  const { t } = useApp();
  return (
    <>
      <div className="notice" role="alert">
        <h2>{t.failTitle}</h2>
        <p>{t.fail[code] ?? t.fail.ai_unavailable}</p>
        {onRetry && (
          <button className="button" onClick={onRetry}>
            {t.retry}
          </button>
        )}
      </div>
      <Advice />
    </>
  );
}

export function ConditionQuestions({ value, onChange }: { value: Condition; onChange(value: Condition): void }) {
  const { t } = useApp();
  const ask = (key: keyof Condition, question: string) => (
    <fieldset className="choice">
      <legend>{question}</legend>
      <div>
        {(['yes', 'no', 'unknown'] as Answer[]).map((answer) => (
          <label key={answer}>
            <input type="radio" name={key} checked={value[key] === answer} onChange={() => onChange({ ...value, [key]: answer })} />
            <span>{t[answer]}</span>
          </label>
        ))}
      </div>
    </fieldset>
  );
  return (
    <>
      {ask('awake', t.askAwake)}
      {ask('breathing', t.askBreathing)}
    </>
  );
}

export const inDanger = (c: Condition) => c.awake === 'no' || c.breathing === 'no';
