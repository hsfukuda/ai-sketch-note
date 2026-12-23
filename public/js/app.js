// Liga tudo: microfone -> trechos de fala -> IA -> operações de desenho no quadro.

import { Board } from './board.js';
import { Listener, Chunker } from './speech.js';
import { MultilingualListener } from './multilingual.js';
import { discussionContent } from './speech-content.js';
import { localSketch } from './local.js';
import { tailSegments } from './segments.js';
import { FONT_LOADS, STYLES } from './blocks.js';
import { Diag } from './diag.js';
import { later, cancel, usesWorker } from './timer.js';

const $ = (id) => document.getElementById(id);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const els = {
  mic: $('mic'), status: $('status'), caption: $('caption'),
  diag: $('diag'), art: $('art'), png: $('png'), clear: $('clear'), hint: $('hint'),
};

// As fontes precisam estar prontas antes de medir e diagramar qualquer texto.
await Promise.race([
  Promise.all(FONT_LOADS.map((font) => document.fonts.load(font, 'Ação já'))).catch(() => {}),
  sleep(3000),
]);

const board = new Board($('board'), $('stage'));
// Num servidor com senha, o login vale algumas horas: quando expira, volta para a tela de login
// (em vez de seguir desenhando no modo local sem avisar).
async function api(url, opt) {
  const r = await fetch(url, opt);
  if (r.status === 401) location.assign('/login');
  return r;
}

const config = await api('/api/config').then((r) => {
  if (!r.ok) throw new Error(`HTTP ${r.status}`);
  return r.json();
}).catch(() => ({ unavailable: true, llm: false }));
const multilingual = config.multilingual === true;
const browserLocale = new Map([['pt', 'pt-BR'], ['en', 'en-US'], ['es', 'es-ES']])
  .get(new URLSearchParams(location.search).get('escuta')) || 'pt-BR';

const state = {
  listening: false,
  finishingMic: false,
  thinking: false,
  drawing: false,
  demo: false,
  buffer: '', // palavras já ouvidas que ainda não foram enviadas à IA
  bufferSegments: [],
  closed: true, // o último punhado ouvido terminou no fim de uma frase
  bufferSince: 0, // quando chegou a palavra mais antiga do buffer
  bufferVoiceEnd: null, // fim de voz do último trecho multilíngue no buffer
  carry: '', // trecho enviado que não gerou desenho: vai de novo junto com o próximo
  carrySince: 0, // quando chegou a palavra mais antiga do trecho que voltou
  openTail: '', // final do trecho que renderizou, mas foi cortado no meio da fala
  openSegments: [],
  carrySegments: [],
  waited: 0, // quantas vezes seguidas a IA respondeu sem desenhar (o trecho foi esperar mais)
  context: '', // o que já foi enviado (dá contexto ao próximo trecho)
  contextSegments: [],
  said: '', // legenda
  interim: '',
  lastHeard: 0,
  lastSent: 0,
  lag: 0, // segundos entre a fala e a chegada das operações, no último trecho
  aiDown: !config.llm,
  reviewing: false, // a revisão (segunda leitura, em segundo plano) está em andamento
  reviewDue: false, // há fala nova desde a última revisão
  reviewed: 0, // quantas revisões já mudaram a folha
  reviewMs: 0,
  reviewEnd: 0,
  fixes: 0, // quantos trechos ouvidos foram corrigidos depois (pelo reconhecedor ou pela IA)
  fixed: [], // correções a aplicar no contexto assim que o trecho em andamento for registrado
  note: '',
};

// ------------------------------------------------------------------ interface

