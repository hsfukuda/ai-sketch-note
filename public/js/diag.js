// Diagnóstico de uma sessão real. Não abre o microfone (só observa o que o reconhecedor
// de voz e a IA já fazem): mede, a cada 30 s, onde o tempo está sendo gasto e, se a pessoa
// quiser, registra o texto que o reconhecedor devolveu e o que a IA desenhou com cada trecho.

import { every, stopEvery } from './timer.js';

const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
const max = (a) => (a.length ? Math.max(...a) : 0);
const r1 = (v) => Math.round(v * 10) / 10;

export class Diag {
  constructor({ board, state, mic }) {
    Object.assign(this, { board, state, mic });
    this.on = false;
    this.rows = [];
  }

  _fresh() {
    const d = this.mic.diag;
    return { ai: [], lag: [], ops: 0, empty: 0, fails: 0, frames: 0, frameMax: 0, slow: 0, long: 0, longMax: 0, words: 0, hidden: 0,
      results: d.results, starts: d.starts, stuck: d.stuck };
  }

  start() {
    this.on = true;
    this.t0 = Date.now();
    this.rows = [];
    this.log = []; // [hora, tipo, texto]: o que foi ouvido e o que a IA fez com isso
    this.mic.trace = this.log;
    this.b = this._fresh();
    // Com a janela coberta ou em outra aba o navegador para de pintar: esse tempo é contado
    // à parte (coluna "oculta") e não entra como engasgo.
    let last = performance.now();
    let skip = false;
    this.hiddenAt = document.hidden ? performance.now() : 0;
    this.onVis = () => {
      const now = performance.now();
      if (document.hidden) { this.hiddenAt = now; this.log.push([Date.now(), 'janela oculta', '']); }
      else if (this.hiddenAt) { this.b.hidden += now - this.hiddenAt; this.hiddenAt = 0; skip = true; this.log.push([Date.now(), 'janela visível', '']); }
    };
    document.addEventListener('visibilitychange', this.onVis);
    const tick = (now) => {
      if (!this.on) return;
      const gap = now - last; last = now;
      if (skip) skip = false;
      else { this.b.frames += 1; this.b.frameMax = Math.max(this.b.frameMax, gap); if (gap > 100) this.b.slow += 1; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    try {
      this.po = new PerformanceObserver((l) => { for (const e of l.getEntries()) { this.b.long += 1; this.b.longMax = Math.max(this.b.longMax, e.duration); } });
      this.po.observe({ entryTypes: ['longtask'] });
    } catch { /* navegador sem essa medição */ }
    this.timer = every(() => this._close(), 30000);
  }

  heard(text) {
    if (!this.on) return;
    this.b.words += text.split(' ').length;
    this.log.push([Date.now(), 'entregue', text]);
  }

  /** Chamado pelo app a cada resposta da IA. */
  ai({ total, lag = 0, chunk = '', resp = null, error = '' }) {
    if (!this.on) return;
    if (error) { this.b.fails += 1; this.log.push([Date.now(), 'IA falhou', `${error} · trecho: ${chunk}`]); return; }
    const ops = (resp?.ops || []);
    this.b.ai.push(total);
    if (lag) this.b.lag.push(lag * 1000);
    this.b.ops += ops.length;
    if (!ops.length && !resp?.title) this.b.empty += 1;
    const what = ops.map((o) => `${o.op}${o.label ? `:"${o.label}"` : o.mark ? `:${o.mark}` : ''}`).join(' ') || 'nada';
    this.log.push([Date.now(), `IA ${Math.round(total)} ms`, `trecho: "${chunk}" -> ${what}${resp?.title ? ` · título "${resp.title}"` : ''}${resp?.heard && resp.heard.trim() !== chunk.trim() ? ` · corrigido: "${resp.heard}"` : ''}`]);
  }

  _close() {
    const b = this.b, d = this.mic.diag;
    if (this.hiddenAt) { const now = performance.now(); b.hidden += now - this.hiddenAt; this.hiddenAt = now; }
    this.rows.push({
      t: Math.round((Date.now() - this.t0) / 1000), desenhos: this.board.count, palavras: b.words,
      resultados: d.results - b.results, sessoes: d.starts - b.starts, presa: d.stuck - b.stuck,
      iaN: b.ai.length, iaOps: b.ops, iaVazia: b.empty, iaFalhou: b.fails, iaMed: Math.round(med(b.ai)), iaMax: Math.round(max(b.ai)),
      atrasoMed: r1(med(b.lag) / 1000), atrasoMax: r1(max(b.lag) / 1000),
      quadros: b.frames, quadroMax: Math.round(b.frameMax), lentos: b.slow, longas: b.long, longaMax: Math.round(b.longMax),
      fila: this.board.q.length, figuras: this.board.artPending, oculta: Math.round(b.hidden / 1000),
    });
    this.b = this._fresh();
  }

  /** Para de medir e devolve o relatório em texto (com ou sem o que foi dito). */
  stop(withText = false) {
    this._close();
    this.on = false;
    this.mic.trace = null;
    stopEvery(this.timer);
    document.removeEventListener('visibilitychange', this.onVis);
    this.po?.disconnect();
    const d = this.mic.diag;
    const cols = Object.keys(this.rows[0]);
    const out = [
      `Sketchnote ao Vivo - diagnóstico${withText ? ' (COM o texto ouvido)' : ' (só números; nada do que foi dito está aqui)'}`,
      `navegador: ${navigator.userAgent}`,
      `janela: ${innerWidth}x${innerHeight} @${devicePixelRatio}x · estilo: ${this.board.style} · figuras da IA: ${this.board.art ? 'sim' : 'não'} · idioma: ${this.mic.lang || '?'} · nós no desenho: ${document.querySelectorAll('#board *').length}`,
      `relógio: ${this.workerClock ? 'Worker (não para com a janela oculta)' : 'normal da página'}`,
      `escuta: sessões ${d.starts}, respostas ${d.results}, presa e religada ${d.stuck}x, último erro "${d.lastError}"`,
      ...(d.chunks == null ? [] : [`captura multilíngue: trechos captados ${d.chunks}, respostas sem texto ${d.empty}, trechos recuperados ${d.recovered}, trechos perdidos ${d.dropped}`]),
      '',
      't=segundos · palavras=entregues ao app · resultados=respostas do reconhecedor · sessoes=sessões de escuta abertas · presa=vezes em que a escuta ficou presa no meio de uma frase e foi religada',
      'iaN=pedidos à IA · iaOps=desenhos pedidos · iaVazia=respostas sem nada para desenhar · ia*=tempo do pedido (ms) · atraso*=fala->desenho (s)',
      'quadroMax=maior intervalo entre pinturas (ms) · lentos=pinturas >100 ms · longas=travadas >50 ms · oculta=segundos com a janela coberta ou em outra aba',
      '',
      cols.join('\t'),
      ...this.rows.map((r) => cols.map((c) => r[c]).join('\t')),
    ];
    if (withText) {
      out.push('', 'REGISTRO (s desde o início · tipo · texto)');
      out.push('final N% = frase definitiva do reconhecedor e a confiança dele · entregue = palavras repassadas ao app · fim com prévia = palavras que nunca viraram definitivas');
      for (const [at, kind, text] of this.log) out.push(`${r1((at - this.t0) / 1000)}\t${kind}\t${text}`);
    }
    return out.join('\n');
  }
}
