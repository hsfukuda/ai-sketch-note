import { later, cancel } from './timer.js';
import { sseEvents } from './sse.js';

const RATE = 16000;
const MAX_PENDING = 8;
const CONCURRENCY = 2;
const NO_VOICE_MS = 8000;

function wav(samples) {
  const buffer = new ArrayBuffer(44 + samples.length * 2);
  const bytes = new DataView(buffer);
  const tag = (at, str) => [...str].forEach((ch, index) => bytes.setUint8(at + index, ch.charCodeAt(0)));
  tag(0, 'RIFF');
  bytes.setUint32(4, buffer.byteLength - 8, true);
  tag(8, 'WAVE');
  tag(12, 'fmt ');
  bytes.setUint32(16, 16, true);
  bytes.setUint16(20, 1, true); // PCM
  bytes.setUint16(22, 1, true); // mono
  bytes.setUint32(24, RATE, true);
  bytes.setUint32(28, RATE * 2, true);
  bytes.setUint16(32, 2, true);
  bytes.setUint16(34, 16, true);
  tag(36, 'data');
  bytes.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    bytes.setInt16(44 + i * 2, Math.round(Math.max(-1, Math.min(1, samples[i])) * 32767), true);
  }
  return buffer;
}

export class MultilingualListener {
  constructor({ api, onWords, onInterim, onState, onError, onNoVoice, onIssue, onTiming, capture = {} }) {
    Object.assign(this, { api, onWords, onInterim, onState, onError, onNoVoice, onIssue, onTiming, capture });
    this.supported = Boolean(navigator.mediaDevices?.getUserMedia && window.AudioContext && window.AudioWorkletNode);
    this.lang = 'auto';
    this.diag = { starts: 0, ends: 0, chunks: 0, empty: 0, recovered: 0, dropped: 0, results: 0, lastResult: 0, lastError: '', stuck: 0 };
  }

  async start() {
    if (!this.supported) { this.onError('capture-unsupported'); return; }
    if (this.session) this._dispose(this.session);
    const session = { requests: [], active: 0, generation: 0, abort: new AbortController() };
    this.session = session;
    this.onState(true);
    try {
      const context = session.context = new AudioContext({ sampleRate: RATE });
      await Promise.all([
        context.resume(),
        context.audioWorklet.addModule(new URL('./audio-capture.js', import.meta.url)),
        navigator.mediaDevices.getUserMedia({
          audio: { channelCount: 1, echoCancellation: false, noiseSuppression: false, autoGainControl: false },
        }).then((stream) => {
          if (this.session === session) session.stream = stream;
          else stream.getTracks().forEach((track) => track.stop());
        }),
      ]);
      if (this.session !== session) return;

      const capture = session.capture = new AudioWorkletNode(context, 'sketchnote-capture', {
        channelCount: 1, channelCountMode: 'explicit', processorOptions: { chunkMs: this.capture.chunkMs },
      });
      capture.onprocessorerror = () => this._fail(session, 'audio-capture');
      capture.port.onmessage = ({ data }) => {
        if (this.session !== session || session.closed) return;
        if (data.stopped) { this._closeAudio(session); this._pump(session); return; }
        if (data.generation !== session.generation) return;
        const { samples, closes, endFrame, trailingSamples = 0 } = data;
        if (session.voiceTimer) {
          cancel(session.voiceTimer);
          session.voiceTimer = null;
          this.onNoVoice?.(false);
        }
        this.diag.chunks += 1;
        if (session.requests.length >= MAX_PENDING) { this._drop('fila cheia'); return; }
        const capturedAt = Date.now();
        // O relógio do áudio evita atribuir ao falante o atraso da entrega pelo MessagePort.
        const cutAt = Number.isFinite(endFrame)
          ? capturedAt - Math.max(0, context.currentTime - endFrame / RATE) * 1000
          : capturedAt;
        session.requests.push({
          samples, closes, capturedAt,
          since: cutAt - samples.length / RATE * 1000,
          voiceEnd: cutAt - trailingSamples / RATE * 1000,
        });
        this._pump(session);
      };
      session.source = context.createMediaStreamSource(session.stream);
      session.source.connect(capture).connect(context.destination);
      for (const track of session.stream.getTracks()) {
        track.addEventListener('ended', () => this._fail(session, 'audio-capture'), { once: true });
      }
      this.diag.starts += 1;
      session.voiceTimer = later(() => {
        this.trace?.push([Date.now(), 'sem trecho de voz detectado', '']);
        this.onNoVoice?.(true);
      }, NO_VOICE_MS);
    } catch (err) {
      const errors = { NotAllowedError: 'not-allowed', NotFoundError: 'audio-capture', NotReadableError: 'audio-capture' };
      this._fail(session, errors[err.name] || 'capture-unsupported');
    }
  }

