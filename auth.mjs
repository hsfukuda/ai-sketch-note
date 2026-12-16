// Acesso por senha (para quando o app roda num servidor acessível pela rede).
//
// A senha nunca fica no código nem em texto claro: o servidor recebe só o resumo dela
// (scrypt) em APP_PASSWORD_HASH, gerado por scripts/configurar.mjs. Sem APP_PASSWORD_HASH o
// acesso é livre (uso local), a não ser que REQUIRE_PASSWORD=1: aí o app recusa tudo até a
// senha ser configurada.

import { scryptSync, randomBytes, timingSafeEqual } from 'node:crypto';

const HASH = process.env.APP_PASSWORD_HASH || '';
const REQUIRED = process.env.REQUIRE_PASSWORD === '1';
const COOKIE = 'sk_sessao';
const SESSION_MS = 12 * 3600 * 1000; // login vale 12 horas
const MAX_FAILS = 5; // tentativas erradas por IP...
const FAIL_WINDOW = 10 * 60 * 1000; // ...a cada 10 minutos

const sessions = new Map(); // token -> validade
const fails = new Map(); // ip -> [horários das tentativas erradas]

export const authEnabled = () => Boolean(HASH) || REQUIRED;

/** Resumo da senha no formato guardado em APP_PASSWORD_HASH. */
export function hashPassword(password) {
  const salt = randomBytes(16);
  const key = scryptSync(String(password).normalize('NFC'), salt, 32, { N: 16384, r: 8, p: 1 });
  // ":" como separador: "$" pode ser interpretado no arquivo de configuração do systemd.
  return `scrypt:${salt.toString('hex')}:${key.toString('hex')}`;
}

function checkPassword(password) {
  const [kind, saltHex, keyHex] = HASH.split(':');
  if (kind !== 'scrypt' || !saltHex || !keyHex) return false;
  const want = Buffer.from(keyHex, 'hex');
  const got = scryptSync(String(password).normalize('NFC'), Buffer.from(saltHex, 'hex'), want.length, { N: 16384, r: 8, p: 1 });
  return timingSafeEqual(got, want);
}

function cookieOf(req) {
  for (const part of String(req.headers.cookie || '').split(';')) {
    const [k, ...v] = part.trim().split('=');
    if (k === COOKIE) return v.join('=');
  }
  return '';
}

function loggedIn(req) {
  const token = cookieOf(req);
  const until = token && sessions.get(token);
  if (!until) return false;
  if (until < Date.now()) { sessions.delete(token); return false; }
  return true;
}

const ipOf = (req) => req.socket.remoteAddress || '?';

function tooMany(ip) {
  const now = Date.now();
  const list = (fails.get(ip) || []).filter((t) => now - t < FAIL_WINDOW);
  fails.set(ip, list);
  return list.length >= MAX_FAILS;
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);

function loginPage(msg = '') {
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>Live Sketchnote · sign in</title>
<style>
  body { margin: 0; min-height: 100vh; display: grid; place-items: center; background: #f6f1e7; font: 17px system-ui, sans-serif; color: #2b2925; }
  form { background: #fff; padding: 32px 36px; border-radius: 14px; box-shadow: 0 6px 30px rgba(0,0,0,.08); width: min(340px, 86vw); }
  h1 { font-size: 22px; margin: 0 0 6px; } p { margin: 0 0 18px; color: #6d685f; font-size: 15px; }
  input { width: 100%; box-sizing: border-box; padding: 11px 14px; border: 1.5px solid #cfc8bb; border-radius: 9px; font-size: 17px; }
  button { margin-top: 14px; width: 100%; padding: 11px; border: 0; border-radius: 9px; background: #2b2925; color: #fff; font-size: 17px; cursor: pointer; }
  .err { color: #b3261e; margin: 12px 0 0; font-size: 15px; }
</style></head>
<body><form method="post" action="/login">
  <h1>Live Sketchnote</h1><p>Enter the access password.</p>
  <input type="password" name="senha" autocomplete="current-password" autofocus required aria-label="Password">
  <button type="submit">Sign in</button>
  ${msg ? `<p class="err">${esc(msg)}</p>` : ''}
</form></body></html>`;
}

/**
 * Trata login/logout e barra quem não entrou. Devolve true se já respondeu a requisição.
 * secure: a conexão é HTTPS (o cookie só vai por HTTPS).
 */
export async function guard(req, res, url, readBody, secure) {
  if (!authEnabled()) return false;
  const html = (status, body, headers = {}) => {
    res.writeHead(status, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', ...headers });
    res.end(body);
    return true;
  };
  if (url.pathname === '/login') {
    if (req.method !== 'POST') return html(200, loginPage(HASH ? '' : 'The password has not been set on the server yet.'));
    const ip = ipOf(req);
    if (tooMany(ip)) return html(429, loginPage('Too many wrong attempts. Wait a few minutes.'));
    const form = new URLSearchParams(await readBody(req, 4000));
    if (!HASH || !checkPassword(form.get('senha') || '')) {
      fails.get(ip).push(Date.now());
      return html(401, loginPage('Wrong password.'));
    }
    fails.delete(ip);
    const token = randomBytes(32).toString('hex');
    sessions.set(token, Date.now() + SESSION_MS);
    for (const [t, until] of sessions) if (until < Date.now()) sessions.delete(t);
    const cookie = `${COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${SESSION_MS / 1000}${secure ? '; Secure' : ''}`;
    res.writeHead(303, { location: '/', 'set-cookie': cookie, 'cache-control': 'no-store' });
    res.end();
    return true;
  }
  if (url.pathname === '/logout') {
    sessions.delete(cookieOf(req));
    res.writeHead(303, { location: '/login', 'set-cookie': `${COOKIE}=; Path=/; Max-Age=0`, 'cache-control': 'no-store' });
    res.end();
    return true;
  }
  if (loggedIn(req)) return false;
  if (url.pathname.startsWith('/api/')) {
    res.writeHead(401, { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' });
    res.end(JSON.stringify({ error: 'please sign in again' }));
    return true;
  }
  res.writeHead(303, { location: '/login', 'cache-control': 'no-store' });
  res.end();
  return true;
}
