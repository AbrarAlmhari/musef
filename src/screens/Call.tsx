import { House, MapPin, Phone, PhoneOff } from 'lucide-react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { useApp } from '../context';
import { PracticeCall, type CallLine } from '../lib/practice';
import type { Condition } from '../lib/types';
import { ConditionQuestions, Danger, Details, inDanger, Screen } from '../parts';

// Only exists in `npm run dev`. Production builds drop it completely.
const RealCall = import.meta.env.DEV ? lazy(() => import('./RealCall')) : null;

interface Props {
  problem: string;
  condition: Condition;
  setCondition(value: Condition): void;
  /** What was said, for the history. */
  onEnded(lines: CallLine[], problem: string): void;
  onBack(): void;
}

export function CallScreen({ problem: first, condition, setCondition, onEnded, onBack }: Props) {
  const { t, settings, country } = useApp();
  const [problem, setProblem] = useState(first);
  const [place, setPlace] = useState('');
  const [locating, setLocating] = useState<'' | 'busy' | 'failed'>('');
  const [coords, setCoords] = useState<{ lat: string; lon: string } | null>(null);
  const [practice, setPractice] = useState<'' | 'ringing' | 'talking' | 'done'>('');
  const [lines, setLines] = useState<CallLine[]>([]);
  const [silent, setSilent] = useState(false);
  const call = useRef<PracticeCall | null>(null);
  const said = useRef<CallLine[]>([]);
  const topic = useRef('');
  const last = useRef<HTMLDivElement>(null);

  useEffect(() => {
    window.speechSynthesis?.getVoices(); // the first call only starts loading them
    // Leaving, or tapping a real phone link, must silence the practice call at once.
    const stop = () => hangUp();
    const onClick = (event: MouseEvent) => {
      if ((event.target as Element).closest?.('a[href^="tel:"]')) hangUp();
    };
    window.addEventListener('pagehide', stop);
    document.addEventListener('click', onClick, true);
    return () => {
      window.removeEventListener('pagehide', stop);
      document.removeEventListener('click', onClick, true);
      stop();
    };
  }, []);
  useEffect(() => {
    if (lines.length) last.current?.scrollIntoView({ block: 'nearest' });
  }, [lines]);

  const locate = () =>
    new Promise<{ lat: string; lon: string } | null>((resolve) => {
      const failed = () => {
        setLocating('failed');
        resolve(null);
      };
      if (!navigator.geolocation) return failed();
      setLocating('busy');
      navigator.geolocation.getCurrentPosition(
        (position) => {
          const found = { lat: position.coords.latitude.toFixed(5), lon: position.coords.longitude.toFixed(5) };
          setCoords(found);
          setLocating('');
          resolve(found);
        },
        failed,
        { enableHighAccuracy: true, timeout: 15_000 },
      );
    });

  const describePlace = (at: typeof coords) => [place.trim(), at && t.coords(at.lat, at.lon)].filter(Boolean).join(settings.lang === 'ar' ? '، ' : ', ');

  const ended = () => {
    call.current = null;
    setPractice('done');
    if (said.current.length) onEnded(said.current, topic.current);
    said.current = [];
  };
  const hangUp = () => {
    if (!call.current) return;
    call.current.stop();
    ended();
  };
  const start = async () => {
    const next = new PracticeCall(settings.lang);
    topic.current = problem.trim();
    call.current = next;
    setLines([]);
    setPractice('ringing');
    const [at] = await Promise.all([coords ?? locate(), next.ring()]);
    if (call.current !== next) return; // stopped while ringing
    const all = t.callLines({ ...condition, problem: problem.trim(), place: describePlace(at), number: country.ambulance });
    setSilent(!next.hasVoice);
    setPractice('talking');
    if (await next.play(all, (count) => setLines((said.current = all.slice(0, count))))) ended();
  };
  const running = practice === 'ringing' || practice === 'talking';

  const script = t.script({
    problem: problem.trim() || t.notDescribed,
    awake: t[condition.awake],
    breathing: t[condition.breathing],
    place: describePlace(coords) || t.unknown,
  });
  const phone = settings.contactPhone.replace(/[^\d+]/g, '');

  return (
    <Screen title={t.callTitle} onBack={onBack}>
      {inDanger(condition) && <Danger />}
      <div className={`practice ${practice}`}>
        <strong>{t.simulated}</strong>
        {practice === '' && <p>{t.practiceIntro}</p>}
        {practice === 'ringing' && <p role="status">{locating === 'busy' ? t.locating : t.ringing}</p>}
        {lines.length > 0 && (
          <div className="messages">
            {lines.map((line, i) => (
              <div key={i} ref={i === lines.length - 1 ? last : undefined} className={`message ${line.who === 'caller' ? 'user' : 'ai'}`}>
                <span className="small">{line.who === 'caller' ? t.caller : t.operator}</span>
                <p>{line.text}</p>
              </div>
            ))}
          </div>
        )}
        {silent && lines.length > 0 && <p className="small">{t.noVoiceForLanguage}</p>}
        <p className="small">{practice === 'done' ? t.practiceDone : t.simulatedText}</p>
      </div>
      <button className={`button primary ${running ? 'stay' : ''}`} onClick={running ? hangUp : start}>
        {running ? <PhoneOff aria-hidden /> : <Phone aria-hidden />}
        {running ? t.stopPractice : t.startPractice}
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
        {settings.address.trim() && <button className="text-button" onClick={() => setPlace(settings.address.trim())}><House aria-hidden /> {t.useAddress}</button>}
        <button className="text-button" onClick={() => void locate()} disabled={locating === 'busy'}><MapPin aria-hidden /> {locating === 'busy' ? t.locating : t.showLocation}</button>
        {coords && <p className="small coords">{t.coords(coords.lat, coords.lon)}</p>}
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
