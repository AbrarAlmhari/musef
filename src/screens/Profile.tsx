import { UserRound } from 'lucide-react';
import { useRef, useState, type ChangeEvent } from 'react';
import { useApp } from '../context';
import { fileToJpeg, PROFILE_SIDE } from '../lib/image';
import type { Age, Gender, Settings } from '../lib/types';
import { Details, Screen } from '../parts';

type TextKey = 'name' | 'health' | 'medications' | 'address' | 'contactName' | 'contactPhone';

export function ProfileScreen({ onBack }: { onBack(): void }) {
  const { t, settings, change } = useApp();
  const picker = useRef<HTMLInputElement>(null);
  const [badPhoto, setBadPhoto] = useState(false);

  const choosePhoto = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    setBadPhoto(false);
    try {
      change({ photo: await fileToJpeg(file, PROFILE_SIDE) });
    } catch {
      setBadPhoto(true);
    }
  };
  const input = (key: TextKey, label: string, max: number, props: { type?: string; dir?: string } = {}) => (
    <label className="field">
      {label}
      <input maxLength={max} value={settings[key]} onChange={(e) => change({ [key]: e.target.value } as Partial<Settings>)} dir="auto" autoComplete="off" {...props} />
    </label>
  );

  return (
    <Screen title={t.profile} onBack={onBack}>
      <p className="small">{t.profileText}</p>
      <div className="profile-photo">
        {settings.photo ? <img src={`data:image/jpeg;base64,${settings.photo}`} alt={t.profilePhoto} /> : <span><UserRound aria-hidden /></span>}
        <div>
          <button className="text-button" onClick={() => picker.current?.click()}>{settings.photo ? t.retake : t.addProfilePhoto}</button>
          {settings.photo && <button className="text-button" onClick={() => change({ photo: '' })}>{t.remove}</button>}
        </div>
      </div>
      <input ref={picker} type="file" accept="image/*" hidden onChange={choosePhoto} />
      {badPhoto && <p className="error" role="alert">{t.badPhoto}</p>}

      {input('name', t.yourName, 60)}
      <Details title={t.healthTitle}>
        <p className="small">{t.healthText}</p>
        <label className="field">
          {t.age}
          <select value={settings.age} onChange={(e) => change({ age: e.target.value as Age })}>
            {Object.entries(t.ages).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        <label className="field">
          {t.health}
          <textarea rows={2} maxLength={230} value={settings.health} onChange={(e) => change({ health: e.target.value })} dir="auto" />
        </label>
        {input('medications', t.medications, 150)}
      </Details>
      <Details title={t.moreAboutYou}>
        <label className="field">
          {t.gender}
          <select value={settings.gender} onChange={(e) => change({ gender: e.target.value as Gender })}>
            {Object.entries(t.genders).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
          </select>
        </label>
        {input('address', t.address, 200)}
        <p className="small">{t.addressText}</p>
      </Details>
      <Details title={t.contactTitle}>
        <p className="small">{t.contactText}</p>
        {input('contactName', t.contactName, 60)}
        {input('contactPhone', t.contactPhone, 20, { type: 'tel', dir: 'ltr' })}
      </Details>
    </Screen>
  );
}