  stop() {
    const session = this.session;
    if (!session || session.stopping) return;
    if (!session.capture) { this._dispose(session); this.onState(false); return; }
    session.stopping = true;
    this.onState(false, true);
    session.capture.port.postMessage('stop');
    session.stream.getTracks().forEach((track) => track.stop());
    session.stopTimer = later(() => { this._closeAudio(session); this._pump(session); }, 1000);
  }

  /** Descarta a fila e o corte aberto da folha anterior, mantendo a captura ativa. */
  discardPending() {
    const session = this.session;
    if (!session?.capture) return;
    if (session.stopping || session.closed) { this._dispose(session); return; }
    session.generation += 1;
    session.requests.length = 0;
    session.abort.abort();
    session.abort = new AbortController();
    session.capture.port.postMessage({ type: 'reset', generation: session.generation });
    this.onInterim?.('');
  }

  _pump(session) {
    if (this.session !== session) return;
    while (session.requests[0]?.done) {
      const { text, closes, since, voiceEnd, dropped, capturedAt, sentAt, receivedAt, model, attempts, usage, firstDeltaAt } = session.requests.shift();
      this.onTiming?.({ voiceEnd, capturedAt, sentAt, receivedAt, deliveredAt: Date.now(), model, attempts, dropped, usage, firstDeltaAt });
      if (dropped) this.onWords('', true);
      if (text) {
        this.trace?.push([Date.now(), 'final multilíngue', text]);
        this.onWords(text, closes, since, voiceEnd);
      }
    }
    for (const job of session.requests) {
      if (session.active >= CONCURRENCY) break;
      if (job.samples) this._transcribe(session, job);
    }
    this.onInterim?.(session.requests[0]?.preview || '');
    if (session.closed && !session.requests.length) this._dispose(session);
  }

  async _transcribe(session, job) {
    session.active += 1;
    const sessionSignal = session.abort.signal;
    const obsolete = () => this.session !== session || sessionSignal.aborted;
    const samples = job.samples;
    job.samples = null;
    try {
      const body = wav(samples);
      job.sentAt = Date.now();
      const response = await this.api('/api/transcribe', {
        method: 'POST',
        headers: { 'content-type': 'audio/wav', ...(this.capture.stream ? { accept: 'text/event-stream' } : {}) },
        body,
        signal: AbortSignal.any([sessionSignal, AbortSignal.timeout(21000)]),
      });
      let result;
      if (response.headers.get('content-type')?.includes('text/event-stream')) {
        for await (const event of sseEvents(response.body)) {
          if (obsolete()) return;
          if (event.type === 'final' || event.type === 'error') { result = event; continue; }
          if (event.type === 'reset') job.preview = '';
          else if (event.type === 'delta' && typeof event.delta === 'string') {
            job.firstDeltaAt ??= Date.now();
            job.preview = `${job.preview || ''}${event.delta}`.slice(0, 1000);
          }
          if (session.requests[0] === job) this.onInterim?.(job.preview || '');
        }
      } else result = await response.json();
      const { text, recovered, model, attempts, usage, error } = result || {};
      job.model = model;
      job.attempts = attempts;
      job.usage = usage;
      if (!response.ok) throw new Error(`HTTP ${response.status}`);
      if (error) throw new Error(error);
      if (typeof text !== 'string') throw new Error('resposta sem texto');
      if (obsolete()) return;
      if (recovered) {
        this.diag.recovered += 1;
        this.trace?.push([Date.now(), 'trecho recuperado', 'segunda tentativa']);
      }
      this.diag.results += 1;
      if (!text) this.diag.empty += 1;
      this.diag.lastResult = Date.now();
      job.text = text;
      job.done = true;
    } catch (e) {
      if (obsolete()) return;
      job.done = job.dropped = true;
      this._drop(e.name === 'TimeoutError' ? 'tempo esgotado' : e.message);
    } finally {
      job.receivedAt = Date.now();
      session.active -= 1;
      this._pump(session);
    }
  }

  _drop(reason) {
    this.diag.dropped += 1;
    this.diag.lastError = 'transcription';
    this.trace?.push([Date.now(), 'trecho perdido', reason]);
    this.onIssue?.();
  }

  _closeAudio(session) {
    if (session.closed) return;
    session.closed = true;
    cancel(session.stopTimer);
    cancel(session.voiceTimer);
    if (session.voiceTimer) this.onNoVoice?.(false);
    session.stream?.getTracks().forEach((track) => track.stop());
    session.capture?.port.close();
    session.source?.disconnect();
    session.capture?.disconnect();
    session.context?.close().catch(() => {});
    if (session.capture) this.diag.ends += 1;
  }

  _dispose(session) {
    this.session = null;
    this.onInterim?.('');
    session.abort.abort();
    this._closeAudio(session);
    if (session.stopping) this.onState(false);
  }

  _fail(session, code) {
    if (this.session !== session) return;
    this.diag.lastError = code;
    this.trace?.push([Date.now(), 'erro', code]);
    this._dispose(session);
    this.onError(code);
  }
}
