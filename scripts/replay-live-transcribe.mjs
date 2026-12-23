import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createServer } from 'node:http';
import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';

const LIVE_MODEL = 'gpt-live-transcribe';
const COMMITTED_MODEL = 'gpt-transcribe';
const RATE = 24000;
const BYTE_RATE = RATE * 2;
const PACKET_BYTES = BYTE_RATE * 0.04;
const ENDPOINT = 'wss://api.openai.com/v1/realtime?intent=transcription';

function deferred() {
  let resolve, reject;
  const promise = new Promise((ok, fail) => { resolve = ok; reject = fail; });
  return { promise, resolve, reject };
}

/** Reproduz a voz a 1× e só entrega fatos depois do final ordenado de cada turno. */
export async function replay(socket, pcm, { model = LIVE_MODEL, emit, signal, turnSeconds = 5.8, timeoutMs = 60000 } = {}) {
  if (model !== LIVE_MODEL && model !== COMMITTED_MODEL) throw new Error('Modelo de transcrição inválido.');
  const turnBytes = 2 * Math.round(turnSeconds * RATE);
  const minBytes = Math.round(BYTE_RATE * 0.12);
  if (!Buffer.isBuffer(pcm) || pcm.length < minBytes || pcm.length % 2 || !Number.isFinite(turnBytes) || turnBytes < minBytes) {
    throw new Error('PCM ou duração de turno inválida.');
  }
  const turns = [];
  for (let start = 0; start < pcm.length;) {
    const cut = start + turnBytes;
    const end = pcm.length - cut < minBytes ? pcm.length : cut;
    turns.push({ start, end, itemId: '' });
    start = end;
  }
  const ready = deferred();
  const done = deferred();
  const failed = deferred();
  const control = new AbortController();
  const finals = new Map();
  let acked = 0;
  let committed = 0;
  let delivered = 0;
  let audioStart;

  const send = (event) => socket.send(JSON.stringify(event));
  const fail = (reason) => {
    failed.reject(new Error(reason));
    control.abort();
  };
  const drain = () => {
    while (delivered < turns.length && finals.has(turns[delivered].itemId)) {
      const turn = turns[delivered];
      const { text, receivedAt } = finals.get(turn.itemId);
      finals.delete(turn.itemId);
      delivered += 1;
      emit({
        type: 'final', itemId: turn.itemId, text, receivedAt, deliveredAt: Date.now(),
        since: audioStart + turn.start / BYTE_RATE * 1000,
        voiceEnd: audioStart + turn.end / BYTE_RATE * 1000,
        closes: delivered === turns.length,
      });
    }
    if (delivered === turns.length) done.resolve();
  };

  const configure = () => send({
    type: 'session.update',
    session: { type: 'transcription', audio: { input: {
      format: { type: 'audio/pcm', rate: RATE },
      transcription: { model, languages: ['pt'], ...(model === LIVE_MODEL ? { delay: 'low' } : {}) },
      turn_detection: null,
    } } },
  });
  const onMessage = ({ data }) => {
    try {
      const event = JSON.parse(data);
      switch (event.type) {
        case 'session.updated':
          if (event.session?.audio?.input?.transcription?.model !== model) fail('O modelo solicitado não foi confirmado.');
          else ready.resolve();
          break;
        case 'input_audio_buffer.committed':
          if (acked >= committed || !event.item_id) { fail('Confirmação de áudio fora do protocolo.'); break; }
          turns[acked++].itemId = event.item_id;
          drain();
          break;
        case 'conversation.item.input_audio_transcription.delta':
          emit({ type: 'delta', itemId: event.item_id, text: event.delta, receivedAt: Date.now() });
          break;
        case 'conversation.item.input_audio_transcription.completed':
          if (!event.item_id || typeof event.transcript !== 'string') { fail('Transcrição final inválida.'); break; }
          finals.set(event.item_id, { text: event.transcript, receivedAt: Date.now() });
          drain();
          break;
        case 'conversation.item.input_audio_transcription.failed':
        case 'error':
          fail(`Falha Realtime (${event.error?.code || event.type}).`);
      }
    } catch {
      fail('Evento Realtime inválido.');
    }
  };
  const onError = () => fail('Falha ao conectar ao endpoint Realtime.');
  const onClose = () => { if (delivered < turns.length) fail('A sessão encerrou antes dos trechos finais.'); };
  const onAbort = () => fail('Replay cancelado.');
  const timer = setTimeout(() => fail('Tempo esgotado no replay Realtime.'), timeoutMs);
  socket.addEventListener('open', configure);
  socket.addEventListener('message', onMessage);
  socket.addEventListener('error', onError);
  socket.addEventListener('close', onClose);
  signal?.addEventListener('abort', onAbort, { once: true });
  try {
    if (signal?.aborted) onAbort();
    await Promise.race([ready.promise, failed.promise]);
    const start = performance.now();
    audioStart = Date.now();
    emit({ type: 'start', audioStart, duration: pcm.length / BYTE_RATE, model });
    for (const turn of turns) {
      for (let offset = turn.start; offset < turn.end; offset += PACKET_BYTES) {
        const end = Math.min(offset + PACKET_BYTES, turn.end);
        const sleep = start + end / BYTE_RATE * 1000 - performance.now();
        if (sleep > 0) await wait(sleep, undefined, { signal: control.signal });
        control.signal.throwIfAborted();
        send({ type: 'input_audio_buffer.append', audio: pcm.subarray(offset, end).toString('base64') });
      }
      committed += 1;
      send({ type: 'input_audio_buffer.commit' });
    }
    await Promise.race([done.promise, failed.promise]);
  } catch (error) {
    if (control.signal.aborted) await failed.promise;
    throw error;
  } finally {
    clearTimeout(timer);
    socket.removeEventListener('open', configure);
    socket.removeEventListener('message', onMessage);
    socket.removeEventListener('error', onError);
    socket.removeEventListener('close', onClose);
    signal?.removeEventListener('abort', onAbort);
    socket.close();
  }
}

