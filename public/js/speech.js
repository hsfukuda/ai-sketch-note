// Captura contínua da fala pelo microfone usando o reconhecimento de voz do navegador
// (Web Speech API: Chrome, Edge e Safari).
//
// Para o desenho acompanhar a fala, as palavras são entregues ENQUANTO a pessoa fala,
// sem esperar a pausa em que o navegador dá a frase por encerrada. O Chunker cuida disso.

import { later, every, stopEvery } from './timer.js';

// Compara dois trechos sem ligar para maiúsculas e pontuação.
const plain = (t) => String(t).toLowerCase().replace(/[^\p{L}\p{N}\s]/gu, '').replace(/\s+/g, ' ').trim();

/**
 * Recebe o texto reconhecido até agora (que cresce e pode ser revisto) e emite as
 * palavras novas em pequenos blocos. As últimas palavras ficam retidas enquanto a
 * frase não é definitiva, porque são as que o reconhecedor ainda costuma trocar.
 * emit(texto, fecha): "fecha" diz se o bloco termina onde a frase terminou (a pessoa fez
 * uma pausa) ou se ela ainda está falando.
 */
export class Chunker {
  constructor(emit, { minWords = 4, hold = 2, onRevise = null } = {}) {
    this.emit = (t, closes = false) => { if (t) this.out.push(t); emit(t, closes); };
    // Quando a frase fecha, o reconhecedor entrega a versão definitiva dela, que costuma
    // corrigir palavras entregues antes (ouvidas pela metade). onRevise(antes, depois) avisa.
    this.onRevise = onRevise;
    this.out = []; // trechos já entregues da frase atual
    this.minWords = minWords;
    this.hold = hold;
    this.sent = 0; // palavras da frase atual que já foram entregues
    this.words = [];
    this.tail = ''; // o que ainda não foi entregue (vai para a legenda)
  }

  feed(text, final) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    this.paused = false;
    this.words = words;
    if (words.length < this.sent) this.sent = words.length; // o reconhecedor encurtou a frase
    const end = final ? words.length : Math.max(this.sent, words.length - this.hold);
    if (end - this.sent >= (final ? 1 : this.minWords)) {
      this.emit(words.slice(this.sent, end).join(' '), final);
      this.sent = end;
    } else if (final && this.out.length) {
      this.emit('', true); // nada novo, mas a frase fechou
    }
    this.tail = words.slice(this.sent).join(' ');
    if (final) {
      const before = this.out.join(' '), after = words.join(' ');
      if (this.onRevise && before && plain(before) !== plain(after)) this.onRevise(before, after);
      this.reset();
    }
  }

  /**
   * A pessoa fez uma pausa, mas o reconhecedor ainda não fechou a frase (no Chrome isso quase
   * nunca acontece sozinho): entrega as palavras retidas e avisa que a frase terminou, sem
   * esperar. Se depois ele fechar a frase com outras palavras, onRevise corrige.
   */
  pause() {
    if (this.paused || !this.words.length) return;
    this.paused = true;
    if (this.words.length > this.sent) {
      this.emit(this.words.slice(this.sent).join(' '), true);
      this.sent = this.words.length;
      this.tail = '';
    } else if (this.out.length) this.emit('', true);
  }

  /** Entrega o que estava retido (a escuta parou). */
  flush() {
    if (this.words.length > this.sent) this.emit(this.words.slice(this.sent).join(' '), true);
    else if (this.out.length) this.emit('', true); // a escuta parou: a frase acabou aí
    this.reset();
  }

  reset() {
    this.sent = 0;
    this.words = [];
    this.tail = '';
    this.out = [];
  }
}

// O reconhecedor do Chrome às vezes fica preso no meio de uma frase: as últimas palavras
// ficam em prévia, nada mais chega por dezenas de segundos e tudo o que é dito nesse tempo se
// perde (visto em sessões reais: 20 a 50 s presa). Normalmente a frase fecha 1 a 2 s depois de
// uma pausa (nas sessões reais, cerca de 1,5 s). Prévia parada há mais que isto = escuta presa:
// ela é religada, e as palavras já ouvidas são entregues. Em silêncio sem prévia pendente nada
// acontece. A verificação usa o relógio do Worker (timer.js), que não para com a janela oculta.
const STUCK_MS = 2500;
// Pausa na fala: sem palavra nova há este tempo, a frase é dada por terminada (para o desenho),
// sem mexer na escuta.
const PAUSE_MS = 1200;

export class Listener {
  constructor({ onWords, onInterim, onState, onError, onInfo, onRevise }) {
    this.SR = window.SpeechRecognition || window.webkitSpeechRecognition;
    this.supported = Boolean(this.SR);
    this.chunker = new Chunker(onWords, { onRevise });
    this.onInterim = onInterim;
    this.onState = onState;
    this.onError = onError;
    this.onInfo = onInfo;
    this.want = false;
    this.fails = 0;
    this.quick = 0; // sessões seguidas que acabaram logo, sem ouvir nada
    // Para diagnóstico: sketchnote.mic.diag no console do navegador.
    this.diag = { starts: 0, ends: 0, results: 0, lastResult: 0, lastError: '', stuck: 0 };
    // Registro do que o reconhecedor devolveu (só quando o diagnóstico pede; ver diag.js).
    this.trace = null;
  }

