import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const [manifestPath, outputPath, portArg = '43030'] = process.argv.slice(2);
if (!manifestPath || !outputPath) throw new Error('Uso: node scripts/serve-session-replays.mjs manifesto.json pasta-de-resultados');
const manifest = JSON.parse(await readFile(manifestPath, 'utf8'));
const output = path.resolve(outputPath);
const port = Number(portArg);
assert.ok(Number.isInteger(port) && port >= 1024 && port <= 65000, 'porta da bancada inválida');
const prefix = path.dirname(path.resolve(manifestPath));
const repo = fileURLToPath(new URL('..', import.meta.url));
await mkdir(output, { recursive: true });
const variants = new Map();
const cases = new Map();
for (const item of manifest) {
  assert.match(item.id, /^[a-z0-9-]+$/);
  assert.ok(!cases.has(item.id), 'ID de replay duplicado');
  assert.ok(Number.isInteger(item.chunkMs) && item.chunkMs >= 1000 && item.chunkMs <= 5800);
  const key = JSON.stringify([item.chunkMs, Boolean(item.stream)]);
  if (!variants.has(key)) variants.set(key, { port: port + 1 + variants.size, chunkMs: item.chunkMs, stream: Boolean(item.stream) });
  const audio = await readFile(path.resolve(prefix, item.wav));
  const { wav, ...fixture } = item;
  cases.set(item.id, { ...fixture, port: variants.get(key).port, audio, sha256: createHash('sha256').update(audio).digest('hex') });
}
const children = [...variants.values()].map(({ port, chunkMs, stream }) => spawn(process.execPath, ['server.mjs'], {
  cwd: repo, stdio: ['ignore', 'ignore', 'inherit'],
  env: { ...process.env, HOST: '127.0.0.1', PORT: String(port), REQUIRE_PASSWORD: '0', APP_PASSWORD_HASH: '',
    SKETCH_AUDIO_CHUNK_MS: String(chunkMs), SKETCH_TRANSCRIBE_STREAM: stream ? '1' : '0' },
}));

const server = createServer(async (req, res) => {
  try {
    if (req.method === 'GET' && req.url === '/cases') {
      const schedule = [...cases.values()].map(({ audio, ...item }) => item);
      return res.writeHead(200, { 'content-type': 'application/json' }).end(JSON.stringify({ schedule, output }));
    }
    const match = /^\/(wav|results)\/([a-z0-9-]+)$/.exec(req.url);
    const item = match && cases.get(match[2]);
    if (!item) return res.writeHead(404).end();
    if (req.method === 'GET' && match[1] === 'wav') {
      return res.writeHead(200, { 'content-type': 'audio/wav' }).end(item.audio);
    }
    if (req.method !== 'POST' || match[1] !== 'results') return res.writeHead(405).end();
    let size = 0;
    const chunks = [];
    for await (const chunk of req) {
      size += chunk.length;
      if (size > 2_000_000) return res.writeHead(413).end();
      chunks.push(chunk);
    }
    const result = JSON.parse(Buffer.concat(chunks));
    assert.equal(result.id, item.id);
    await writeFile(path.join(output, item.id + '.json'), JSON.stringify({ ...result, sha256: item.sha256 }, null, 2) + '\n');
    console.log(JSON.stringify({ id: item.id, firstMs: result.firstVisible?.ms, metrics: result.summary, errors: result.errors }));
    res.writeHead(201).end();
  } catch (error) {
    console.warn(error.message);
    res.writeHead(500).end();
  }
});
server.listen(port, '127.0.0.1', () => console.log(`Bancada da captura real em http://127.0.0.1:${port}`));
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => {
  children.forEach(child => child.kill());
  server.close();
});
