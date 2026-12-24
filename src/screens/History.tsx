import { Camera, ChevronRight, Download, MessageCircle, Mic, PhoneCall, type LucideIcon } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context';
import { historyAsText, loadHistory, removeFromHistory } from '../lib/store';
import type { Guidance, Lang, Record, RecordKind } from '../lib/types';
import { Danger, Screen } from '../parts';

const ICONS: { [K in RecordKind]: LucideIcon } = { photo: Camera, chat: MessageCircle, voice: Mic, call: PhoneCall };

const when = (date: string, lang: Lang) =>
  new Date(date).toLocaleString(lang === 'ar' ? 'ar-SA-u-ca-gregory-nu-latn' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' });

export function HistoryScreen({ onBack, onOpen }: { onBack(): void; onOpen(id: string): void }) {
  const { t, settings } = useApp();
  const [items] = useState(loadHistory);
  const [search, setSearch] = useState('');
  const [kind, setKind] = useState<RecordKind | ''>('');

  const words = search.trim().toLowerCase();
  const shown = items.filter(
    (item) =>
      (!kind || item.kind === kind) &&
      (!words || [item.title, item.note, item.guidance?.summary, ...(item.messages ?? []).map((m) => m.text)].join(' ').toLowerCase().includes(words)),
  );

  const download = () => {
    const url = URL.createObjectURL(new Blob(['\uFEFF', historyAsText(items, t, (d) => when(d, settings.lang))], { type: 'text/plain;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `musef-${new Date().toISOString().slice(0, 10)}.txt`;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
  };

  return (
    <Screen title={t.history} onBack={onBack} actions={
      items.length > 0 && <button className="icon-button" onClick={download} aria-label={t.download}><Download aria-hidden /></button>
    }>
      {!settings.history && <p className="notice">{t.historyOff}</p>}
      {!items.length ? (
        <p className="empty">{t.historyEmpty}</p>
      ) : (
        <>
          <label className="field">
            {t.search}
            <input type="search" value={search} onChange={(e) => setSearch(e.target.value)} dir="auto" />
          </label>
          <div className="chips" role="group" aria-label={t.filter}>
            {(['', 'photo', 'chat', 'voice', 'call'] as const).map((k) => (
              <button key={k} className="chip" aria-pressed={kind === k} onClick={() => setKind(k)}>{k ? t.kinds[k] : t.all}</button>
            ))}
          </div>
          {!shown.length && <p className="empty">{t.noResults}</p>}
          {shown.length > 0 && (
            <div className="rows">
              {shown.map((item) => {
                const Icon = ICONS[item.kind];
                return (
                  <button className="row" key={item.id} onClick={() => onOpen(item.id)}>
                    {item.photo ? <img className="thumb" src={`data:image/jpeg;base64,${item.photo}`} alt="" /> : <span className="thumb"><Icon aria-hidden /></span>}
                    <span className="row-text">
                      <strong dir="auto">{item.title || t.practice}</strong>
                      <span className="small">{t.kinds[item.kind]}{settings.lang === 'ar' ? '، ' : ', '}{when(item.date, settings.lang)}</span>
                    </span>
                    <ChevronRight className="chevron" aria-hidden />
                  </button>
                );
              })}
            </div>
          )}
        </>
      )}
    </Screen>
  );
}

interface RecordProps {
  id: string;
  onBack(): void;
  onSteps(guidance: Guidance): void;
  onContinue(record: Record): void;
  onRemoved(id: string): void;
}

export function RecordScreen({ id, onBack, onSteps, onContinue, onRemoved }: RecordProps) {
  const { t, settings } = useApp();
  const [item] = useState(() => loadHistory().find((r) => r.id === id));
  const [asking, setAsking] = useState(false);
  if (!item) return <Screen title={t.history} onBack={onBack}><p className="empty">{t.historyEmpty}</p></Screen>;

  const g = item.guidance;
  return (
    <Screen title={item.title || t.practice} onBack={onBack}>
      <p className="small">{t.kinds[item.kind]}{settings.lang === 'ar' ? '، ' : ', '}{when(item.date, settings.lang)}</p>
      {item.photo && <img className="photo" src={`data:image/jpeg;base64,${item.photo}`} alt={t.photoAlt} />}
      {item.note && <p dir="auto">{item.note}</p>}
      {g && (
        <>
          {g.urgency === 'emergency' ? <Danger reason={g.reason} /> : (
            <div className={`urgency ${g.urgency}`}><strong>{t.urgency[g.urgency]}</strong><p dir="auto">{g.reason}</p></div>
          )}
          <p dir="auto">{g.summary}</p>
          <button className="button primary" onClick={() => onSteps(g)}>{t.openGuidance}</button>
        </>
      )}
      {item.messages && (
        <>
          <h2>{t.conversation}</h2>
          <div className="messages">
            {item.messages.map((m, i) => <p key={i} className={`message ${m.role}`} dir="auto">{m.text}</p>)}
          </div>
          <button className="button outline" onClick={() => onContinue(item)}>{t.continueThis}</button>
        </>
      )}
      {item.lines && (
        <div className="practice">
          <strong>{t.simulated}</strong>
          <div className="messages">
            {item.lines.map((line, i) => (
              <div key={i} className={`message ${line.who === 'caller' ? 'user' : 'ai'}`}>
                <span className="small">{line.who === 'caller' ? t.caller : t.operator}</span>
                <p dir="auto">{line.text}</p>
              </div>
            ))}
          </div>
          <p className="small">{t.practiceDone}</p>
        </div>
      )}
      {asking ? (
        <div className="notice" role="alert">
          <p>{t.removeConfirm}</p>
          <div className="pair">
            <button className="button destructive" onClick={() => { removeFromHistory(item.id); onRemoved(item.id); }}>{t.deleteYes}</button>
            <button className="button" onClick={() => setAsking(false)}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <button className="button destructive" onClick={() => setAsking(true)}>{t.removeRecord}</button>
      )}
    </Screen>
  );
}
