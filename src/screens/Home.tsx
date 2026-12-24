import { Bookmark, Camera, ListChecks, MessageCircle, Mic, PhoneCall } from 'lucide-react';
import type { Page } from '../App';
import { useApp } from '../context';
import { Screen } from '../parts';

export function HomeScreen({ go }: { go(page: Page): void }) {
  const { t } = useApp();
  return (
    <Screen title={t.homeTitle}>
      <div className="kit">
        <button className="compartment wide" onClick={() => go('photo')}>
          <Camera aria-hidden />
          <span><strong>{t.photo}</strong>{t.photoText}</span>
        </button>
        <button className="compartment" onClick={() => go('voice')}>
          <Mic aria-hidden />
          <span><strong>{t.voice}</strong>{t.voiceText}</span>
        </button>
        <button className="compartment" onClick={() => go('chat')}>
          <MessageCircle aria-hidden />
          <span><strong>{t.chat}</strong>{t.chatText}</span>
        </button>
      </div>
      <div className="more-actions">
        <button className="row-button" onClick={() => go('advice')}>
          <ListChecks aria-hidden />
          <span><strong>{t.general}</strong>{t.generalText}</span>
        </button>
        <button className="row-button" onClick={() => go('call')}>
          <PhoneCall aria-hidden />
          <span><strong>{t.practice}</strong>{t.practiceText}</span>
        </button>
        <button className="row-button" onClick={() => go('saved')}>
          <Bookmark aria-hidden />
          <span><strong>{t.saved}</strong></span>
        </button>
      </div>
    </Screen>
  );
}