function refresh() {
  const parts = [];
  if (state.note) parts.push(state.note);
  else if (state.thinking) parts.push('Thinking about the drawing…');
  else if (state.drawing) parts.push('Drawing');
  else if (state.demo) parts.push('Demo running');
  else if (state.listening) parts.push('Listening');
  else if (state.finishingMic) parts.push('Finishing transcription…');
  else parts.push(board.count ? 'Paused' : 'Ready');
  if (!config.unavailable) parts.push(multilingual ? 'Multilingual audio' : `Browser speech (${browserLocale})`);
  parts.push(state.aiDown ? 'local mode, no AI' : 'OCI GenAI');
  if (state.lag) parts.push(`delay ${state.lag.toFixed(1)} s`);
  if (board.count) parts.push(`${board.count} ${board.count === 1 ? 'drawing' : 'drawings'}`);
  if (state.reviewing) parts.push('reviewing links');
  if (board.artPending) parts.push(`AI drawing ${board.artPending} ${board.artPending === 1 ? 'figure' : 'figures'}`);
  els.status.textContent = parts.join(' · ');
  els.status.classList.toggle('warn', Boolean(state.note));
  els.mic.setAttribute('aria-pressed', String(state.listening));
  els.mic.setAttribute('aria-label', state.listening ? 'Turn microphone off' : 'Turn microphone on');
  els.mic.disabled = state.finishingMic || Boolean(config.unavailable);
  els.png.disabled = !board.count;
  els.hint.classList.toggle('off', board.count > 0 || state.listening || state.demo || state.buffer.length > 0 || state.thinking);
}

let noteTimer;
function notify(msg, ms = 7000) {
  state.note = msg;
  clearTimeout(noteTimer);
  if (ms) noteTimer = setTimeout(() => { state.note = ''; refresh(); }, ms);
  refresh();
}

// A legenda é refeita no máximo uma vez por quadro: o microfone manda várias prévias por
// segundo e cada uma obrigaria o navegador a medir a página de novo.
let captionDue = false;
function showCaption() {
  if (captionDue) return;
  // Janela coberta ou em outra aba: o navegador não chama a pintura; a legenda é escrita direto.
  if (document.hidden) { paintCaption(); return; }
  captionDue = true;
  requestAnimationFrame(() => { captionDue = false; paintCaption(); });
}

function paintCaption() {
  const done = document.createElement('span');
  done.textContent = state.said.slice(-220);
  const live = document.createElement('span');
  live.className = 'interim';
  live.textContent = state.interim ? ` ${state.interim}` : '';
  els.caption.replaceChildren(done, live);
  els.caption.classList.toggle('fits', done.offsetWidth + live.offsetWidth <= els.caption.clientWidth);
}

function preview(text) {
  state.interim = text;
  showCaption();
}

// O que a IA entendeu que a fala fez com o desenho. Não aparece na tela: fica só no
// histórico, para conferir pelo console (sketchnote.reads).
const READS = new Set(['adds', 'completes', 'corrects', 'denies', 'confirms', 'stresses', 'connects', 'groups', 'promotes', 'reorders', 'reframes', 'concludes']);
const readLog = [];
function showReads(list, review = false) {
  for (const r of Array.isArray(list) ? list : []) {
    if (READS.has(r?.does)) readLog.push({ does: r.does, on: r.on || '', note: r.note || '', review });
  }
}

board.onchange = refresh;
board.onbusy = (busy) => { state.drawing = busy; refresh(); };

// ------------------------------------------------------- da fala ao desenho

let timer;
const segmentPrefix = Date.now().toString(36);
let segmentSequence = 0;
const MIN_GAP = 900; // intervalo mínimo entre os inícios de dois pedidos à IA (ms)
// Pedaços de 4 palavras faziam a IA completar a frase com palpites. Agora o trecho vai quando
// a frase termina (pausa da fala) ou, numa fala longa sem pausa, quando junta palavras
// suficientes para dizer alguma coisa.
const LONG_WORDS = 10; // fala sem pausa: manda com isto, mesmo sem a frase ter terminado
const QUIET_MS = 3000; // nada novo há este tempo: manda o que houver

