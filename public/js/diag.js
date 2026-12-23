// Diagnóstico de uma sessão real. Não abre o microfone (só observa o que o reconhecedor
// de voz e a IA já fazem): mede, a cada 30 s, onde o tempo está sendo gasto e, se a pessoa
// quiser, registra o texto que o reconhecedor devolveu e o que a IA desenhou com cada trecho.

import { every, stopEvery } from './timer.js';
import { estimateSessionCost } from './session-cost.js';

const med = (a) => (a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : 0);
const p95 = (a) => (a.length ? [...a].sort((x, y) => x - y)[Math.ceil(a.length * 0.95) - 1] : 0);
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
    return { ai: [], lag: [], capture: [], transcriptionQueue: [], transcription: [], ordering: [], sketchQueue: [], svg: [], voiceToSvg: [],
      ops: 0, empty: 0, fails: 0, frames: 0, frameMax: 0, slow: 0, long: 0, longMax: 0, words: 0, hidden: 0,
      results: d.results, starts: d.starts, stuck: d.stuck };
  }

  start() {
    this.on = true;
    this.t0 = Date.now();
    this.rows = [];
    this.samples = { transcription: [], sketch: [], scene: [], review: [], draw: [] };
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

  transcription(event) {
    if (!this.on) return;
    this.samples.transcription.push(event);
    this.b.capture.push(event.capturedAt - event.voiceEnd);
    this.b.transcriptionQueue.push(event.sentAt - event.capturedAt);
    this.b.transcription.push(event.receivedAt - event.sentAt);
    this.b.ordering.push(event.deliveredAt - event.receivedAt);
  }

  /** Chamado pelo app a cada resposta da IA. */
  ai({ total, lag = 0, chunk = '', resp = null, attempts = resp?.attempts, error = '', ...timing }) {
    if (!this.on) return;
    this.samples.sketch.push({
      ...timing, model: resp?.model || null, providerModel: resp?.providerModel || null,
      reasoningEffort: resp?.reasoningEffort ?? null, reasoningTokens: resp?.reasoningTokens ?? null,
      serviceTier: resp?.serviceTier ?? null,
      api: resp?.api ?? null, usage: resp?.usage ?? null,
      attempts: attempts || [], failed: Boolean(error),
    });
    this.b.sketchQueue.push(timing.sentAt - timing.textAt);
    if (error) { this.b.fails += 1; this.log.push([Date.now(), 'IA falhou', `${error} · trecho: ${chunk}`]); return; }
    const ops = (resp?.ops || []);
    this.b.ai.push(total);
    if (lag) this.b.lag.push(lag * 1000);
    this.b.ops += ops.length;
    if (!ops.length && !resp?.title) this.b.empty += 1;
    const what = ops.map((o) => `${o.op}${o.label ? `:"${o.label}"` : o.mark ? `:${o.mark}` : ''}`).join(' ') || 'nada';
    this.log.push([Date.now(), `IA ${Math.round(total)} ms`, `trecho: "${chunk}" -> ${what}${resp?.title ? ` · título "${resp.title}"` : ''}${resp?.heard && resp.heard.trim() !== chunk.trim() ? ` · corrigido: "${resp.heard}"` : ''}`]);
  }

  review(event) {
    if (this.on) this.samples.review.push(event);
  }

  draw(event) {
    if (this.on) this.samples.draw.push(event);
  }

  sessionSummary() {
    const s = this.samples;
    if (!s) return null;
    const sketchCalls = s.sketch.flatMap((entry) => entry.attempts?.length
      ? entry.attempts.filter((a) => a.usage || a.status === 'ok') : entry.model ? [entry] : []);
    const voiceToSvg = s.scene.filter((entry) => entry.voiceEnd != null).map((entry) => entry.at - entry.voiceEnd);
    const firstDeltas = s.transcription.filter((entry) => entry.firstDeltaAt != null)
      .map((entry) => entry.firstDeltaAt - entry.voiceEnd);
    const complete = s.transcription.filter((entry) => !entry.dropped && entry.model);
    const cost = estimateSessionCost([...complete, ...sketchCalls, ...s.review, ...s.draw]);
    return { segments: s.transcription.length, discarded: s.transcription.length - complete.length,
      partialCaptions: firstDeltas.length, voiceToPartialP95Ms: p95(firstDeltas), scenes: voiceToSvg.length,
      voiceToSvgP50Ms: med(voiceToSvg), voiceToSvgP95Ms: p95(voiceToSvg), cost };
  }

  firstScene(timing) {
    if (!this.on) return;
    const samples = this.samples;
    return (id) => {
      if (document.hidden) return;
      const group = this.board.view.get(id)?.g;
      // Duas chamadas deixam passar uma pintura após a inserção do SVG.
      requestAnimationFrame(() => requestAnimationFrame(() => {
        if (!this.on || samples !== this.samples || document.hidden || !group?.isConnected) return;
        const at = Date.now();
        samples.scene.push({ ...timing, id, at });
        this.b.svg.push(at - timing.receivedAt);
        if (timing.voiceEnd != null) this.b.voiceToSvg.push(at - timing.voiceEnd);
      }));
    };
  }

  _close() {
    const b = this.b, d = this.mic.diag;
    if (this.hiddenAt) { const now = performance.now(); b.hidden += now - this.hiddenAt; this.hiddenAt = now; }
    this.rows.push({
      t: Math.round((Date.now() - this.t0) / 1000), desenhos: this.board.count, palavras: b.words,
      resultados: d.results - b.results, sessoes: d.starts - b.starts, presa: d.stuck - b.stuck,
      iaN: b.ai.length, iaOps: b.ops, iaVazia: b.empty, iaFalhou: b.fails, iaMed: Math.round(med(b.ai)), iaP95: Math.round(p95(b.ai)), iaMax: Math.round(max(b.ai)),
      atrasoMed: r1(med(b.lag) / 1000), atrasoMax: r1(max(b.lag) / 1000),
      capturaP95: Math.round(p95(b.capture)), filaSttP95: p95(b.transcriptionQueue), sttP95: p95(b.transcription), ordemSttP95: p95(b.ordering),
      filaIaP95: p95(b.sketchQueue), svgP95: p95(b.svg), vozSvgMed: Math.round(med(b.voiceToSvg)), vozSvgP95: Math.round(p95(b.voiceToSvg)),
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
    const summary = this.sessionSummary();
    const out = [
      `Sketchnote ao Vivo - diagnóstico${withText ? ' (COM o texto ouvido)' : ' (só números; nada do que foi dito está aqui)'}`,
      `navegador: ${navigator.userAgent}`,
      `janela: ${innerWidth}x${innerHeight} @${devicePixelRatio}x · estilo: ${this.board.style} · figuras da IA: ${this.board.art ? 'sim' : 'não'} · idioma: ${this.mic.lang || '?'} · nós no desenho: ${document.querySelectorAll('#board *').length}`,
      `relógio: ${this.workerClock ? 'Worker (não para com a janela oculta)' : 'normal da página'}`,
      `escuta: sessões ${d.starts}, respostas ${d.results}, presa e religada ${d.stuck}x, último erro "${d.lastError}"`,
      ...(d.chunks == null ? [] : [`captura multilíngue: trechos captados ${d.chunks}, respostas sem texto ${d.empty}, trechos recuperados ${d.recovered}, trechos perdidos ${d.dropped}`]),
      `sessão: p95 fim da voz → SVG ${summary.voiceToSvgP95Ms} ms (${summary.scenes} cenas) · prévias ${summary.partialCaptions} · p95 fim da voz → prévia ${summary.voiceToPartialP95Ms} ms`,
      `uso da API: ${summary.cost.tokens.total} tokens (${summary.cost.tokens.reported} devolvidos em total_tokens e ${summary.cost.tokens.derived} somados de entrada e saída) · ${summary.cost.tokens.cached} entradas em cache · ${summary.cost.audioSeconds.toFixed(2)} s de áudio reportados`,
      `referência pública estimada: US$ ${summary.cost.usd.toFixed(5)} · ${summary.cost.priced} chamadas estimadas · ${summary.cost.unpriced} sem metadados ou tarifa de referência`,
      '',
      't=segundos · palavras=entregues ao app · resultados=respostas do reconhecedor · sessoes=sessões de escuta abertas · presa=vezes em que a escuta ficou presa no meio de uma frase e foi religada',
      'iaN=pedidos à IA · iaOps=desenhos pedidos · iaVazia=respostas sem nada para desenhar · ia*=tempo do pedido (ms) · atraso*=fala até operações (s)',
      'captura/filaStt/stt/ordemStt/filaIa/svg/vozSvg em ms · filaIa começa na última entrega de texto · vozSvg vai do fim da voz até o quadro após a inserção da cena',
      ...['transcription', 'sketch'].map((stage) => {
        const attempts = this.samples[stage].flatMap((entry) => entry.attempts || []);
        const models = new Map();
        for (const a of attempts) {
          const key = `${a.model}${a.reasoningEffort ? `/${a.reasoningEffort}` : ''} (${a.status})`;
          models.set(key, (models.get(key) || 0) + 1);
        }
        return `${stage === 'transcription' ? 'transcrição' : 'interpretação'}: ${[...models].map(([key, count]) => `${key} ×${count}`).join(', ') || 'sem modelo registrado'}`;
      }),
      'quadroMax=maior intervalo entre pinturas (ms) · lentos=pinturas >100 ms · longas=travadas >50 ms · oculta=segundos com a janela coberta ou em outra aba',
      '',
      cols.join('\t'),
      ...this.rows.map((r) => cols.map((c) => r[c]).join('\t')),
    ];
    if (withText) {
      out.push('', 'REGISTRO (s desde o início · tipo · texto)');
      out.push('final N% = frase definitiva do reconhecedor e a confiança dele · entregue = palavras repassadas ao app · fim com prévia = palavras que nunca viraram definitivas');
      for (const [at, kind, text] of this.log) out.push(`${r1((at - this.t0) / 1000)}\t${kind}\t${text}`);
      out.push('', 'FATOS E TRECHOS DE ORIGEM');
      for (const entry of this.board.factSources()) {
        out.push(`${entry.id}\t${entry.label} ${entry.value}\t${entry.sources.map((source) => `${source.id}: ${source.text}`).join(' | ')}`);
      }
    }
    return out.join('\n');
  }
}
