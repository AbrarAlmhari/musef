import { Camera } from 'lucide-react';
import { useEffect, useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../context';
import { analyzePhoto, failureCode, type Failure } from '../lib/api';
import { fileToJpeg, toSmallJpeg } from '../lib/image';
import type { Condition, Guidance } from '../lib/types';
import { Advice, ConditionQuestions, Danger, FailureNotice, inDanger, Screen } from '../parts';

interface Props {
  condition: Condition;
  setCondition(value: Condition): void;
  onBack(): void;
  onResult(result: Guidance, photo: string, note: string): void;
  onChat(): void;
  onLockOut(): void;
}

export function PhotoScreen({ condition, setCondition, onBack, onResult, onChat, onLockOut }: Props) {
  const { t, settings } = useApp();
  const [asked, setAsked] = useState(false);
  const [photo, setPhoto] = useState('');
  const [note, setNote] = useState('');
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [problem, setProblem] = useState<'' | 'cameraDenied' | 'cameraMissing' | 'badPhoto'>('');
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<Failure | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const picker = useRef<HTMLInputElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => void (mounted.current = false);
  }, []);
  useEffect(() => {
    if (video.current) video.current.srcObject = stream;
    return () => stream?.getTracks().forEach((track) => track.stop());
  }, [stream]);

  const openCamera = async () => {
    setProblem('');
    try {
      const next = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment', width: { ideal: 1280 } } });
      if (mounted.current) setStream(next);
      else next.getTracks().forEach((track) => track.stop());
    } catch (error) {
      setProblem(error instanceof DOMException && error.name === 'NotAllowedError' ? 'cameraDenied' : 'cameraMissing');
    }
  };

  const takePhoto = () => {
    try {
      setPhoto(toSmallJpeg(video.current!, video.current!.videoWidth, video.current!.videoHeight));
      setStream(null);
    } catch {
      setProblem('badPhoto');
    }
  };

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setProblem('');
    try {
      setPhoto(await fileToJpeg(file));
      setStream(null);
    } catch {
      setProblem('badPhoto');
    }
  };

  const analyze = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const result = await analyzePhoto(photo, note, condition, settings);
      if (mounted.current) onResult(result, photo, note.trim());
    } catch (error) {
      if (!mounted.current) return;
      const code = failureCode(error);
      if (code === 'access_needed') onLockOut();
      setFailure(code);
      setBusy(false);
    }
  };

  if (!asked) {
    const danger = inDanger(condition);
    return (
      <Screen key="condition" title={t.conditionTitle} onBack={onBack}>
        {danger && <Danger />}
        <ConditionQuestions value={condition} onChange={setCondition} />
        <button className={danger ? 'button' : 'button primary'} onClick={() => setAsked(true)}>{danger ? t.continueAnyway : t.next1}</button>
        {danger && <Advice />}
      </Screen>
    );
  }

  return (
    <Screen key="photo" title={t.addPhoto} onBack={() => { setStream(null); setAsked(false); }}>
      {photo ? (
        <img className="photo" src={`data:image/jpeg;base64,${photo}`} alt={t.photoAlt} />
      ) : (
        stream && <video className="photo" ref={video} autoPlay playsInline muted />
      )}
      {problem && <p className="error" role="alert">{t[problem]}</p>}

      {stream && !photo ? (
        <button className="button primary" onClick={takePhoto}>{t.takePhoto}</button>
      ) : photo ? (
        <button className="text-button" disabled={busy} onClick={() => { setPhoto(''); setFailure(null); }}>{t.retake}</button>
      ) : (
        <div className="stack">
          <span className="big-icon"><Camera aria-hidden /></span>
          <button className="button primary" onClick={openCamera}>{t.openCamera}</button>
          <button className="button" onClick={() => picker.current?.click()}>{t.choosePhoto}</button>
        </div>
      )}
      <input ref={picker} type="file" accept="image/*" hidden onChange={choosePhoto} />
      <p className="small">{t.photoPrivacy}</p>
      {problem && <button className="button" onClick={onChat}>{t.continueChat}</button>}

      {photo && (
        <>
          <label className="field">
            {t.note}
            <input value={note} maxLength={600} placeholder={t.notePlaceholder} onChange={(e) => setNote(e.target.value)} dir="auto" />
          </label>
          <button className="button primary" disabled={busy} onClick={analyze}>{busy ? t.analyzing : t.analyze}</button>
        </>
      )}
      {failure && <FailureNotice code={failure} />}
    </Screen>
  );
}