function credential() {
  if (process.env.OPENAI_API_KEY) return process.env.OPENAI_API_KEY;
  if (process.platform === 'darwin') {
    try {
      return execFileSync('/usr/bin/security', ['find-generic-password', '-s', 'openai-api-key', '-w'],
        { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    } catch { /* O ambiente pode usar a variável de processo. */ }
  }
  throw new Error('Configure OPENAI_API_KEY ou o item openai-api-key do Keychain.');
}

function serve(wavPath, appOrigin, port) {
  const origin = new URL(appOrigin);
  if (origin.origin !== appOrigin || origin.protocol !== 'http:' || origin.hostname !== '127.0.0.1') {
    throw new Error('Informe a origem HTTP exata do app em 127.0.0.1.');
  }
  const key = credential();
  const model = process.env.SKETCH_REPLAY_TRANSCRIBE_MODEL || LIVE_MODEL;
  if (model !== LIVE_MODEL && model !== COMMITTED_MODEL) throw new Error('Modelo de transcrição inválido.');
  const hash = createHash('sha256').update(readFileSync(wavPath)).digest('hex');
  const pcm = execFileSync('ffmpeg', ['-v', 'error', '-i', wavPath, '-ac', '1', '-ar', String(RATE), '-f', 's16le', 'pipe:1'],
    { env: { PATH: process.env.PATH }, maxBuffer: 8 * 1024 * 1024 });
  if (pcm.length < BYTE_RATE * 0.2) throw new Error('WAV curto demais para a transcrição.');
  const server = createServer(async (req, res) => {
    if (req.url !== '/replay' || req.method !== 'POST') return res.writeHead(404).end();
    if (req.headers.origin !== appOrigin) return res.writeHead(403).end();
    res.writeHead(200, {
      'content-type': 'application/x-ndjson; charset=utf-8',
      'access-control-allow-origin': appOrigin,
      'cache-control': 'no-store',
    });
    res.flushHeaders();
    const abort = new AbortController();
    res.once('close', () => abort.abort());
    const emit = (event) => { if (!res.destroyed) res.write(`${JSON.stringify(event)}\n`); };
    try {
      const socket = new WebSocket(ENDPOINT, { headers: { Authorization: `Bearer ${key}` } });
      await replay(socket, pcm, { model, emit, signal: abort.signal });
      emit({ type: 'end', sha256: hash });
    } catch (error) {
      emit({ type: 'error', message: error.message });
    }
    res.end();
  });
  server.listen(port, '127.0.0.1', () => console.log(`Replay Realtime em http://127.0.0.1:${port}/replay`));
}

if (process.argv[1] && pathToFileURL(process.argv[1]).href === import.meta.url) {
  try {
    const [, , wav, origin = 'http://127.0.0.1:42180', port = '42172'] = process.argv;
    if (!wav) throw new Error('Uso: node scripts/replay-live-transcribe.mjs arquivo.wav [origem do app] [porta]');
    serve(wav, origin, Number(port));
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
