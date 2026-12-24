import { MapPin } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';
import { useApp } from '../context';
import type { Condition } from '../lib/types';
import { ConditionQuestions, Danger, Details, inDanger, Screen } from '../parts';

// Only exists in `npm run dev`. Production builds drop it completely.
const RealCall = import.meta.env.DEV ? lazy(() => import('./RealCall')) : null;

interface Props {
  problem: string;
  condition: Condition;
  setCondition(value: Condition): void;
  onBack(): void;
}

export function CallScreen({ problem: first, condition, setCondition, onBack }: Props) {
  const { t, settings } = useApp();
  const [problem, setProblem] = useState(first);
  const [place, setPlace] = useState('');
  const [locating, setLocating] = useState<'' | 'busy' | 'failed'>('');
  const [practice, setPractice] = useState<'' | 'running' | 'done'>('');

  useEffect(() => {
    if (practice !== 'running') return;
    const timer = setTimeout(() => setPractice('done'), 12_000);
    return () => clearTimeout(timer);
  }, [practice]);

  const locate = () => {
    if (!navigator.geolocation) return setLocating('failed');
    setLocating('busy');
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        setPlace(`${coords.latitude.toFixed(5)}, ${coords.longitude.toFixed(5)}`);
        setLocating('');
      },
      () => setLocating('failed'),
      { enableHighAccuracy: true, timeout: 15_000 },
    );
  };

  const script = t.script({
    problem: problem.trim() || t.notDescribed,
    awake: t[condition.awake],
    breathing: t[condition.breathing],
    place: place.trim() || t.unknown,
  });
  const phone = settings.contactPhone.replace(/[^\d+]/g, '');

  return (
    <Screen title={t.callTitle} onBack={onBack}>
      {inDanger(condition) && <Danger />}
      <div className={`practice ${practice}`}>
        <strong>{t.simulated}</strong>
        <p className="script">{script}</p>
        <p className="small">{practice === 'done' ? t.practiceDone : t.simulatedText}</p>
      </div>
      <button className="button primary" onClick={() => setPractice(practice === 'running' ? 'done' : 'running')}>
        {practice === 'running' ? t.stopPractice : t.startPractice}
      </button>
      <Details title={t.changeDetails}>
        <label className="field">
          {t.sayProblem}
          <input value={problem} maxLength={300} onChange={(e) => setProblem(e.target.value)} dir="auto" />
        </label>
        <label className="field">
          {t.sayPlace}
          <input value={place} maxLength={200} onChange={(e) => setPlace(e.target.value)} dir="auto" />
        </label>
        <button className="text-button" onClick={locate} disabled={locating === 'busy'}><MapPin aria-hidden /> {locating === 'busy' ? t.locating : t.showLocation}</button>
        {locating === 'failed' && <p className="error" role="alert">{t.locationDenied}</p>}
        <p className="small">{t.locationPrivacy}</p>
        <ConditionQuestions value={condition} onChange={setCondition} />
      </Details>
      {RealCall && <Suspense><RealCall text={script} /></Suspense>}

      {phone && (
        <div className="stack">
          <h2>{t.contact}</h2>
          <div className="pair">
            <a className="button" href={`tel:${phone}`}>{t.callContact(settings.contactName || phone)}</a>
            <a className="button" href={`https://wa.me/${phone.replace(/\D/g, '')}?text=${encodeURIComponent(script)}`} target="_blank" rel="noreferrer">{t.whatsapp}</a>
          </div>
          <p className="small">{t.whatsappNote}</p>
        </div>
      )}
    </Screen>
  );
}