/**
 * Chamado a cada punhado de palavras ouvidas (microfone, texto digitado ou demo).
 * "closes" diz se o punhado termina onde a frase terminou; texto digitado é uma frase inteira.
 */
function heard(text, closes = true, since = Date.now(), voiceEnd = null) {
  const t = String(text || '').replace(/\s+/g, ' ').trim();
  if (!t) { state.closed = Boolean(closes); if (state.buffer) schedule(0); return; }
  state.said = `${state.said} ${t}`.trim().slice(-600);
  diag?.heard(t);
  showCaption();
  const content = discussionContent(t);
  if (!content) return;
  state.closed = Boolean(closes);
  if (!state.buffer) state.bufferSince = since;
  state.buffer += (state.buffer ? ' ' : '') + content;
  state.bufferSegments.push({ id: `${segmentPrefix}-${++segmentSequence}`, text: content, start: since, end: voiceEnd });
  state.bufferVoiceEnd = voiceEnd;
  state.lastHeard = Date.now();
  refresh();
  schedule(0);
}

function schedule(ms) {
  // Relógio do Worker: com a janela oculta o envio à IA continua no ritmo da fala.
  cancel(timer);
  timer = later(tick, ms);
}

function tick() {
  if (state.thinking || !state.buffer) return;
  const now = Date.now();
  const words = `${state.carry} ${state.buffer}`.trim().split(' ').length;
  const gap = MIN_GAP - (now - state.lastSent);
  if (gap > 0) { schedule(gap); return; }
  const ready = state.closed || words >= LONG_WORDS || now - state.lastHeard > QUIET_MS;
  if (!ready) { schedule(250); return; }
  send();
}

async function send() {
  const fresh = state.buffer;
  const freshSegments = state.bufferSegments.splice(0);
  const segments = tailSegments([...(state.carry ? state.carrySegments : state.openSegments), ...freshSegments]);
  // O atraso conta desde a palavra mais antiga do pedido, inclusive a do trecho que voltou.
  const since = state.carry && state.carrySince ? state.carrySince : state.bufferSince;
  const voiceEnd = state.bufferVoiceEnd;
  const textAt = state.lastHeard;
  const ends = state.closed; // o trecho termina no fim de uma frase
  const chunk = state.carry ? `${state.carry} ${fresh}` : fresh;
  state.buffer = '';
  state.thinking = true;
  state.lastSent = Date.now();
  const timing = { voiceEnd, textAt, sentAt: state.lastSent };
  refresh();
  const sheet = board.model;
  const snapshot = board.getState();
  const sentAt = performance.now();
  let discarded = false;
  try {
    let resp;
    if (state.aiDown) {
      resp = localSketch(chunk, snapshot);
    } else {
      const r = await api('/api/sketch', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ board: snapshot, previous: state.context.slice(-900), continuation: state.carry ? '' : state.openTail,
          chunk, segments, ends, waited: state.waited, illustrate: board.illustrates, wordy: board.wordy,
          story: board.story, page: board.page ? board.style : '', multilingual: Boolean(multilingual && !state.demo) }),
      });
      resp = await r.json().catch(() => null);
      if (board.model !== sheet) return;
      if (!r.ok || !resp) throw Object.assign(new Error(resp?.error || `HTTP ${r.status}`), { attempts: resp?.attempts });
      // A IA devolve o trecho com as palavras mal reconhecidas corrigidas pelo contexto.
      if (resp.heard) revise(chunk, resp.heard, false);
    }
    discarded = resp.discardNew === true;
    const drew = Boolean(resp.title) || (resp.ops || []).length > 0;
    state.openTail = !ends && !discarded ? chunk.slice(-180) : '';
    state.openSegments = state.openTail ? tailSegments(segments, 180) : [];
    // Nada desenhado (frase ainda pela metade): o trecho volta junto com o próximo.
    // Numa fala sem pausas (palestra, vídeo) a frase nunca "termina": depois de uma resposta
    // vazia o pedido seguinte avisa a IA ("waited") para desenhar já o que estiver completo.
    if (drew || discarded) { state.carry = ''; state.carrySegments = []; state.waited = 0; } else {
      if (!state.carry) state.carrySince = since;
      state.carry = chunk.slice(-400);
      state.carrySegments = tailSegments(segments, 400);
      state.waited += 1;
    }
    if (drew) state.lag = (Date.now() - since) / 1000;
    const responseTiming = { ...timing, receivedAt: Date.now(), mode: state.aiDown ? 'local' : 'model' };
    diag?.ai({ ...responseTiming, total: performance.now() - sentAt, lag: drew ? state.lag : 0, chunk, resp });
    board.enqueue(resp, diag?.firstScene(responseTiming), segments);
    showReads(resp.read);
    if (drew) reviewSoon();
  } catch (e) {
    if (board.model !== sheet) return;
    console.warn('IA indisponível, usando o modo local:', e);
    const responseTiming = { ...timing, receivedAt: Date.now(), mode: 'local-fallback' };
    diag?.ai({ ...responseTiming, chunk, attempts: e.attempts, error: String(e.message || e).slice(0, 120) });
    state.carry = '';
    state.carrySegments = [];
    state.openTail = !ends ? chunk.slice(-180) : '';
    state.openSegments = state.openTail ? tailSegments(segments, 180) : [];
    state.waited = 0;
    board.enqueue(localSketch(chunk, snapshot), diag?.firstScene(responseTiming), segments);
    notify('AI unavailable right now: drawing in local mode');
  } finally {
    if (board.model === sheet) {
      if (!discarded) {
        state.context = `${state.context} ${fresh}`.slice(-4000);
        state.contextSegments = tailSegments([...state.contextSegments, ...freshSegments], 4000);
      }
      for (const [old, neu] of state.fixed.splice(0)) state.context = swapLast(state.context, old, neu) ?? state.context;
    }
    state.thinking = false;
    refresh();
    if (state.buffer) schedule(0);
  }
}

