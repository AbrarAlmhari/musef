import type { Lang } from './types';

export interface CallLine {
  who: 'operator' | 'caller';
  text: string;
}

/** Only voices that run on the device: online ones would send the location and condition to another company. */
const deviceVoice = (lang: Lang) =>
  window.speechSynthesis?.getVoices().find((v) => v.localService && v.lang.toLowerCase().startsWith(lang));

/** Plays a practice call on this device. It has no way to call anyone. */
export class PracticeCall {
  private audio?: AudioContext;
  private timers = new Set<number>();
  private stopped = false;
  /** What is being said now. */
  current?: SpeechSynthesisUtterance; // kept here, or Chrome can drop it before it ends

  constructor(private lang: Lang) {
    // Must run inside the tap: phones block sound that starts later unless some started here.
    if (window.speechSynthesis) {
      window.speechSynthesis.cancel();
      const silent = new SpeechSynthesisUtterance(' ');
      silent.volume = 0;
      window.speechSynthesis.speak(silent);
    }
    try {
      this.audio = new AudioContext();
      void this.audio.resume();
    } catch {
      // no ringing sound; the call still plays
    }
  }

  get hasVoice(): boolean {
    return Boolean(deviceVoice(this.lang));
  }

  /** Two ringing tones. */
  async ring(): Promise<void> {
    const { audio } = this;
    if (audio) {
      const tone = audio.createOscillator();
      const volume = audio.createGain();
      tone.frequency.value = 425;
      volume.gain.value = 0;
      for (const start of [0.1, 1.9]) {
        volume.gain.setValueAtTime(0.08, audio.currentTime + start);
        volume.gain.setValueAtTime(0, audio.currentTime + start + 1);
      }
      tone.connect(volume).connect(audio.destination);
      tone.start();
      tone.stop(audio.currentTime + 3);
    }
    await this.wait(3200);
  }

  /** Resolves true if the whole call played, false if it was stopped. */
  async play(lines: CallLine[], onLine: (count: number) => void): Promise<boolean> {
    for (let i = 0; i < lines.length && !this.stopped; i++) {
      onLine(i + 1);
      await this.say(lines[i]!);
      await this.wait(450);
    }
    const finished = !this.stopped;
    this.stop();
    return finished;
  }

  stop(): void {
    this.stopped = true;
    this.timers.forEach(clearTimeout);
    window.speechSynthesis?.cancel();
    if (this.audio && this.audio.state !== 'closed') void this.audio.close();
  }

  private say({ who, text }: CallLine): Promise<void> {
    const voice = deviceVoice(this.lang);
    if (!voice || this.stopped) return this.wait(Math.max(2000, text.length * 65)); // time to read it instead
    return new Promise((resolve) => {
      const speech = new SpeechSynthesisUtterance(text);
      this.current = speech;
      speech.voice = voice;
      speech.lang = voice.lang;
      speech.rate = 0.95;
      speech.pitch = who === 'operator' ? 1.25 : 0.9;
      speech.onend = speech.onerror = () => resolve();
      void this.wait(6000 + text.length * 160).then(resolve); // some phones never report the end
      window.speechSynthesis.speak(speech);
    });
  }

  private wait(ms: number): Promise<void> {
    if (this.stopped) return Promise.resolve();
    return new Promise((resolve) => {
      const timer = window.setTimeout(() => {
        this.timers.delete(timer);
        resolve();
      }, ms);
      this.timers.add(timer);
    });
  }
}
