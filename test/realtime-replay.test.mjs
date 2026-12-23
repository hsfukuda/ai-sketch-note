import assert from 'node:assert/strict';
import test from 'node:test';
import { replay } from '../scripts/replay-live-transcribe.mjs';

class FixtureSocket extends EventTarget {
  constructor(respond) {
    super();
    this.sent = [];
    this.respond = respond;
    queueMicrotask(() => this.dispatchEvent(new Event('open')));
  }

  send(json) {
    const event = JSON.parse(json);
    this.sent.push(event);
    this.respond(event, this);
  }

  message(event) {
    this.dispatchEvent(new MessageEvent('message', { data: JSON.stringify(event) }));
  }

  close() { this.closed = true; }
}

test('transmite em PCM e entrega os finais na ordem dos turnos confirmados', async () => {
  const pcm = Buffer.alloc(24000 * 2 * 0.24, 8);
  const events = [];
  let committed = 0;
  const socket = new FixtureSocket((event, fixture) => {
    if (event.type === 'session.update') fixture.message({ type: 'session.updated', session: event.session });
    if (event.type !== 'input_audio_buffer.commit') return;
    const id = String(++committed);
    fixture.message({ type: 'input_audio_buffer.committed', item_id: id });
    if (id === '2') {
      fixture.message({ type: 'conversation.item.input_audio_transcription.completed', item_id: '2', transcript: 'segundo turno' });
      fixture.message({ type: 'conversation.item.input_audio_transcription.completed', item_id: '1', transcript: 'primeiro turno' });
    }
  });
  await replay(socket, pcm, { emit: (event) => events.push(event), turnSeconds: 0.12 });
  const audio = socket.sent.filter((event) => event.type === 'input_audio_buffer.append');
  assert.deepEqual(Buffer.concat(audio.map(({ audio }) => Buffer.from(audio, 'base64'))), pcm);
  const { input } = socket.sent[0].session.audio;
  assert.deepEqual(input.transcription, { model: 'gpt-live-transcribe', languages: ['pt'], delay: 'low' });
  assert.equal(input.format.rate, 24000);
  assert.equal(input.turn_detection, null);
  assert.deepEqual(events.filter(({ type }) => type === 'final').map(({ text, closes }) => [text, closes]), [
    ['primeiro turno', false], ['segundo turno', true],
  ]);
  assert.equal(socket.closed, true);
});

test('um erro de sessão encerra o replay antes do primeiro pacote de áudio', async () => {
  const socket = new FixtureSocket((event, fixture) => {
    assert.equal(event.type, 'session.update');
    fixture.message({ type: 'error', error: { code: 'model_not_available' } });
  });
  await assert.rejects(replay(socket, Buffer.alloc(12000), { emit: assert.fail }), /model_not_available/);
  assert.equal(socket.closed, true);
});

test('GPT-Transcribe recebe o turno confirmado com os parâmetros do modelo', async () => {
  const socket = new FixtureSocket((event, fixture) => {
    if (event.type === 'session.update') fixture.message({ type: 'session.updated', session: event.session });
    if (event.type !== 'input_audio_buffer.commit') return;
    fixture.message({ type: 'input_audio_buffer.committed', item_id: 'a' });
    fixture.message({ type: 'conversation.item.input_audio_transcription.completed', item_id: 'a', transcript: 'um fato' });
  });
  const events = [];
  await replay(socket, Buffer.alloc(6000, 1), { model: 'gpt-transcribe', emit: (event) => events.push(event) });
  assert.deepEqual(socket.sent[0].session.audio.input.transcription, { model: 'gpt-transcribe', languages: ['pt'] });
  assert.equal(events[0].model, 'gpt-transcribe');
  assert.equal(events[1].text, 'um fato');
});