// ------------------------------------------------------- correção do que foi ouvido

/** Troca a última ocorrência de "old" por "neu" num texto; devolve null se não achar. */
function swapLast(text, old, neu) {
  const i = text.lastIndexOf(old);
  return i < 0 ? null : text.slice(0, i) + neu + text.slice(i + old.length);
}

/**
 * O trecho "old", já entregue, na verdade era "neu": ou o reconhecedor fechou a frase com
 * outras palavras, ou a IA percebeu pelo contexto o que foi mal ouvido. A legenda e o texto
 * que dá contexto à IA (e à revisão) passam a usar a versão corrigida. O que ainda não foi
 * enviado é corrigido antes de ir.
 */
function revise(old, neu, fromMic = true) {
  old = String(old || '').replace(/\s+/g, ' ').trim();
  neu = String(neu || '').replace(/\s+/g, ' ').trim();
  if (!old || !neu || old === neu) return;
  // Uma "correção" que muda o tamanho do trecho demais não é correção: fica como estava.
  if (neu.length < old.length * 0.6 || neu.length > old.length * 1.5 + 12) return;
  state.said = swapLast(state.said, old, neu) ?? state.said;
  state.fixes += 1;
  if (!fromMic) {
    // Correção da IA sobre um trecho já enviado: vale para o contexto dos próximos.
    state.fixed.push([old, neu]);
    showCaption();
    return;
  }
  const ow = old.split(' '), nw = neu.split(' ');
  const inBuffer = swapLast(state.buffer, old, neu);
  if (inBuffer != null) state.buffer = inBuffer; // nada da frase tinha sido enviado
  else if (state.buffer && old.endsWith(state.buffer)) {
    // Parte da frase já foi enviada e o fim ainda não: cada parte recebe a sua correção.
    const n = state.buffer.split(' ').length;
    state.buffer = nw.slice(-n).join(' ');
    const sent = ow.slice(0, -n).join(' ');
    const sentNew = nw.slice(0, Math.max(0, nw.length - n)).join(' ');
    const swapped = sent && sentNew ? swapLast(state.context, sent, sentNew) : null;
    if (swapped != null) state.context = swapped;
    else if (sent && sentNew) state.fixed.push([sent, sentNew]); // ainda a caminho da IA
  } else {
    state.context = swapLast(state.context, old, neu) ?? state.context;
    // A frase inteira já tinha sido desenhada com as palavras antigas: a revisão relê.
    if (!state.thinking) reviewSoon();
    else state.fixed.push([old, neu]);
  }
  showCaption();
}

