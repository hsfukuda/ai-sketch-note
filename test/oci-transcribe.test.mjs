import assert from 'node:assert/strict';
import { createHash, generateKeyPairSync } from 'node:crypto';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import httpSignature from 'http-signature';
import { createOciInference } from '../oci-inference.mjs';
import { createOciTranscriber } from '../oci-transcribe.mjs';

test('assina os bytes enviados no multipart de áudio e no JSON de desenho em Vinhedo', async (t) => {
  const dir = await mkdtemp(path.join(os.tmpdir(), 'sketchnote-oci-test-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const { privateKey, publicKey } = generateKeyPairSync('rsa', {
    modulusLength: 2048,
    privateKeyEncoding: { type: 'pkcs8', format: 'pem' },
    publicKeyEncoding: { type: 'spki', format: 'pem' },
  });
  const keyFile = path.join(dir, 'test-key.pem');
  const configFile = path.join(dir, 'config');
  await writeFile(keyFile, privateKey, { mode: 0o600 });
  await writeFile(configFile, `[DEFAULT]\nuser=ocid1.user.oc1..test\ntenancy=ocid1.tenancy.oc1..test\nfingerprint=00:11:22:33:44:55:66:77:88:99:aa:bb:cc:dd:ee:ff\nkey_file=${keyFile}\nregion=us-chicago-1\n`);

  const audio = Buffer.from([0x52, 0x49, 0x46, 0x46, 0xff, 0x80, 0, 0xf1]);
  const compartmentId = 'ocid1.compartment.oc1..test';
  const settings = { region: 'sa-vinhedo-1', compartmentId, configFile, profile: 'DEFAULT' };
  function verifySignature(url, request) {
    assert.equal(url.host, 'inference.generativeai.sa-vinhedo-1.oci.oraclecloud.com');
    assert.equal(request.headers.get('compartmentid'), compartmentId);
    assert.equal(request.headers.get('content-length'), String(request.body.length));
    assert.equal(request.headers.get('x-content-sha256'), createHash('sha256').update(request.body).digest('base64'));
    assert.equal(request.redirect, 'error');
    const signed = httpSignature.parseRequest({ method: request.method, url: url.pathname, headers: Object.fromEntries(request.headers) });
    assert.ok(httpSignature.verifySignature(signed, publicKey));
  }

  const run = createOciTranscriber(settings, async (url, request) => {
    verifySignature(url, request);
    assert.equal(url.pathname, '/openai/v1/audio/transcriptions');
    assert.match(request.headers.get('content-type'), /^multipart\/form-data; boundary=/);
    assert.ok(request.body.includes(audio));
    assert.ok(request.body.includes(Buffer.from('openai.gpt-transcribe')));
    return Response.json({ model: 'openai.gpt-transcribe', text: '  apoio ao aluno  ' });
  });
  assert.equal(await run(audio), 'apoio ao aluno');

  const sketch = { model: 'openai.gpt-6-luna', reasoning_effort: 'none', messages: [{ role: 'user', content: 'Ação sem perda.' }] };
  const post = createOciInference(settings, async (url, request) => {
    verifySignature(url, request);
    assert.equal(url.pathname, '/openai/v1/chat/completions');
    assert.equal(request.headers.get('content-type'), 'application/json');
    assert.deepEqual(JSON.parse(request.body.toString('utf8')), sketch);
    return Response.json({ model: 'openai.gpt-6-luna' });
  });
  assert.equal((await post('/chat/completions', sketch)).status, 200);
});

test('rejeita uma região que não identifica um endpoint OCI', () => {
  assert.throws(() => createOciTranscriber({ region: 'https://example.com' }), /região.*inválida/);
});
