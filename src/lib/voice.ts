import type { LiveServerMessage, Session } from '@google/genai';
import { failureCode, getVoiceToken, type Failure } from './api';
import type { Lang, Message } from './types';

export type VoiceEnd = Failure | 'user' | 'mic_denied' | 'no_mic' | 'time_up' | 'lost';
export type VoiceState = 'asking_mic' | 'connecting' | 'listening' | 'speaking';

interface Events {
  onState(state: VoiceState): void;
  /** Words so far in the current turn. */
  onLive(user: string, ai: string): void;
  onMessages(messages: Message[]): void;
  onEmergency(reason: string): void;
  onEnd(reason: VoiceEnd): void;
}

const CONNECT_TIMEOUT = 15_000;

function toBase64(buffer: ArrayBuffer): string {
  let text = '';
  for (const byte of new Uint8Array(buffer)) text += String.fromCharCode(byte);
  return btoa(text);
}

function toSamples(base64: string): Float32Array<ArrayBuffer> {
  const bytes = Uint8Array.from(atob(base64), (c) => c.charCodeAt(0));
  const view = new DataView(bytes.buffer);
  const samples = new Float32Array(Math.floor(bytes.length / 2));
  for (let i = 0; i < samples.length; i++) samples[i] = view.getInt16(i * 2, true) / 32768;
  return samples;
}

/** One voice conversation. The browser talks straight to Gemini using a token that works once. */
export class VoiceCall {
  private stream?: MediaStream;
  private audio?: AudioContext;
  private session?: Session;
  private playing = new Set<AudioBufferSourceNode>();
  private playUntil = 0;
  private timers: number[] = [];
  private ended = false;
  private ready = false;
  private user = '';
  private ai = '';

  constructor(
    private lang: Lang,
    private events: Events,
  ) {}

  /** Must be called from a tap: phones only allow sound and the microphone then. */
  async start(): Promise<void> {
    try {
      this.events.onState('asking_mic');
      this.audio = new AudioContext();
      const resumed = this.audio.resume();
      if (!navigator.mediaDevices?.getUserMedia) return this.end('no_mic');

      const stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
      this.stream = stream;
      if (this.ended) return this.release(); // closed while the permission box was open
      stream.getAudioTracks()[0]?.addEventListener('ended', () => this.end('no_mic'));
      await resumed;

      this.events.onState('connecting');
      this.timers.push(window.setTimeout(() => !this.ready && this.end('lost'), CONNECT_TIMEOUT));
      const [{ GoogleGenAI, Modality }, access] = await Promise.all([import('@google/genai'), getVoiceToken(this.lang)]);
      if (this.ended) return;

      const client = new GoogleGenAI({ apiKey: access.token, httpOptions: { apiVersion: 'v1beta' } });
      const session = await client.live.connect({
        model: access.model,
        config: { responseModalities: [Modality.AUDIO] }, // the token already fixes the rest
        callbacks: {
          onmessage: (message) => void this.receive(message),
          onerror: () => this.end('lost'),
          onclose: () => this.end('lost'),
        },
      });
      this.session = session;
      if (this.ended) return session.close();
      this.timers.push(window.setTimeout(() => this.end('time_up'), access.minutes * 60_000));
    } catch (error) {
      const name = error instanceof DOMException ? error.name : '';
      if (name === 'NotAllowedError' || name === 'SecurityError') this.end('mic_denied');
      else if (name === 'NotFoundError' || name === 'NotReadableError') this.end('no_mic');
      else this.end(failureCode(error));
    }
  }

  end(reason: VoiceEnd): void {
    if (this.ended) return;
    this.ended = true;
    this.saveTurn();
    this.release();
    this.events.onEnd(reason);
  }

  private release(): void {
    this.timers.forEach(clearTimeout);
    this.stream?.getTracks().forEach((track) => track.stop()); // turns the phone's mic light off
    this.stopSound();
    try {
      this.session?.close();
    } catch {
      // already closed
    }
    if (this.audio && this.audio.state !== 'closed') void this.audio.close();
  }

  private async openMic(): Promise<void> {
    const audio = this.audio!;
    await audio.audioWorklet.addModule('/mic-worklet.js');
    if (this.ended) return;
    const node = new AudioWorkletNode(audio, 'mic-worklet', { numberOfOutputs: 1 });
    node.port.onmessage = ({ data }: MessageEvent<ArrayBuffer>) => {
      if (this.ended) return;
      this.session?.sendRealtimeInput({ audio: { data: toBase64(data), mimeType: 'audio/pcm;rate=16000' } });
    };
    audio.createMediaStreamSource(this.stream!).connect(node);
    node.connect(audio.destination); // silent, but some browsers need it to keep running
    this.events.onState('listening');
  }

  private async receive(message: LiveServerMessage): Promise<void> {
    if (this.ended) return;
    if (message.setupComplete && !this.ready) {
      this.ready = true;
      await this.openMic().catch(() => this.end('no_mic'));
    }

    for (const call of message.toolCall?.functionCalls ?? []) {
      if (call.name === 'show_emergency_help') this.events.onEmergency(String(call.args?.reason ?? ''));
      this.session?.sendToolResponse({
        functionResponses: [
          { id: call.id, name: call.name, response: { result: 'The ambulance button is on screen. Nobody has been called.' } },
        ],
      });
    }

    const content = message.serverContent;
    if (!content) return;
    this.user += content.inputTranscription?.text ?? '';
    this.ai += content.outputTranscription?.text ?? '';
    if (content.inputTranscription || content.outputTranscription) this.events.onLive(this.user, this.ai);
    if (content.interrupted) this.stopSound();
    for (const part of content.modelTurn?.parts ?? []) if (part.inlineData?.data) this.play(part.inlineData.data);
    if (content.turnComplete || content.interrupted) this.saveTurn();
  }

  private saveTurn(): void {
    const messages: Message[] = [];
    if (this.user.trim()) messages.push({ role: 'user', text: this.user.trim() });
    if (this.ai.trim()) messages.push({ role: 'ai', text: this.ai.trim() });
    this.user = '';
    this.ai = '';
    if (messages.length) this.events.onMessages(messages);
    this.events.onLive('', '');
  }

  private play(base64: string): void {
    const audio = this.audio!;
    const samples = toSamples(base64);
    if (!samples.length) return;
    const buffer = audio.createBuffer(1, samples.length, 24_000);
    buffer.copyToChannel(samples, 0);
    const source = audio.createBufferSource();
    source.buffer = buffer;
    source.connect(audio.destination);
    this.playUntil = Math.max(this.playUntil, audio.currentTime);
    source.start(this.playUntil);
    this.playUntil += buffer.duration;
    this.playing.add(source);
    this.events.onState('speaking');
    source.onended = () => {
      this.playing.delete(source);
      if (!this.ended && !this.playing.size) this.events.onState('listening');
    };
  }

  private stopSound(): void {
    for (const source of this.playing) {
      source.onended = null;
      source.stop();
    }
    const wasPlaying = this.playing.size > 0;
    this.playing.clear();
    this.playUntil = 0;
    if (wasPlaying && !this.ended) this.events.onState('listening');
  }
}