// -------------------------------------------------------------------- revisão

// O modelo rápido desenha a cada punhado de palavras; por ver só fragmentos, quase sempre
// acrescenta ou reescreve. A revisão relê as frases inteiras com um modelo que raciocina
// e acerta o que elas significam juntas: relações, o que deixou de valer, a ideia central.
// Roda em segundo plano, uma de cada vez, e nunca segura o desenho em tempo real.
let reviewTimer;
function reviewSoon(ms = 700) {
  // Na história em quadros não há revisão: o passado da narrativa não é reescrito.
  if (!config.review || state.aiDown || board.story) return;
  state.reviewDue = true;
  cancel(reviewTimer);
  reviewTimer = later(runReview, ms);
}

async function runReview() {
  if (state.reviewing || !state.reviewDue || !board.count) return;
  // Com a folha cheia a revisão demora mais: ela nunca recomeça antes de um intervalo
  // proporcional à anterior, para não disputar a IA com o desenho em tempo real.
  const gap = Math.max(2500, state.reviewMs * 1.5) - (Date.now() - state.reviewEnd);
  if (gap > 0) { reviewSoon(gap); return; }
  // Espera o modelo rápido terminar o trecho em andamento, para revisar a folha já atualizada.
  if (state.thinking) { reviewSoon(400); return; }
  state.reviewing = true;
  state.reviewDue = false;
  const sheet = board.model;
  const revision = board.revision;
  const segments = tailSegments([...state.contextSegments, ...state.bufferSegments], 2400);
  refresh();
  const t0 = Date.now();
  try {
    const r = await api('/api/review', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        board: board.getState(), transcript: `${state.context} ${state.buffer}`.trim().slice(-2400), segments,
        illustrate: board.illustrates, wordy: board.wordy, page: board.page ? board.style : '',
      }),
    });
    if (r.ok) {
      const resp = await r.json();
      diag?.review({ duration: Date.now() - t0, model: resp.model, usage: resp.usage });
      state.reviewMs = Date.now() - t0;
      if (board.model !== sheet) return;
      if (board.revision !== revision || state.thinking) {
        state.reviewDue = true;
        return;
      }
      if ((resp.ops || []).length || resp.title || resp.footer) state.reviewed += 1;
      board.enqueue(resp, null, segments);
      showReads(resp.read, true);
    }
  } catch (e) {
    console.warn('revisão indisponível:', e);
  } finally {
    state.reviewing = false;
    state.reviewEnd = Date.now();
    refresh();
    if (state.reviewDue) reviewSoon(300);
  }
}

// ------------------------------------------------------------------ microfone

const MIC_ERRORS = {
  unsupported: 'This browser does not recognize speech. Open it in Chrome or Edge.',
  'capture-unsupported': 'Multilingual capture needs microphone access over HTTPS in a current browser.',
  'not-allowed': 'Microphone permission denied. Allow the microphone for this page and try again.',
  'service-not-allowed': 'Speech recognition is blocked in this browser. Open it in Chrome or Edge.',
  'audio-capture': 'No microphone found.',
  'language-not-supported': 'This language is not supported by the speech recognition of this browser.',
  network: 'Speech recognition did not respond. Open it in Chrome or Edge, with internet access.',
  'no-voice': 'No speech detected. Check the selected microphone and input level.',
};

