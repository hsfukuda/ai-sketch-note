import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { MultilingualListener } from '../public/js/multilingual.js';
import { sseEvents } from '../public/js/sse.js';
import { estimateSessionCost, tokenUsage } from '../public/js/session-cost.js';

const data = event => 'data: ' + JSON.stringify(event) + '\r\n\r\n';
const encoder = new TextEncoder();

function channel() {
  let controller;
  const stream = new ReadableStream({ start: value => { controller = value; } });
  return {
    response: new Response(stream, { headers: { 'content-type': 'text/event-stream' } }),
    send: event => controller.enqueue(encoder.encode(data(event))),
    close: () => controller.close(),
  };
}

test('leitor SSE aceita um evento repartido entre pacotes', async () => {
  const encoded = encoder.encode(data({ type: 'delta', delta: 'ação' }) + data({ type: 'final', text: 'ação concluída' }));
  const stream = new ReadableStream({
    start(controller) {
      for (let i = 0; i < encoded.length; i += 3) controller.enqueue(encoded.slice(i, i + 3));
      controller.close();
    },
  });
  const result = [];
  for await (const event of sseEvents(stream)) result.push(event);
  assert.deepEqual(result, [{ type: 'delta', delta: 'ação' }, { type: 'final', text: 'ação concluída' }]);
});

function listenerFor(channels, previews, final) {
  let at = 0;
  const listener = Object.assign(Object.create(MultilingualListener.prototype), {
    capture: { stream: true },
    diag: { results: 0, recovered: 0, empty: 0, dropped: 0 },
    api: async () => channels[at++].response,
    onInterim: text => previews.push(text),
    onWords: text => final.push(text),
  });
  listener.session = { requests: channels.map(() => ({ samples: new Float32Array(320), closes: true })),
    active: 0, generation: 0, abort: new AbortController() };
  return listener;
}

test('prévias chegam à legenda e só transcrições confirmadas entram no desenho, na ordem', async () => {
  const channels = [channel(), channel()];
  const previews = [];
  const final = [];
  const listener = listenerFor(channels, previews, final);
  listener._pump(listener.session);
  channels[1].send({ type: 'delta', delta: 'segundo provisório' });
  channels[1].send({ type: 'final', text: 'segundo confirmado' });
  channels[1].close();
  channels[0].send({ type: 'delta', delta: 'primeiro provisório' });
  await turn();
  assert.ok(previews.includes('primeiro provisório'));
  assert.ok(!previews.includes('segundo provisório'));
  assert.deepEqual(final, []);
  channels[0].send({ type: 'final', text: 'primeiro confirmado' });
  channels[0].close();
  await turn();
  assert.deepEqual(final, ['primeiro confirmado', 'segundo confirmado']);
});

test('uma prévia de transcrição interrompida nunca vira fato', async () => {
  const source = channel();
  const previews = [];
  const final = [];
  const listener = listenerFor([source], previews, final);
  listener._pump(listener.session);
  source.send({ type: 'delta', delta: 'cinco dias' });
  source.close();
  await turn();
  assert.ok(previews.includes('cinco dias'));
  assert.deepEqual(final.filter(Boolean), []);
  assert.equal(listener.diag.dropped, 1);
});

test('limpar o quadro descarta transcrições pendentes e aceita segmentos novos', async () => {
  const [old, fresh] = [channel(), channel()];
  const previews = [], final = [], messages = [];
  const listener = listenerFor([old, fresh], previews, final);
  const session = listener.session;
  session.requests.length = 1;
  session.capture = { port: { postMessage: message => messages.push(message) } };
  listener._pump(session);
  old.send({ type: 'delta', delta: 'prévia anterior' });
  await turn();
  assert.ok(previews.includes('prévia anterior'));

  const oldSignal = session.abort.signal;
  listener.discardPending();
  assert.ok(oldSignal.aborted);
  assert.equal(listener.session, session);
  assert.deepEqual(messages, [{ type: 'reset', generation: 1 }]);
  old.send({ type: 'final', text: 'fato da folha anterior' });
  old.close();
  session.requests.push({ samples: new Float32Array(320), closes: true });
  listener._pump(session);
  fresh.send({ type: 'final', text: 'fato da folha nova' });
  fresh.close();
  await turn();
  assert.deepEqual(final, ['fato da folha nova']);
  assert.equal(listener.diag.dropped, 0);
});

