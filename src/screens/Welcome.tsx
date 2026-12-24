import { useState, type FormEvent } from 'react';
import { useApp } from '../context';
import { enterCode, failureCode, type Failure } from '../lib/api';
import { Details, Screen } from '../parts';
import { CountrySelect } from './Settings';

export function WelcomeScreen() {
  const { t, change } = useApp();
  const [agreed, setAgreed] = useState(false);
  return (
    <Screen title={t.welcomeTitle}>
      <ul className="facts">
        {t.mainFacts.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
      <Details title={t.beforeTitle}>
        <ul className="facts small">
          {t.before.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </Details>
      <CountrySelect />
      <label className="check">
        <input type="checkbox" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
        <span>{t.agree}</span>
      </label>
      <button className="button primary" disabled={!agreed} onClick={() => change({ agreed: true })}>
        {t.start}
      </button>
    </Screen>
  );
}

export function CodeScreen({ waiting, onBack, onAllowed }: { waiting: boolean; onBack(): void; onAllowed(): void }) {
  const { t } = useApp();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    setBusy(true);
    setFailure(null);
    try {
      await enterCode(code);
      onAllowed();
    } catch (error) {
      setFailure(failureCode(error));
      setBusy(false);
    }
  };

  if (waiting) return <p className="status" role="status">{t.checking}</p>;
  return (
    <Screen title={t.codeTitle} onBack={onBack}>
      <p>{t.codeText}</p>
      <form onSubmit={submit} className="stack">
        <label className="field">
          {t.code}
          <input value={code} onChange={(e) => setCode(e.target.value)} dir="ltr" autoComplete="off" autoCapitalize="none" maxLength={200} required />
        </label>
        {failure && <p className="error" role="alert">{t.fail[failure]}</p>}
        <button className="button primary" disabled={busy || !code.trim()}>
          {busy ? t.checking : t.enter}
        </button>
      </form>
    </Screen>
  );
}
