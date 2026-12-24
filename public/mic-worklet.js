/* Turns microphone sound into 16 kHz 16-bit audio, the format Gemini Live expects. */
class MicWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / 16000;
    this.position = 0;
    this.sum = 0;
    this.count = 0;
    this.out = new Int16Array(1600); // 100 ms
    this.filled = 0;
  }

  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    for (const sample of input) {
      this.sum += sample;
      this.count += 1;
      this.position += 1;
      if (this.position < this.step) continue;
      this.position -= this.step;
      const value = Math.max(-1, Math.min(1, this.sum / this.count));
      this.sum = 0;
      this.count = 0;
      this.out[this.filled++] = value * 32767;
      if (this.filled === this.out.length) {
        this.port.postMessage(this.out.slice().buffer);
        this.filled = 0;
      }
    }
    return true;
  }
}
registerProcessor('mic-worklet', MicWorklet);