const Microphone = multilingual ? MultilingualListener : Listener;
const listener = new Microphone({
  api,
  capture: config.capture,
  onWords: heard,
  onTiming: (event) => diag?.transcription(event),
  onInterim: preview,
  onState: (on, finishing = false) => {
    state.listening = on;
    state.finishingMic = finishing;
    if (on) state.note = '';
    refresh();
  },
  onError: (code) => { state.listening = false; notify(MIC_ERRORS[code] || `Microphone: ${code}`, 12000); },
  onInfo: (msg) => notify(`Microphone: ${msg}`, 10000),
  onIssue: () => notify('A segment could not be transcribed. Still listening.', 5000),
  onNoVoice: (pending) => {
    if (pending) notify(MIC_ERRORS['no-voice'], 0);
    else if (state.note === MIC_ERRORS['no-voice']) notify('');
  },
  onRevise: (before, after) => revise(before, after),
});

if (multilingual) els.mic.title = 'Transcribe audio in its original languages with OCI Generative AI';
els.mic.addEventListener('click', () => {
  if (state.listening) listener.stop();
  else { stopDemo(); listener.start(browserLocale); }
});

// Ao voltar para a janela, a legenda e o estado aparecem já atualizados.
document.addEventListener('visibilitychange', () => { if (!document.hidden) { captionDue = false; paintCaption(); refresh(); } });

// Diagnóstico: mede a sessão (reconhecedor, IA, pintura) e baixa um relatório só com números.
const diag = new Diag({ board, state, mic: listener });
diag.workerClock = usesWorker();
els.diag.addEventListener('click', async () => {
  if (!diag.on) {
    diag.start();
    els.diag.setAttribute('aria-pressed', 'true');
    els.diag.textContent = 'Stop and download';
    notify('Diagnostics on: use the app normally and click again to download the report', 8000);
    return;
  }
  // O texto ouvido ajuda muito a achar o problema, mas só entra no arquivo se a pessoa quiser.
  const withText = window.confirm('Include in the report the text the recognizer heard and what the AI drew with it?\n\nOK = with the text · Cancel = numbers only');
  const text = diag.stop(withText);
  els.diag.setAttribute('aria-pressed', 'false');
  els.diag.textContent = 'Diagnostics';
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type: 'text/plain' }));
  a.download = `sketchnote-diagnostico-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.txt`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
});

// Figuras da IA: um modelo mais lento desenha cada figura do zero, em segundo plano.
// Enquanto ela não chega, vale a figura pronta da biblioteca.
if (config.llm) {
  board.artist = (thing, extra = {}) => api('/api/draw', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ thing, ...extra }),
  }).then((r) => (r.ok ? r.json() : null)).then((j) => {
    if (j) diag?.draw(j);
    return j?.draw || null;
  }).catch(() => null);
}
// Sempre ligadas quando há IA no servidor (o botão saiu da barra).
board.setArt(Boolean(config.llm));

// Estilo de arte: troca na hora e redesenha a folha inteira no estilo escolhido.
for (const id in STYLES) els.art.add(new Option(STYLES[id].name, id));
els.art.value = board.style;
document.body.dataset.art = board.skin;
els.art.addEventListener('change', () => {
  board.setStyle(els.art.value);
  document.body.dataset.art = board.skin;
});


// ----------------------------------------------------------------------- demo

