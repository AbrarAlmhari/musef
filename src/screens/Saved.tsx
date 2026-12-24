import { useState } from 'react';
import { useApp } from '../context';
import { loadSaved, removeSaved } from '../lib/store';
import type { Guidance } from '../lib/types';
import { Screen } from '../parts';

export function SavedScreen({ onBack, onOpen }: { onBack(): void; onOpen(g: Guidance): void }) {
  const { t, settings } = useApp();
  const [items, setItems] = useState(loadSaved);
  return (
    <Screen title={t.saved} onBack={onBack}>
      {!items.length && <p>{t.nothingSaved}</p>}
      {items.map((item) => (
        <div className="card" key={item.id}>
          <h2 dir="auto">{item.guidance.title}</h2>
          <p className="small">{new Date(item.date).toLocaleString(settings.lang === 'ar' ? 'ar-SA-u-ca-gregory' : 'en-GB', { dateStyle: 'medium', timeStyle: 'short' })}</p>
          <div className="pair">
            <button className="button" onClick={() => onOpen(item.guidance)}>{t.open}</button>
            <button className="button" onClick={() => { removeSaved(item.id); setItems(loadSaved()); }}>{t.remove}</button>
          </div>
        </div>
      ))}
    </Screen>
  );
}
