// AudioWorklet: corta a fala em trechos curtos e mantém um pouco do áudio antes da voz.
const PRE_ROLL = Math.round(sampleRate * 0.24);
const PAUSE = Math.round(sampleRate * 0.42);
const MIN_VOICE = Math.round(sampleRate * 0.12);

class AudioCapture extends AudioWorkletProcessor {
  constructor({ processorOptions } = {}) {
    super();
    const chunkMs = Math.min(5800, Math.max(1000, Number(processorOptions?.chunkMs) || 5800));
    this.maxSamples = Math.round(sampleRate * chunkMs / 1000);
    this.samples = new Float32Array(this.maxSamples + 256);
    this.before = new Float32Array(PRE_ROLL);
    this.beforeAt = 0;
    this.beforeLength = 0;
    this.length = 0;
    this.voice = 0;
    this.quiet = 0;
    this.endFrame = 0;
    this.generation = 0;
    this.stopped = false;
    this.port.onmessage = ({ data }) => {
      if (data?.type === 'reset') {
        this.generation = data.generation;
        this.length = this.voice = this.quiet = this.beforeAt = this.beforeLength = 0;
        return;
      }
      this.stopped = true;
      this.emit(true);
      this.port.postMessage({ stopped: true });
    };
  }

  emit(closes) {
    if (this.voice >= MIN_VOICE) {
      const samples = this.samples.slice(0, this.length);
      this.port.postMessage({ samples, closes, endFrame: this.endFrame, trailingSamples: this.quiet,
        generation: this.generation }, [samples.buffer]);
    }
    this.length = this.voice = this.quiet = 0;
  }

  process(inputs) {
    if (this.stopped) return false;
    const frame = inputs[0]?.[0];
    if (!frame?.length) return true;
    this.endFrame = currentFrame + frame.length;
    let energy = 0;
    for (const sample of frame) energy += sample * sample;
    const voiced = energy / frame.length >= 0.006 ** 2;
    if (!this.length && !voiced) {
      for (const sample of frame) {
        this.before[this.beforeAt] = sample;
        this.beforeAt = (this.beforeAt + 1) % PRE_ROLL;
      }
      this.beforeLength = Math.min(PRE_ROLL, this.beforeLength + frame.length);
      return true;
    }
    if (!this.length && this.beforeLength) {
      const start = (this.beforeAt - this.beforeLength + PRE_ROLL) % PRE_ROLL;
      for (let i = 0; i < this.beforeLength; i++) this.samples[i] = this.before[(start + i) % PRE_ROLL];
      this.length = this.beforeLength;
      this.beforeAt = this.beforeLength = 0;
    }
    this.samples.set(frame, this.length);
    this.length += frame.length;
    this.voice += voiced ? frame.length : 0;
    this.quiet = voiced ? 0 : this.quiet + frame.length;
    const closes = this.quiet >= PAUSE;
    if (closes || this.length >= this.maxSamples) this.emit(closes);
    return true;
  }
}

registerProcessor('sketchnote-capture', AudioCapture);
