import { useState } from 'react';
import { useApp } from '../context';
import { forgetAccess } from '../lib/api';
import { COUNTRIES, countryName } from '../lib/countries';
import { deleteEverything } from '../lib/store';
import type { Age } from '../lib/types';
import { Details, Screen } from '../parts';

export function CountrySelect() {
  const { t, settings, change } = useApp();
  return (
    <label className="field">
      {t.country}
      <select value={settings.country} onChange={(e) => change({ country: e.target.value })}>
        {[...COUNTRIES.map((c) => c.code), 'XX'].map((code) => (
          <option key={code} value={code}>{countryName(code, settings.lang, t.otherCountry)}</option>
        ))}
      </select>
    </label>
  );
}

export function SettingsScreen({ onBack, onDeleted }: { onBack(): void; onDeleted(): void }) {
  const { t, settings, country, change } = useApp();
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);

  const remove = async () => {
    if (!deleteEverything()) return setFailed(true);
    await forgetAccess().catch(() => {}); // clears the access cookie too
    onDeleted();
  };

  return (
    <Screen title={t.settings} onBack={onBack}>
      <CountrySelect />
      <a className="small" href={country.source} target="_blank" rel="noreferrer">{t.numbersSource}</a>

      <Details title={t.aboutYou}>
      <p className="small">{t.aboutYouText}</p>
      <label className="field">
        {t.age}
        <select value={settings.age} onChange={(e) => change({ age: e.target.value as Age })}>
          {Object.entries(t.ages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
        </select>
      </label>
      <label className="field">
        {t.health}
        <textarea rows={2} maxLength={400} value={settings.health} onChange={(e) => change({ health: e.target.value })} dir="auto" />
      </label>

      </Details>
      <Details title={t.contactTitle}>
      <p className="small">{t.contactText}</p>
      <label className="field">
        {t.contactName}
        <input maxLength={60} value={settings.contactName} onChange={(e) => change({ contactName: e.target.value })} dir="auto" autoComplete="off" />
      </label>
      <label className="field">
        {t.contactPhone}
        <input type="tel" maxLength={20} value={settings.contactPhone} onChange={(e) => change({ contactPhone: e.target.value })} dir="ltr" autoComplete="off" />
      </label>

      </Details>
      <Details title={t.yourData}>
      <p className="small">{t.yourDataText}</p>
      {asking ? (
        <div className="notice" role="alert">
          <p>{t.deleteConfirm}</p>
          <div className="pair">
            <button className="button destructive" onClick={remove}>{t.deleteYes}</button>
            <button className="button" onClick={() => setAsking(false)}>{t.cancel}</button>
          </div>
        </div>
      ) : (
        <button className="button destructive" onClick={() => setAsking(true)}>{t.deleteData}</button>
      )}
      {failed && <p className="error" role="alert">{t.deleteFailed}</p>}
      </Details>
    </Screen>
  );
}
