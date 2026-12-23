import assert from 'node:assert/strict';
import test from 'node:test';
import http from 'node:http';
import { spawn } from 'node:child_process';
import { setTimeout as wait } from 'node:timers/promises';

const listen = server => new Promise(resolve => server.listen(0, '127.0.0.1', () => resolve(server.address().port)));
const shutdown = server => new Promise(resolve => server.close(resolve));

test('Terra via Responses no desenho, Sol via Chat na revisão e fallback em resposta incompleta', async (t) => {
  const calls = [];
  const upstream = http.createServer(async (req, res) => {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks));
    calls.push({ path: req.url, body });
    const message = JSON.stringify(body.messages?.[1]?.content === 'Figura para teste'
      ? { draw: ['M 0 0 L 10 10'] }
      : { ops: [{ op: 'scene', label: 'Entrega em sete dias', fact: true, sources: ['fala-1'] }] });
    const usage = req.url === '/responses' ? { input_tokens: 800, output_tokens: 45, total_tokens: 845 }
      : { prompt_tokens: 800, completion_tokens: 45, total_tokens: 845 };
    const response = req.url === '/responses'
      ? { model: body.model, status: body.input[1].content.includes('retorno incompleto') ? 'incomplete' : 'completed',
        service_tier: 'fast', output: [{ type: 'message', role: 'assistant', content: [{ type: 'output_text', text: message }] }], usage }
      : { model: body.model, service_tier: 'default', choices: [{ finish_reason: 'stop', message: { content: message } }], usage };
    res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify(response));
  });
  const providerPort = await listen(upstream);
  t.after(() => shutdown(upstream));

  const candidate = http.createServer();
  const appPort = await listen(candidate);
  await shutdown(candidate);
  const base = 'http://127.0.0.1:' + providerPort;
  const app = 'http://127.0.0.1:' + appPort;
  const proc = spawn(process.execPath, ['server.mjs'], {
    env: { ...process.env, PORT: String(appPort), HOST: '127.0.0.1', OCI_GENAI_API_KEY: 'local-test',
      APP_PASSWORD_HASH: '', REQUIRE_PASSWORD: '0', OCI_SKETCH_REGION: '',
      SKETCH_LLM_BASE_URL: base, SKETCH_RESPONSES_URL: base + '/responses',
      SKETCH_MULTILINGUAL_MODEL: 'openai.gpt-6.1-terra', SKETCH_MULTILINGUAL_API: 'responses',
      SKETCH_MULTILINGUAL_EFFORT: 'low', SKETCH_MULTILINGUAL_SERVICE_TIER: 'fast',
      SKETCH_MODEL: 'openai.gpt-4.1', SKETCH_SPEECH_MODEL: 'google.gemini-2.5-flash',
      REVIEW_MODEL: 'openai.gpt-6.2-sol', REVIEW_EFFORT: 'low' },
    stdio: 'ignore',
  });
  t.after(() => proc.kill());
  let config;
  for (let i = 0; i < 35; i++) {
    try {
      config = await (await fetch(app + '/api/config', { signal: AbortSignal.timeout(500) })).json();
      break;
    } catch { await wait(40); }
  }
  assert.equal(config?.sketchModels[0].api, 'responses');
  const post = async (route, input) => {
    const r = await fetch(app + route, { method: 'POST', headers: { 'content-type': 'application/json' },
      body: JSON.stringify(input), signal: AbortSignal.timeout(4500) });
    assert.equal(r.status, 200);
    return r.json();
  };
  const segments = [{ id: 'fala-1', text: 'A entrega leva sete dias.' }];
  const sketch = await post('/api/sketch', { multilingual: true, chunk: segments[0].text, segments });
  assert.equal(sketch.api, 'responses');
  assert.equal(sketch.usage.output, 45);
  assert.equal(sketch.usage.totalTokens, 845);
  assert.equal(sketch.attempts.length, 1);
  assert.deepEqual(calls[0].body.reasoning, { effort: 'low' });
  assert.deepEqual(calls[0].body.text, { format: { type: 'json_object' } });
  assert.equal(calls[0].body.service_tier, 'fast');
  assert.equal(calls[0].body.store, false);
  assert.deepEqual(JSON.parse(calls[0].body.input[1].content).confirmedSegments, segments);
  await post('/api/review', { transcript: segments[0].text, segments });
  assert.equal(calls[1].path, '/chat/completions');
  assert.equal(calls[1].body.model, 'openai.gpt-6.2-sol');
  const recovered = await post('/api/sketch', { multilingual: true, chunk: 'retorno incompleto' });
  assert.equal(recovered.model, 'openai.gpt-4.1');
  assert.equal(recovered.api, 'chat');
  assert.equal(recovered.attempts.length, 2);
  assert.ok(recovered.attempts[0].usage);
  const figure = await post('/api/draw', { thing: 'Figura para teste' });
  const cached = await post('/api/draw', { thing: 'Figura para teste' });
  assert.deepEqual(figure.draw, cached.draw);
  assert.ok(figure.usage);
  assert.equal(cached.cached, true);
  assert.equal(cached.usage, undefined);
  assert.equal(calls.length, 5);
});