  _t(kind, text = '') { this.trace?.push([Date.now(), kind, text]); }

  start(lang) {
    if (!this.supported) { this.onError('unsupported'); return; }
    this.lang = lang;
    this.want = true;
    this.fails = 0;
    this.quick = 0;
    // Uma sessão anterior que não encerrou (reconhecedor travado) é derrubada antes.
    if (this.rec && !this.rec.ended) { try { this.rec.abort(); } catch { /* já parado */ } }
    this._boot();
  }

  stop() {
    this.want = false;
    const rec = this.rec;
    // O botão responde na hora: não espera o reconhecedor, que às vezes trava ao parar.
    this.onState(false);
    if (!rec || rec.ended) return;
    try { rec.stop(); } catch { /* já parado */ }
    later(() => { if (!rec.ended) { try { rec.abort(); } catch { /* já parado */ } } }, 800);
  }

  discardPending() {
    const rec = this.rec;
    this.rec = null;
    this.chunker.reset();
    this.onInterim('');
    if (rec && !rec.ended) { try { rec.abort(); } catch { /* já parado */ } }
    if (this.want) later(() => { if (this.want && !this.rec) this._boot(); }, 150);
  }

  setLang(lang) {
    this.lang = lang;
    if (this.want) { try { this.rec?.stop(); } catch { /* religa no onend */ } }
  }

  _boot() {
    const rec = new this.SR();
    this.rec = rec;
    rec.lang = this.lang;
    rec.continuous = true;
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let base = 0; // primeiro resultado que ainda não é definitivo
    let logged = 0; // resultados definitivos já registrados no diagnóstico
    let since = Date.now();
    let got = false; // esta sessão já entregou alguma palavra
    let lastAt = 0; // última resposta desta sessão
    let stuck = false;
    const check = every(() => {
      if (stuck || this.rec !== rec || !this.want || !lastAt) return;
      if (Date.now() - lastAt > PAUSE_MS) this.chunker.pause();
      if (this.chunker.words.length && Date.now() - lastAt > STUCK_MS) {
        stuck = true;
        this.diag.stuck += 1;
        this._t('presa: religando', this.chunker.words.join(' '));
        // abort() encerra na hora (stop() esperaria o mesmo serviço que está preso).
        try { rec.abort(); } catch { /* religa no onend */ }
      }
    }, 400);

    rec.onstart = () => {
      if (this.rec !== rec) return;
      since = Date.now(); this.diag.starts += 1; this._t('início'); this.onState(true);
    };

    rec.onresult = (e) => {
      if (this.rec !== rec) return;
      this.fails = 0;
      got = true;
      this.quick = 0;
      this.diag.results += 1;
      this.diag.lastResult = Date.now();
      lastAt = Date.now();
      let text = '';
      let final = true;
      for (let i = base; i < e.results.length; i++) {
        text += `${e.results[i][0].transcript} `;
        if (!e.results[i].isFinal) final = false;
      }
      if (this.trace) {
        while (logged < e.results.length && e.results[logged].isFinal) {
          const r = e.results[logged][0];
          this._t(`final ${Math.round((r.confidence || 0) * 100)}%`, r.transcript.trim());
          logged += 1;
        }
      }
      this.chunker.feed(text, final);
      if (final) base = e.results.length;
      this.onInterim(this.chunker.tail);
    };

    rec.onerror = (e) => {
      if (this.rec !== rec) return;
      if (!(stuck && e.error === 'aborted')) this.diag.lastError = e.error || 'erro';
      this._t('erro', e.error || '');
      if (e.error === 'no-speech' || e.error === 'aborted') return;
      if (['not-allowed', 'service-not-allowed', 'audio-capture', 'language-not-supported'].includes(e.error)) {
        this.want = false;
        this.onError(e.error);
      } else if (++this.fails >= 3) {
        this.want = false;
        this.onError(e.error || 'network');
      }
    };

    // O navegador encerra a escuta de tempos em tempos: ela é religada sozinha.
    rec.onend = () => {
      rec.ended = true;
      stopEvery(check);
      // Sessão já substituída (derrubada por um novo início): só limpa.
      if (this.rec !== rec) return;
      // Palavras que estavam em prévia e nunca viraram definitivas (perdidas pelo reconhecedor).
      if (this.trace && this.chunker.words.length) this._t('fim com prévia', this.chunker.words.join(' '));
      this.chunker.flush();
      this.onInterim('');
      this.diag.ends += 1;
      this._t('fim', `${Math.round((Date.now() - since) / 1000)} s`);
      if (!this.want) { this.onState(false); return; }
      // Sessão que acaba logo, sem ter ouvido nada, é sinal de que o navegador ainda não
      // liberou a anterior: a religação espera cada vez um pouco mais, em vez de girar em falso.
      this.quick = !got && Date.now() - since < 1500 ? this.quick + 1 : 0;
      if (this.quick === 4) this.onInfo?.(`listening keeps restarting without hearing anything (${this.diag.lastError || 'no error'})`);
      later(() => { if (this.want && this.rec === rec) this._boot(); }, stuck ? 150 : Math.min(250 * 2 ** this.quick, 3000));
    };

    try { rec.start(); } catch (err) { this.want = false; this.onError(String(err.message || err)); }
  }
}