const DEMO = [
  'Pessoal, vamos começar. O assunto de hoje é o lançamento do novo aplicativo do banco, que está marcado para março.',
  'A meta é chegar a um milhão de clientes até o fim do ano.',
  'Hoje o maior problema é a abertura de conta, que demora três dias e faz muita gente desistir no meio do caminho.',
  'A ideia é usar inteligência artificial para validar os documentos e abrir a conta em cinco minutos.',
  'Boa. Mas precisamos cuidar da segurança e da privacidade dos dados, o time de compliance tem que aprovar antes.',
  'Concordo. E também tem o risco de fraude, então a biometria facial entra na validação.',
  'Sobre o processo: primeiro o cliente baixa o app, depois tira foto do documento, faz a selfie e já recebe o cartão virtual.',
  'No marketing, a campanha começa em fevereiro nas redes sociais, com foco no público jovem.',
  'Uma pesquisa mostrou que setenta e três por cento dos jovens preferem resolver tudo pelo celular.',
  'Então a mensagem principal é simples: banco sem fila e sem burocracia.',
  'Para fechar, os próximos passos: a Ana cuida do protótipo, o Bruno fala com compliance e eu preparo o orçamento até sexta.',
  'E na semana que vem a gente se reúne de novo para ver o resultado dos testes com clientes.',
];

let demoRun = 0;

/**
 * "Fala" um texto palavra por palavra, no ritmo de uma pessoa, passando pelo mesmo
 * caminho do microfone. Devolve false se foi interrompido.
 */
async function speak(text, msPerWord = 330, alive = () => true) {
  const chunker = new Chunker(heard, { onRevise: revise });
  const words = String(text).split(/\s+/).filter(Boolean);
  for (let i = 1; i <= words.length; i++) {
    if (!alive()) return false;
    chunker.feed(words.slice(0, i).join(' '), i === words.length);
    state.interim = chunker.tail;
    showCaption();
    await sleep(msPerWord);
  }
  return true;
}

async function startDemo() {
  const run = ++demoRun;
  listener.stop();
  state.demo = true;
  refresh();
  for (const line of DEMO) {
    if (!(await speak(line, 330, () => run === demoRun))) return;
    await sleep(500);
  }
  if (run === demoRun) { state.demo = false; refresh(); }
}

function stopDemo() {
  demoRun++;
  if (!state.demo) return;
  state.demo = false;
  state.interim = '';
  showCaption();
  refresh();
}


// --------------------------------------------------------- salvar e limpar

els.png.addEventListener('click', async () => {
  els.png.disabled = true;
  try {
    const blob = await board.toPNG(2);
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `sketchnote-${new Date().toISOString().slice(0, 16).replace(/[T:]/g, '-')}.png`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 5000);
  } catch (e) {
    notify(`Could not save the PNG: ${e.message || e}`);
  } finally {
    refresh();
  }
});

els.clear.addEventListener('click', () => {
  if (board.count && !window.confirm('Erase this sketchnote and start a new one?')) return;
  stopDemo();
  cancel(timer);
  cancel(reviewTimer);
  state.reviewDue = false;
  state.buffer = '';
  state.bufferSegments = [];
  state.carry = '';
  state.carrySegments = [];
  state.openTail = '';
  state.openSegments = [];
  state.waited = 0;
  state.context = '';
  state.contextSegments = [];
  state.said = '';
  state.interim = '';
  state.lag = 0;
  state.fixed = [];
  listener.discardPending();
  board.clear();
  showCaption();
  refresh();
});

// ---------------------------------------------------------------------- início

board.restore();
if (config.unavailable) notify('Could not load the microphone configuration. Reload the page to try again.', 0);
else if (!listener.supported) notify(MIC_ERRORS[multilingual ? 'capture-unsupported' : 'unsupported'], 0);
else if (state.aiDown) notify('No OCI GenAI key: drawing in local mode', 9000);
refresh();

// Ganchos para depuração e testes pelo console.
window.sketchnote = { board, heard, preview, speak, startDemo, stopDemo, state, reads: readLog, mic: listener, diag };
// Cenários de teste (public/js/cenarios.js): falas em que o sentido muda no meio do caminho.
window.sketchnote.cenario = (id, opts) => import('./cenarios.js').then((m) => m.rodar(window.sketchnote, id, opts));
window.sketchnote.cenarios = (opts) => import('./cenarios.js').then((m) => m.rodarTodos(window.sketchnote, opts));
