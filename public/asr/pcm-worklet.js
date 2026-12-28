/* Downsamples the mic to 16 kHz mono and posts 40 ms chunks. */
const TARGET_RATE = 16000;
const CHUNK = 640;

class PcmWorklet extends AudioWorkletProcessor {
  constructor() {
    super();
    this.step = sampleRate / TARGET_RATE;
    this.position = 0;
    this.sum = 0;
    this.count = 0;
    this.out = new Float32Array(CHUNK);
    this.length = 0;
  }

  process(inputs) {
    const input = inputs[0][0];
    if (!input) return true;
    // Averaging each window doubles as a cheap anti-alias filter.
    for (const sample of input) {
      this.sum += sample;
      this.count++;
      if (++this.position < this.step) continue;
      this.position -= this.step;
      this.out[this.length++] = this.sum / this.count;
      this.sum = this.count = 0;
      if (this.length === CHUNK) {
        this.port.postMessage(this.out.slice());
        this.length = 0;
      }
    }
    return true;
  }
}

registerProcessor("pcm", PcmWorklet);