test('o AudioWorklet solta só amostras da nova geração após limpar a folha', async (t) => {
  const messages = [];
  let Processor;
  const globals = {
    sampleRate: 16000,
    currentFrame: 0,
    AudioWorkletProcessor: class { port = { postMessage: (message) => messages.push(message) }; },
    registerProcessor: (_name, type) => { Processor = type; },
  };
  for (const [key, value] of Object.entries(globals)) {
    const before = Object.getOwnPropertyDescriptor(globalThis, key);
    Object.defineProperty(globalThis, key, { configurable: true, writable: true, value });
    t.after(() => before ? Object.defineProperty(globalThis, key, before) : delete globalThis[key]);
  }
  await import('../public/js/audio-capture.js');
  const worklet = new Processor({ processorOptions: { chunkMs: 1000 } });
  const capture = value => {
    const frame = new Float32Array(128).fill(value);
    for (let i = 0; i < 16; i += 1) {
      worklet.process([[frame]]);
      globalThis.currentFrame += frame.length;
    }
  };
  capture(0.25);
  worklet.port.onmessage({ data: { type: 'reset', generation: 1 } });
  capture(-0.25);
  worklet.port.onmessage({ data: 'stop' });
  const [audio, stopped] = messages;
  assert.equal(audio.generation, 1);
  assert.equal(audio.samples.length, 2048);
  assert.ok(audio.samples.every(sample => sample === -0.25));
  assert.deepEqual(stopped, { stopped: true });
});

test('estimativa de sessão usa áudio cobrado, cache, escrita e saída sem duplicar raciocínio', () => {
  const usage = tokenUsage({
    service_tier: 'fast', usage: { total_tokens: 6150, input_tokens: 6000, output_tokens: 150,
      input_tokens_details: { cached_tokens: 5800, cache_write_tokens_details: { ttl_30m_tokens: 100, ttl_12h_tokens: 0 } },
      output_tokens_details: { reasoning_tokens: 30 } },
  }, 'openai.gpt-6.1-terra');
  const data = estimateSessionCost([
    { usage }, { usage: { model: 'openai.gpt-transcribe', audioSeconds: 6 } },
    { usage, cached: true }, { usage: { ...usage, model: 'outro' } },
  ]);
  assert.equal(data.priced, 2);
  assert.equal(data.unpriced, 1);
  assert.deepEqual(data.tokens, { total: 12300, reported: 12300, derived: 0, input: 12000, output: 300, cached: 11600 });
  assert.equal(data.audioSeconds, 6);
  assert.ok(Math.abs(data.usd - 0.00298) < 1e-10);
});

test('usa total_tokens do provedor e diferencia a soma derivada quando o campo falta', () => {
  const reported = tokenUsage({ usage: { total_tokens: 10 } }, 'outro');
  const derived = tokenUsage({ usage: { prompt_tokens: 12, completion_tokens: 3 } }, 'outro');
  const { tokens, unpriced } = estimateSessionCost([{ usage: reported }, { usage: derived }]);
  assert.deepEqual(tokens, { total: 25, reported: 10, derived: 15, input: 12, output: 3, cached: 0 });
  assert.equal(unpriced, 2);
});

test('estima as escritas de cache devolvidas pelo Sol na revisão', () => {
  const usage = tokenUsage({ service_tier: 'default', usage: {
    total_tokens: 1210, prompt_tokens: 1200, completion_tokens: 10,
    prompt_tokens_details: { cached_tokens: 1000, cache_write_tokens_details: { ttl_30m_tokens: 100, ttl_12h_tokens: 50 } },
  } }, 'openai.gpt-6.2-sol');
  const estimate = estimateSessionCost([{ usage }]);
  assert.equal(estimate.tokens.reported, 1210);
  assert.ok(Math.abs(estimate.usd - 0.0008) < 1e-10);
});
