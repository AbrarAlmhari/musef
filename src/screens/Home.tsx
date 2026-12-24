import { Camera, ChevronRight, HeartPulse, History, MessageCircle, Mic, PhoneCall, UserRound, type LucideIcon } from 'lucide-react';
import type { Page } from '../App';
import { useApp } from '../context';
import { Screen } from '../parts';

export function HomeScreen({ go }: { go(page: Page): void }) {
  const { t } = useApp();
  const tile = (page: Page, label: string, Icon: LucideIcon) => (
    <button className="tile" onClick={() => go(page)}>
      <span className="icon"><Icon aria-hidden /></span>
      {label}
    </button>
  );
  const row = (page: Page, label: string, Icon: LucideIcon) => (
    <button className="row" onClick={() => go(page)}>
      <Icon aria-hidden />
      <span>{label}</span>
      <ChevronRight className="chevron" aria-hidden />
    </button>
  );
  return (
    <Screen title={t.homeTitle}>
      <div className="tiles">
        {tile('photo', t.photo, Camera)}
        {tile('voice', t.voice, Mic)}
        {tile('chat', t.chat, MessageCircle)}
      </div>
      <div className="rows">
        {row('advice', t.general, HeartPulse)}
        {row('call', t.practice, PhoneCall)}
        {row('history', t.history, History)}
        {row('profile', t.profile, UserRound)}
      </div>
    </Screen>
  );
}
