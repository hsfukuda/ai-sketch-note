import { createOciInference } from './oci-inference.mjs';
import { sseEvents } from './public/js/sse.js';

export const GPT_TRANSCRIBE = 'openai.gpt-transcribe';

export function createOciTranscriber(settings, fetcher) {
  const post = createOciInference(settings, fetcher);
  return async function transcribe(audio, signal, { onDelta, onUsage } = {}) {
    const form = new FormData();
    form.set('model', GPT_TRANSCRIBE);
    form.set('file', new Blob([audio], { type: 'audio/wav' }), 'fala.wav');
    if (onDelta) form.set('stream', 'true');
    const response = await post('/audio/transcriptions', form, signal);
    if (!response.ok) throw Object.assign(new Error(`HTTP ${response.status}`), { status: response.status });
    let output;
    if (response.headers.get('content-type')?.includes('text/event-stream')) {
      for await (const event of sseEvents(response.body)) {
        if (event.type === 'transcript.text.delta' && typeof event.delta === 'string') onDelta?.(event.delta);
        if (event.type === 'transcript.text.done') output = event;
        if (event.type === 'error') throw new Error('transcrição em streaming falhou');
      }
    } else output = await response.json();
    if (!output) throw new Error('transcrição em streaming incompleta');
    if (typeof output?.text !== 'string') throw new Error('resposta sem transcrição');
    if (output.model && ![GPT_TRANSCRIBE, 'gpt-transcribe'].includes(output.model)) {
      throw new Error('modelo inesperado na transcrição OCI');
    }
    const seconds = output.usage?.seconds;
    onUsage?.({ model: GPT_TRANSCRIBE, audioSeconds: Number.isFinite(seconds) ? seconds : (audio.length - 44) / 32000 });
    return output.text.trim().slice(0, 1000);
  };
}
