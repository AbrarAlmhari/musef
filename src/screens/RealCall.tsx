import { useEffect, useState } from 'react';
import { useApp } from '../context';

const FINAL = ['completed', 'busy', 'no-answer', 'canceled', 'failed', 'unknown'];

/** Local demo only. Shows the status Twilio reports, so a failed call is shown as failed. */
export default function RealCall({ text }: { text: string }) {
  const { t, settings } = useApp();
  const [enabled, setEnabled] = useState(false);
  const [call, setCall] = useState<{ id: string; status: string } | null>(null);

  useEffect(() => {
    fetch('/local/calls').then((r) => r.json()).then((r) => setEnabled(r.enabled === true), () => {});
  }, []);
  useEffect(() => {
    if (!call?.id || FINAL.includes(call.status)) return;
    const timer = setTimeout(async () => {
      const r = await fetch(`/local/call-status?id=${call.id}`).then((r) => r.json()).catch(() => null);
      setCall({ id: call.id, status: r?.status ?? 'unknown' });
    }, 2000);
    return () => clearTimeout(timer);
  }, [call]);

  const start = async () => {
    setCall({ id: '', status: 'starting' });
    const r = await fetch('/local/calls', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text, lang: settings.lang }),
    }).then((r) => r.json()).catch(() => null);
    setCall(r?.id ? r : { id: '', status: 'failed' });
  };

  if (!enabled) return null;
  return (
    <>
      <button className="button" onClick={start} disabled={Boolean(call && !FINAL.includes(call.status))}>{t.realCall}</button>
      {call && <p role="status">{t.realCallState[call.status] ?? t.realCallState.unknown}</p>}
    </>
  );
}
