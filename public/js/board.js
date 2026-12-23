// O quadro: guarda o modelo do sketchnote (cenas e seus detalhes) e compõe a folha.
// As cenas são grupos soltos de desenhos, de tamanhos diferentes, encaixados uns nos
// outros numa trilha em zigue-zague que segue a ordem da narrativa. Cada cena é ligada
// à seguinte por uma seta colorida. O quadro desenha uma mudança de cada vez.

import { Pen, renderScene, renderPageTitle, renderFooter, PAGE_W, layoutText, ST, KIND_NAMES, COLOR_NAMES, STYLES, tint, useStyle, options } from './blocks.js';
import * as H from './hand.js';
import { findIcon, norm } from './icons.js';
import { tailSegments } from './segments.js';

const NS = 'http://www.w3.org/2000/svg';
const M = 44; // margem da folha
const GAPX = 76; // respiro entre cenas vizinhas (cabe a seta)
const GAPY = 58; // respiro entre uma cena e a que fica embaixo dela
const MAX_DETAILS = 7;
const COLGAP = 30; // respiro entre as colunas e entre as seções da página organizada
const STORE = 'sketchnote-ao-vivo/v3';
const STYLE_STORE = 'sketchnote-ao-vivo/estilo';
const ART_STORE = 'sketchnote-ao-vivo/figuras-ia';
const ART_PARALLEL = 4; // figuras pedidas à IA ao mesmo tempo
const LITE_AFTER = 12; // a partir de quantas cenas a folha entra no modo leve
const STORY_RECENT = 12; // quadros da história que vão para a IA a cada pedido
export const FONTS_URL = 'https://fonts.googleapis.com/css2?family=Caveat:wght@700&family=Caveat+Brush&family=Patrick+Hand&display=swap';

// Cor de uma cena quando a IA não escolhe: pelo assunto do desenho ou, sem pista, em rodízio.
const TONE = {
  red: 'warning cross lock shield swords down fire bug sad wall hourglass umbrella bell',
  green: 'check up smile trophy medal rocket tree plant handshake heart thumbsup health stairs gift',
  blue: 'robot chip database server computer laptop phone cloud code network gear globe wifi document chart pie magnifier tools flask',
  yellow: 'lightbulb star money sun key crown diamond lightning target megaphone bank card cart',
};
function autoColor(icon, n) {
  for (const c in TONE) if (icon && TONE[c].split(' ').includes(icon)) return c;
  return COLOR_NAMES[n % COLOR_NAMES.length];
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const str = (v, max) => {
  if (typeof v !== 'string' && typeof v !== 'number') return '';
  const t = String(v).replace(/[*\s]+/g, ' ').trim();
  if (t.length <= max) return t;
  // Texto longo demais é cortado numa palavra inteira, nunca no meio dela.
  const cut = t.slice(0, max + 1);
  const sp = cut.lastIndexOf(' ');
  return (sp > max * 0.5 ? cut.slice(0, sp) : t.slice(0, max)).replace(/[\s,;:.-]+$/, '');
};
const same = (a, b) => a.toLocaleLowerCase() === b.toLocaleLowerCase();
const factText = (text) => norm(text).replace(/[^\p{L}\p{N}%+−-]+/gu, ' ').trim();
const includesFact = (text, claim) => !claim || ` ${factText(text)} `.includes(` ${factText(claim)} `);
const indicatesNegation = (text) => /\b(?:nao|nunca|jamais|sem|never|not|without|tampoco|no (?:es|son|fue|hay|se))\b/.test(factText(text));
const isFact = (item) => item.fact === true || Boolean(item.value) || /\p{N}/u.test(item.label || '') || indicatesNegation(item.label);
const MARKS = ['star', 'circle', 'alert', 'check', 'question', 'strike']; // marcas feitas por cima do que já existe
const RELS = ['to', 'cause', 'versus', 'same']; // setas direcionadas, tensão e equivalência
const unionSources = (a = [], b = []) => [...new Set([...a, ...b])].slice(-24);
const f = (n) => Math.round(n * 10) / 10;

// O estilo do desenho fica dentro do próprio SVG para que o PNG exportado saia idêntico.
const CSS = `
.board{--ink:#1d1d1b;--paper:#fefefc;--shade:#dcdee1;--c:#fad15c;--p:#e39a00}
.ink{fill:none;stroke:var(--ink);stroke-width:3;stroke-linecap:round;stroke-linejoin:round}
.ink.pen{stroke:var(--p)}
.ink.mk{stroke:var(--c)}
.ink.dash{stroke-dasharray:3 9;stroke-width:2.8}
.fl{stroke:none}
.fl.cfill{fill:var(--c)}
.fl.pfill{fill:var(--p)}
.fl.shade{fill:var(--shade)}
.tx{fill:var(--ink);stroke:none}
.tx.b{stroke:var(--ink);stroke-width:.9px;stroke-linejoin:round}
.tx.b2{stroke-width:1.9px}
.tx.pen{fill:var(--p)}
.tx.pen.b{stroke:var(--p)}
.tx.wh{fill:var(--paper)}
.tx.lbl{paint-order:stroke;stroke:var(--paper);stroke-width:8px;stroke-linejoin:round}
.ink.hat.cfill{stroke:var(--c)}
.ink.hat.pfill{stroke:var(--p)}
.ink.hat.shade{stroke:var(--shade)}
.fl.splash{opacity:.3}
.fl.inkfill{fill:var(--ink)}
#rules{display:none}
#band{display:none}
.tx .kw{stroke:var(--ink);stroke-width:.9px;stroke-linejoin:round}
.tx .kwc{fill:var(--p);stroke:var(--p);stroke-width:1px;stroke-linejoin:round}
.tx.sh{fill:var(--shade)}
.fl.cardfill{fill:var(--c);opacity:.2}
.fl.paperfill{fill:var(--paper)}
.tx.was{opacity:.55}
.fl.bubble{opacity:.55}

.board[data-style=info]{--ink:#22262b;--paper:#ffffff;--shade:#d5d9de}
.board[data-style=info] .ink.mk{opacity:.8}
.board[data-style=memo]{--ink:#1a1a1a;--paper:#ffffff;--shade:#b9b9b9}
.board[data-style=memo] #band{display:block;fill:#f2b5aa;opacity:.34}
.board[data-style=cards]{--ink:#1c1c1c;--paper:#fffaf0;--shade:#d9d4c8}
.board[data-style=cards] .ink.mk{opacity:.9}
.fadeq{animation:ch .2s ease-out var(--d,0s) backwards}

.board[data-style=pencil]{--ink:#2c2c31;--paper:#fbf9f2;--shade:#c4c5c9}
.board[data-style=pencil] .ink{stroke-width:2.3}
.board[data-style=pencil] .ink.ghost,.board[data-style=pencil] .ghostg{opacity:.5}
.board[data-style=pencil] .ink.mk{opacity:.42}
.board[data-style=pencil] .ink.hat{opacity:.9}
.board[data-style=pencil] .ink.hat.pfill{stroke-width:3px}
.board[data-style=pencil] .tx.b{stroke-width:.45px}
.board[data-style=pencil] .tx.b2{stroke-width:1.1px}
.board[data-style=pencil] .inner>g,.board[data-style=pencil] #L-arrows>g,.board[data-style=pencil] #L-title>g{filter:url(#grainP)}

.board[data-style=water]{--ink:#2d3040;--paper:#fdfbf4;--shade:#c6cedb}
.board[data-style=water] .ink{stroke-width:2}
.board[data-style=water] .fl{filter:url(#aguada);opacity:.78}
.board[data-style=water] .fl.splash{opacity:.3}
.board[data-style=water] .fl.shade{opacity:.6}
.board[data-style=water] .ink.mk{filter:url(#aguada);opacity:.6}
.board[data-style=water] .tx.b{stroke-width:.4px}
.board[data-style=water] .tx.b2{stroke-width:1px}

.board[data-style=line]{--ink:#1b1b1d;--paper:#fffdf7;--shade:#e6e6e3}
.board[data-style=line] .ink{stroke-width:2.2}
.board[data-style=line] .fl.cfill{opacity:.8}
.board[data-style=line] .ink.mk{opacity:.75}
.board[data-style=line] .tx.b{stroke-width:.4px}
.board[data-style=line] .tx.b2{stroke-width:1px}

.board[data-style=pen]{--ink:#1c2b6e;--paper:#fdfdfa;--shade:#9aa5cf}
.board[data-style=pen] #rules{display:block}
.board[data-style=pen] .ink{stroke-width:1.6}
.board[data-style=pen] .ink.mk{opacity:.32}
.board[data-style=pen] .ink.hat{opacity:.75}
.board[data-style=pen] .tx.b{stroke-width:.3px}
.board[data-style=pen] .tx.b2{stroke-width:.9px}

.board[data-style=brush]{--ink:#161618;--paper:#f8f3e8;--shade:#b4b8bf}
.board[data-style=brush] .fl.cfill,.board[data-style=brush] .fl.shade{filter:url(#aguada);opacity:.72}
.board[data-style=brush] .fl.splash{opacity:.3}
.board[data-style=brush] .ink.mk{filter:url(#aguada);opacity:.55}
.board[data-style=brush] .tx.b{stroke-width:.5px}
.board[data-style=brush] .tx.b2{stroke-width:1.2px}

.board[data-style=chalk]{--ink:#f4f1e7;--paper:#25322e;--shade:#5d6b66}
.board[data-style=chalk] .ink{stroke-width:3.2}
.board[data-style=chalk] .ink.mk{opacity:.2}
.board[data-style=chalk] .ink.hat{opacity:.6}
.board[data-style=chalk] .ink.hat.pfill{stroke-width:3.4px}
.board[data-style=chalk] .tx.b{stroke-width:.6px}
.board[data-style=chalk] .tx.b2{stroke-width:1.3px}
.board[data-style=chalk] .inner>g,.board[data-style=chalk] #L-arrows>g,.board[data-style=chalk] #L-title>g{filter:url(#grainC)}
.board[data-lite] .inner>g,.board[data-lite] #L-arrows>g,.board[data-lite] #L-title>g,.board[data-lite] .fl,.board[data-lite] .ink.mk{filter:none}
.block{transition:transform .7s cubic-bezier(.3,.1,.2,1),opacity .4s}
.block.gone{opacity:0}
.inner{transform-box:fill-box;transform-origin:center}
.inner.bump{animation:bump .55s ease-out}
#L-arrows{transition:opacity .3s}
.draw{stroke-dasharray:1;animation:draw var(--t,.5s) cubic-bezier(.45,.05,.3,1) var(--d,0s) backwards}
.ch{animation:ch .14s ease-out var(--d,0s) backwards}
.pop{transform-box:fill-box;transform-origin:center;animation:pop var(--t,.4s) ease-out var(--d,0s) backwards}
.fade{animation:ch .6s ease-out var(--d,0s) backwards}
@keyframes draw{0%{stroke-dashoffset:1;opacity:0}1%{opacity:1}100%{stroke-dashoffset:0}}
@keyframes ch{from{opacity:0}}
@keyframes pop{from{opacity:0;transform:scale(.55)}}
@keyframes bump{35%{transform:scale(1.04)}}
@media (prefers-reduced-motion:reduce){.draw,.ch,.pop,.fade,.fadeq,.inner.bump{animation:none}.block{transition:none}}
`;

// Filtros: "wob" treme de leve o traço do marcador; "wobA" e "wobB" tremem mais, como
// mão livre (o B vale para o repasse do lápis); "grainP" e "grainC" dão o grão do lápis
// e do giz; "aguada" borra e desmancha as bordas da tinta de aquarela.
const wob = (id, seed, freq, scale) => `
<filter id="${id}" filterUnits="userSpaceOnUse" x="-14" y="-14" width="128" height="128">
  <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="${scale}" xChannelSelector="R" yChannelSelector="G"/>
</filter>`;
const grain = (id, seed, freq, k, base) => `
<filter id="${id}" x="-4%" y="-4%" width="108%" height="108%">
  <feTurbulence type="fractalNoise" baseFrequency="${freq}" numOctaves="2" seed="${seed}" result="n"/>
  <feColorMatrix in="n" type="matrix" values="0 0 0 0 0  0 0 0 0 0  0 0 0 0 0  ${-k} 0 0 0 ${base}" result="a"/>
  <feComposite in="SourceGraphic" in2="a" operator="in"/>
</filter>`;
const DEFS = `
<pattern id="ruled" width="60" height="40" patternUnits="userSpaceOnUse">
  <path d="M0 39H60" fill="none" stroke="#cbd8ee" stroke-width="1.3"/>
</pattern>${wob('wob', 7, 0.035, 3.2)}${wob('wobA', 4, 0.028, 6)}${wob('wobB', 13, 0.03, 7)}
${grain('grainP', 3, 0.85, 1.5, 1.6)}${grain('grainC', 5, 0.7, 2.1, 1.85)}
<filter id="aguada" x="-25%" y="-25%" width="150%" height="150%">
  <feTurbulence type="fractalNoise" baseFrequency="0.03" numOctaves="3" seed="8" result="n"/>
  <feDisplacementMap in="SourceGraphic" in2="n" scale="9" xChannelSelector="R" yChannelSelector="G" result="d"/>
  <feGaussianBlur in="d" stdDeviation="1.3"/>
</filter>`;

export class Board {
  constructor(svg, stage) {
    this.svg = svg;
    this.stage = stage;
    svg.innerHTML = `<style>${CSS}</style><defs>${DEFS}</defs>`
      + '<rect id="paper" x="-6000" y="-6000" width="20000" height="20000" fill="var(--paper)"/>'
      + '<rect id="rules" x="-6000" y="-6000" width="20000" height="20000" fill="url(#ruled)"/>'
      + '<rect id="band" x="-6000" y="0" width="20000" height="0"/>'
      + '<g id="L-arrows"></g><g id="L-title" class="block"></g><g id="L-blocks"></g><g id="L-foot" class="block"></g>';
    this.Lf = svg.querySelector('#L-foot');
    this.band = svg.querySelector('#band');
    this.La = svg.querySelector('#L-arrows');
    this.Lt = svg.querySelector('#L-title');
    this.Lb = svg.querySelector('#L-blocks');
    this.onchange = null;
    this.onbusy = null;
    let saved = 'marker';
    try { saved = localStorage.getItem(STYLE_STORE) || 'marker'; } catch { /* sem armazenamento */ }
    this.style = STYLES[saved] ? saved : 'marker';
    useStyle(this.style);
    svg.dataset.style = this.skin;
    this.sceneBusy = new Set(); // cenas cuja ilustração a IA está desenhando ou ajustando
    this.artist = null; // função (o que desenhar) -> promessa dos traços; definida pelo app
    this.artQueue = new Map(); // último pedido em espera por figura
    this.artBusy = 0;
    this.revision = 0;
    try { options.art = localStorage.getItem(ART_STORE) === '1'; } catch { options.art = false; }
    this._reset();
    // Se a janela mudar de tamanho de verdade, a folha é rediagramada do zero.
    new ResizeObserver(() => {
      const w = stage.clientWidth, h = stage.clientHeight;
      const [w0, h0] = this.stageSize || [w, h];
      if (Math.abs(w - w0) > 60 || Math.abs(h - h0) > 60) this.W = 0;
      this.layout();
    }).observe(stage);
  }

  _reset() {
    this.revision += 1;
    this.model = { title: '', subtitle: '', footer: '', scenes: new Map(), order: [], links: [], segments: new Map() };
    this.footBox = { w: 0, h: 0 };
    this.cols = 0;
    this.Lf?.replaceChildren();
    this.view = new Map();
    this.drawn = new Set();
    this.q = [];
    this.ns = 0; // contador de cenas
    this.nd = 0; // contador de detalhes
    this.W = 0; // largura da folha; 0 = recalcular a partir da janela
    this.titleBox = { w: 0, h: 0 };
    this.vb = null;
    this.sceneBusy = new Set();
    this.arrowSig = '';
    this.La.replaceChildren();
    this.Lt.replaceChildren();
    this.Lb.replaceChildren();
  }

  /** Troca o estilo de arte e redesenha a folha inteira nele, sem animação. */
  setStyle(id) {
    if (!STYLES[id] || id === this.style) return;
    this.revision += 1;
    this.style = id;
    useStyle(id);
    this.svg.dataset.style = this.skin;
    try { localStorage.setItem(STYLE_STORE, id); } catch { /* sem armazenamento */ }
    this._askArt();
    this._redrawAll();
    this._askScenes();
  }

  /** Estilo de onde vêm papel, tinta e filtros (os estilos de composição reaproveitam um). */
  get skin() { return STYLES[this.style].skin || this.style; }

  /** Estilos em que cada detalhe é uma anotação escrita por extenso ao lado do desenho. */
  get wordy() { return ['notes', 'scene'].includes(STYLES[this.style].comp); }

  /** Tamanho máximo do texto de uma cena (ou seção) e de um detalhe (ou item). */
  _max(isScene) {
    if (this.page) return isScene ? 110 : 100;
    if (this.story) return isScene ? 190 : 60;
    return isScene ? 48 : this.wordy ? 80 : 40;
  }

  /** Parâmetros da página organizada (título, seções em colunas, conclusão), ou undefined. */
  get page() { return STYLES[this.style].page; }

  /** Verdadeiro quando cada cena é uma ilustração única feita pela IA. */
  get illustrates() { return ['scene', 'story'].includes(STYLES[this.style].comp) && Boolean(this.artist); }

  /** História em quadros: cada cena é um momento da narrativa, com sua frase. */
  get story() { return STYLES[this.style].comp === 'story'; }

  // ------------------------------------------- ilustração da cena, que evolui

  /** O que a ilustração da cena deve mostrar agora ('' = cena sem ilustração). */
  _sceneThing(s) {
    if (this.page) return s.kind === 'hero' ? s.pic || s.label || '' : ''; // só a ilustração central
    if (s.kind !== 'idea') return '';
    if (s.icon === 'pie' && /%/.test(s.value)) return '';
    if (s.pic) return s.pic;
    const what = s.label || s.icon;
    if (!what) return '';
    const head = s.label && s.icon ? `${s.label} (${s.icon})` : what;
    const parts = s.details.map((d) => d.label || d.icon).filter(Boolean).slice(0, 5);
    return parts.length ? `${head}, with: ${parts.join(', ')}` : head;
  }

  /**
   * Pede à IA a ilustração de cada cena que mudou. Se a cena já tem uma ilustração, ela
   * vai junto no pedido para ser AJUSTADA (o crocodilo vira o crocodilo comendo alguém),
   * em vez de trocada por outra. Um pedido por cena de cada vez: o seguinte parte do
   * desenho que acabou de chegar.
   */
  _askScenes() {
    if (!this.artist || !(this.illustrates || this.page)) return;
    for (const s of this.model.scenes.values()) {
      if (this.sceneBusy.size >= ART_PARALLEL) break;
      const want = this._sceneThing(s);
      if (!want || want === s.sartShows || want === s.sartFail || this.sceneBusy.has(s.id)) continue;
      this.sceneBusy.add(s.id);
      const extra = { scene: true, about: this.model.title };
      if (s.sart?.length) { extra.base = s.sart; extra.baseShows = s.sartShows || ''; }
      else if (this.story) {
        // Quadro novo de uma história: o quadro anterior vai como referência, para os
        // mesmos personagens saírem com a mesma cara.
        const order = this.model.order;
        for (let i = order.indexOf(s.id) - 1; i >= 0; i--) {
          const prev = this.model.scenes.get(order[i]);
          if (prev?.sart?.length) { extra.ref = prev.sart; extra.refShows = prev.sartShows || ''; break; }
        }
      }
      Promise.resolve(this.artist(want, extra)).catch(() => null).then((paths) => {
        if (this.model.scenes.get(s.id) !== s) return; // a folha foi limpa nesse meio tempo
        this.sceneBusy.delete(s.id);
        if (this._sceneThing(s) !== want) {
          this._askScenes();
          return;
        }
        if (Array.isArray(paths) && paths.length > 1) {
          s.sart = paths;
          s.sartShows = want;
          delete s.sartFail;
          this.save();
          if (this.illustrates || this.page) {
            this.q.push(() => {
              if (!(this.illustrates || this.page) || this.model.scenes.get(s.id) !== s
                  || s.sart !== paths || this._sceneThing(s) !== want) return 0;
              return this._upsert(structuredClone(s));
            });
            this._run();
          }
        } else {
          s.sartFail = want; // não insiste no mesmo pedido
        }
        this.onchange?.();
        this._askScenes();
      });
    }
    this.onchange?.();
  }

  /** Redesenha a folha inteira, sem animação, com o estilo e as opções em vigor. */
  _redrawAll() {
    if (this.Lt.firstChild) this._title(this.shownTitle, false);
    this._footer(false);
    this.cols = 0; // as colunas da página organizada são refeitas
    for (const b of this.view.values()) {
      const scene = this.model.scenes.get(b.id);
      if (scene) b.data = structuredClone(scene);
      const r = renderScene(b.inner, b.data, {}, false);
      b.w = r.w;
      b.h = r.h;
      b.hero = r.hero;
    }
    this.layout();
    clearTimeout(this.arrowTimer);
    this._arrows(false);
    this.La.style.opacity = 1;
  }

  // ------------------------------------------------- figuras feitas pela IA

  get art() { return options.art; }

  /** Quantas figuras a IA ainda está desenhando. */
  get artPending() { return this.artBusy + this.artQueue.size + this.sceneBusy.size; }

  /** Liga ou desliga as figuras desenhadas do zero pela IA. */
  setArt(on) {
    options.art = Boolean(on);
    try { localStorage.setItem(ART_STORE, options.art ? '1' : '0'); } catch { /* sem armazenamento */ }
    if (!options.art) this.artQueue.clear();
    this._askArt();
    this._redrawAll();
    this.onchange?.();
  }

  /** O que pedir à IA para desenhar no lugar de um item ('' = nada a pedir). */
  _thing(item, scene) {
    const isScene = item === scene;
    if (isScene && scene.kind !== 'idea') return ''; // frase-chave e pergunta não têm figura
    if (item.icon === 'pie' && /%/.test(item.value)) return ''; // gráfico de pizza é desenhado pelo app
    if (isScene && !this.page && item.pic) return item.pic;
    const what = item.label || item.icon;
    if (!what) return '';
    const hints = [];
    if (item.label && item.icon) hints.push(item.icon); // o ícone escolhido ajuda a entender o nome
    if (!isScene && !item.label && scene.label) hints.push(`about: ${scene.label}`);
    return hints.length ? `${what} (${hints.join('; ')})` : what;
  }

  /**
   * Pede à IA a figura de cada item que ainda não tem uma. A figura da biblioteca fica
   * na folha enquanto isso; quando a da IA chega, o item é redesenhado com ela.
   */
  _askArt() {
    if (!options.art || !this.artist || this.illustrates) return; // na cena ilustrada a figura é a cena toda
    for (const scene of this.model.scenes.values()) {
      for (const item of [scene, ...scene.details]) {
        const thing = this._thing(item, scene);
        if ((item.artFor || '') === thing) continue;
        item.artFor = thing; // pedido (ou atendido) para este assunto: não pede de novo
        item.art = null;
        if (thing) this.artQueue.set(item, { scene, item, thing });
        else this.artQueue.delete(item);
      }
    }
    this._pumpArt();
  }

  /** Confere a figura pelo objeto: limpar a folha pode fazer os mesmos IDs reaparecerem. */
  _sceneForArt({ scene, item, thing }) {
    if (item.artFor !== thing) return null;
    let owner = scene;
    if (item !== scene && !scene.details.includes(item)) {
      const found = this._findDetail(item.id);
      if (found?.detail !== item) return null;
      owner = found.scene;
    }
    if (this.model.scenes.get(owner.id) !== owner || this._thing(item, owner) !== thing) return null;
    return owner;
  }

  _pumpArt() {
    while (this.artBusy < ART_PARALLEL && this.artQueue.size) {
      const [item, job] = this.artQueue.entries().next().value;
      this.artQueue.delete(item);
      if (item.art || !this._sceneForArt(job)) continue;
      this.artBusy += 1;
      Promise.resolve(this.artist(job.thing)).catch(() => null).then((paths) => {
        this.artBusy -= 1;
        const scene = this._sceneForArt(job);
        if (scene && !item.art && Array.isArray(paths) && paths.length) {
          item.art = paths;
          this.save();
          if (options.art && !this.illustrates) {
            this.q.push(() => {
              if (!options.art || this.illustrates || this._sceneForArt(job) !== scene || item.art !== paths) return 0;
              return this._upsert(structuredClone(scene));
            });
            this._run();
          }
        }
        this.onchange?.();
        this._pumpArt();
      });
    }
    this.onchange?.();
  }

  /** Quantos desenhos há na folha (cenas e detalhes). */
  get count() {
    let n = 0;
    for (const s of this.model.scenes.values()) n += 1 + s.details.length;
    return n;
  }

  /** Estado enviado à IA (já inclui o que ainda está na fila para ser desenhado). */
  getState() {
    const m = this.model;
    const slim = (o, keys) => {
      const out = { id: o.id };
      for (const k of keys) if (o[k]) out[k] = o[k];
      return out;
    };
    if (this.story) {
      // História em quadros: só os momentos, em ordem, com a frase e o que a figura mostra.
      // O pedido tem tamanho limitado: só os quadros recentes vão por inteiro, e a descrição
      // da figura só nos três últimos (os únicos que ainda podem ser ajustados).
      const recent = m.order.slice(-STORY_RECENT);
      return {
        title: m.title,
        ...(m.order.length > recent.length ? { earlierBeats: m.order.length - recent.length } : {}),
        beats: recent.map((id, i) => {
          const s = m.scenes.get(id);
          const out = { id: s.id, text: s.label, ...(s.link ? { link: s.link } : {}), ...(isFact(s) ? { fact: true } : {}) };
          if (i >= recent.length - 3) { out.key = s.key || ''; out.pic = s.pic || ''; }
          return out;
        }),
      };
    }
    if (this.page) {
      // Página organizada: seções com seus itens (frases curtas com palavra de destaque).
      return {
        title: m.title,
        subtitle: m.subtitle,
        footer: m.footer,
        sections: m.order.map((id) => {
          const s = m.scenes.get(id);
          const out = slim(s, ['icon', 'label', 'value', 'color', 'key', 'pic', 'mark', 'fact']);
          out.kind = s.kind === 'idea' ? (s.ordered ? 'steps' : 'list') : s.kind;
          out.items = s.details.map((d) => slim(d, ['icon', 'label', 'value', 'key', 'mark', 'fact']));
          if (s.details.length >= 6) out.full = true;
          return out;
        }),
        links: m.links.map(({ from, to, rel, label }) => ({ from, to, rel: rel || 'to', ...(label ? { label } : {}) })),
      };
    }
    return {
      title: m.title,
      scenes: m.order.map((id) => {
        const s = m.scenes.get(id);
        const out = slim(s, ['icon', 'label', 'value', 'link', 'color', 'ordered', 'pic', 'mark', 'fact']);
        if (s.kind !== 'idea') out.kind = s.kind;
        out.details = s.details.map((d) => slim(d, ['icon', 'label', 'value', 'mark', 'fact']));
        if (s.details.length >= 4) out.full = true; // a IA deve abrir outra cena
        return out;
      }),
      links: m.links.map(({ from, to, rel, label }) => ({ from, to, rel: rel || 'to', ...(label ? { label } : {}) })),
    };
  }

  // ---------------------------------------------------------------- operações

  /** Recebe { title, ops } e agenda o desenho. */
  enqueue(resp, onFirstScene, segments = []) {
    const m = this.model;
    const title = str(resp?.title, 60);
    const subtitle = str(resp?.subtitle, 70);
    const newSub = this.page && subtitle && subtitle !== m.subtitle;
    if (newSub) m.subtitle = subtitle;
    if ((title && title !== m.title) || (newSub && (title || m.title))) {
      if (title) m.title = title;
      const shown = m.title;
      this.q.push(() => this._title(shown));
    }
    const footer = str(resp?.footer, 90);
    const ops = Array.isArray(resp?.ops) ? resp.ops : [];
    if (title || newSub || (this.page && footer) || ops.length) this.revision += 1;
    if (this.page && footer && footer !== m.footer) {
      m.footer = footer;
      this.q.push(() => this._footer());
    }
    // Várias operações sobre a mesma cena viram um único redesenho.
    this.touched = new Set();
    this.refs = {}; // nomes provisórios que a IA dá a itens novos, para ligá-los na mesma resposta
    const evidence = tailSegments(segments);
    const confirmed = new Set(evidence.map(({ id }) => id));
    m.segments ||= new Map();
    for (const segment of evidence) {
      const saved = m.segments.get(segment.id);
      if (!saved || saved.text.length < segment.text.length) m.segments.set(segment.id, segment);
    }
    const cite = (item) => {
      const cited = Array.isArray(item?.sources) ? item.sources.filter((id) => confirmed.has(id)) : [];
      return { ...item, sources: cited.length ? unionSources(cited) : [...confirmed] };
    };
    for (const op of ops) {
      if (!op || typeof op !== 'object') continue;
      const sourced = cite(op);
      for (const key of ['details', 'items']) if (Array.isArray(op[key])) sourced[key] = op[key].map(cite);
      try { this._apply(sourced); } catch (e) { console.warn('operação ignorada', op, e); }
    }
    this._askArt();
    this._askScenes();
    for (const id of this.touched) {
      if (!m.scenes.has(id)) continue;
      const snap = structuredClone(m.scenes.get(id));
      this.q.push(() => {
        const duration = this._upsert(snap);
        onFirstScene?.(id);
        onFirstScene = null;
        return duration;
      });
    }
    this.save();
    this._run();
  }

  _findDetail(id) {
    if (!id) return null;
    for (const scene of this.model.scenes.values()) {
      const i = scene.details.findIndex((d) => d.id === id);
      if (i >= 0) return { scene, detail: scene.details[i], i };
    }
    return null;
  }

  _merge(o, op, isScene) {
    const page = Boolean(this.page);
    const corrected = op.fix === true;
    const before = { value: o.value, key: o.key, label: o.label, icon: o.icon, mark: o.mark, sources: o.sources };
    const maxLabel = !isScene && (op.fact === true || o.fact)
      ? Math.max(this._max(true), this._max(false)) : this._max(isScene);
    let label = typeof op.label === 'string' ? str(op.label, maxLabel) : o.label;
    let value = op.value === undefined ? o.value : str(op.value, 12);
    const losesLabel = !includesFact(label, o.label);
    const losesValue = !includesFact(value, o.value) && !includesFact(label, o.value);
    if (!corrected && isFact(o) && (losesLabel || losesValue)) {
      const nextKind = op.kind || o.kind;
      const showsDetails = isScene && !this.story && !['quote', 'question', 'formula', 'versus'].includes(nextKind);
      if (showsDetails) {
        // A legenda pode evoluir. A afirmação anterior ganha seu próprio ID na folha.
        this._addDetail(o, { ...before, fact: true, ...(o.mark === 'strike' ? { mark: 'strike' } : {}) });
        delete o.fact;
        delete o.sources;
      } else {
        // Detalhes e quadros narrativos mantêm a afirmação que já ocupava esse ID.
        if (losesLabel) {
          const combined = `${o.label} · ${label}`;
          label = isScene && label && combined.length <= maxLabel ? combined : o.label;
        }
        if (losesValue) value = o.value;
      }
    }
    if (op.fact === true) o.fact = true;
    if (op.mark !== undefined) o.mark = MARKS.includes(op.mark) ? op.mark : '';
    o.label = label;
    if (typeof op.key === 'string') o.key = str(op.key, 50);
    const icon = str(op.icon, 30).toLowerCase();
    if (icon) { o.icon = icon; o.draw = null; }
    if (Array.isArray(op.draw) && !icon) o.draw = op.draw.filter((d) => typeof d === 'string').slice(0, 8);
    o.value = value;
    const changed = o.label !== before.label || o.value !== before.value;
    const changedStatus = (o.mark === 'strike') !== (before.mark === 'strike');
    if (op.sources?.length && (changed || changedStatus || !o.sources?.length)) {
      o.sources = unionSources(corrected && changed ? [] : o.sources, op.sources);
    }
    // O número que já está escrito na frase não é repetido em destaque.
    const low = (t) => String(t || '').toLocaleLowerCase();
    if (page && !isScene && o.value && low(o.label).includes(low(o.value))) o.value = '';
    if (corrected) {
      // Correção: o que valia antes continua na folha, riscado, ao lado do novo. Só vale
      // quando o conteúdo antigo realmente saiu (não é apenas a mesma coisa reescrita).
      const now = `${low(o.label)} ${low(o.value)}`;
      const gone = (t) => t && !now.includes(low(t));
      if (gone(before.value)) o.was = before.value;
      else if (gone(before.key) && /\d/.test(before.key)) o.was = before.key; // só números: palavra solta não explica nada
      else if (gone(before.label) && before.label.length <= 26) o.was = before.label;
      if (changed && o.was && before.sources?.length) o.wasSources = before.sources;
    }
    if (!isScene) {
      // Uma palavra que só repete o que o desenho já mostra não é escrita.
      if (!page && !o.fact && o.label && !/\s/.test(o.label) && o.icon && findIcon(o.label) === o.icon) o.label = '';
      return;
    }
    if (COLOR_NAMES.includes(op.color)) o.color = op.color;
    if (typeof op.pic === 'string') o.pic = str(op.pic, 140);
    else if (corrected && (o.label !== before.label || o.value !== before.value || o.icon !== before.icon)) delete o.pic;
    if (op.link !== undefined) o.link = str(op.link, 22);
    if (KIND_NAMES.includes(op.kind)) o.kind = op.kind;
    if (typeof op.ordered === 'boolean') o.ordered = op.ordered;
  }

  _addDetail(scene, d) {
    const value = str(d?.value, 12), icon = str(d?.icon, 30).toLowerCase();
    const maxLabel = d?.fact === true ? Math.max(this._max(true), this._max(false)) : this._max(false);
    let label = str(d?.label, maxLabel);
    if (!this.page && d?.fact !== true && label && !/\s/.test(label) && icon && findIcon(label) === icon) label = ''; // o desenho já diz
    if (!label && !value && !icon && !Array.isArray(d?.draw)) return null;
    // O mesmo nome (ou, sem nome, o mesmo desenho) não entra duas vezes na cena.
    const dup = scene.details.find((x) => (label ? same(x.label, label) : !x.label && icon && x.icon === icon)
      && (!x.value || !value || same(x.value, value) || d?.fix === true));
    const ref = str(d?.ref, 24);
    if (dup) { this._merge(dup, d, false); if (ref) this.refs[ref] = dup.id; return dup; }
    const det = { id: `d${++this.nd}`, icon: '', draw: null, label: '', value: '' };
    this._merge(det, d, false);
    if (ref) this.refs[ref] = det.id;
    scene.details.push(det);
    this._place1(scene, det, d?.pos);
    if (scene.details.length > MAX_DETAILS + (this.page ? 1 : 0)) {
      // O limite de apresentação cede quando todos os detalhes carregam fatos.
      const removable = scene.details.filter((x) => !isFact(x));
      const out = removable.find((x) => x !== det && !x.mark && !x.was)
        || removable.find((x) => x !== det && !x.mark) || removable[0];
      if (out) {
        scene.details.splice(scene.details.indexOf(out), 1);
        this._relink(out.id, '');
        if (out === det) return null;
      }
    }
    return det;
  }

  /** "O mais importante" é um só: a estrela nova tira a dos outros detalhes da cena. */
  _oneStar(scene, det) {
    if (det?.mark !== 'star') return;
    for (const d of scene.details) if (d !== det && d.mark === 'star') d.mark = '';
  }

  /** Põe um detalhe na posição pedida dentro da cena (1 = primeiro). */
  _place1(scene, det, pos) {
    const n = Number(pos);
    if (!Number.isInteger(n) || n < 1) return;
    const i = scene.details.indexOf(det);
    if (i < 0) return;
    scene.details.splice(i, 1);
    scene.details.splice(Math.min(n - 1, scene.details.length), 0, det);
  }

  /** As ligações de "from" passam a valer para "to" (ou somem, se "to" for vazio). */
  _relink(from, to) {
    const m = this.model, seen = new Set();
    m.links = m.links
      .map((l) => ({ ...l, from: l.from === from ? to : l.from, to: l.to === from ? to : l.to }))
      .filter((l) => {
        const k = [l.from, l.to].sort().join('~');
        if (!l.from || !l.to || l.from === l.to || seen.has(k)) return false;
        seen.add(k);
        return true;
      });
  }

  /**
   * Depois que a animação termina, o desenho é "assentado": cada letra animada era um nó
   * próprio, e cada traço guardava a sua animação. Juntar as letras e soltar as animações
   * deixa a folha leve, para que ela não fique mais lenta à medida que se enche.
   */
  _settleSoon(holder, root, dur) {
    clearTimeout(holder.settleTimer);
    holder.settleTimer = setTimeout(() => this._settle(root), (Math.max(dur, 0) + 1.4) * 1000);
  }

  _settle(root) {
    if (!root.isConnected) return;
    for (const te of root.querySelectorAll('text')) {
      if (!te.querySelector('tspan.ch')) continue;
      const runs = [];
      for (const sp of te.childNodes) {
        const cls = (sp.getAttribute?.('class') || '').replace(/\bch\b/, '').trim();
        const last = runs[runs.length - 1];
        if (last && last.cls === cls) last.text += sp.textContent;
        else runs.push({ cls, text: sp.textContent });
      }
      te.replaceChildren(...runs.map((r) => {
        if (!r.cls) return document.createTextNode(r.text);
        const sp = document.createElementNS(NS, 'tspan');
        sp.setAttribute('class', r.cls);
        sp.textContent = r.text;
        return sp;
      }));
    }
    for (const e of root.querySelectorAll('.draw,.pop,.fade,.fadeq')) {
      e.classList.remove('draw', 'pop', 'fade', 'fadeq');
      e.style.removeProperty('--d');
      e.style.removeProperty('--t');
    }
  }

  /** Tira uma cena inteira da folha; "to" herda as ligações dela. */
  _dropScene(id, to = '') {
    const m = this.model, s = m.scenes.get(id);
    if (!s) return;
    for (const d of s.details) this._relink(d.id, to);
    this._relink(id, to);
    m.scenes.delete(id);
    m.order = m.order.filter((x) => x !== id);
    this.touched.delete(id);
    this.q.push(() => this._remove(id));
    this.q.push(() => { this._arrowsSoon(false); return 0; });
  }

  /** Move um detalhe para outra cena. */
  _moveDetail(found, dest) {
    if (!dest || dest === found.scene) return;
    found.scene.details.splice(found.scene.details.indexOf(found.detail), 1);
    dest.details.push(found.detail);
    this.touched.add(found.scene.id);
    this.touched.add(dest.id);
  }

  _apply(op) {
    const m = this.model;
    // A página organizada fala em seções e itens; por dentro são as mesmas cenas e detalhes.
    const kind = { section: 'scene', item: 'detail' }[op.op] || op.op;
    const id = str(op.id, 24);

    if (kind === 'scene') {
      let s = m.scenes.get(id);
      // "from": um item que virou assunto próprio é promovido a cena (e sai de onde estava).
      const origin = this._findDetail(str(op.from, 24));
      if (origin && !s) op = { label: origin.detail.label, icon: origin.detail.icon,
        value: origin.detail.value || undefined, fact: isFact(origin.detail), ...op,
        sources: unionSources(origin.detail.sources, op.sources) };
      if (!s) {
        if (!str(op.label, 46) && !str(op.icon, 30)) return;
        let sid = id && !this._findDetail(id) ? id : '';
        if (!sid) { do { this.ns += 1; } while (m.scenes.has(`s${this.ns}`)); sid = `s${this.ns}`; }
        const num = /^s(\d+)$/.exec(sid);
        if (num) this.ns = Math.max(this.ns, Number(num[1]));
        s = { id: sid, kind: 'idea', icon: '', draw: null, label: '', value: '', link: '', color: '', ordered: false, details: [] };
        m.scenes.set(sid, s);
        m.order.push(sid);
        s.n = m.order.length; // número do quadro, na ordem em que a história é contada
      }
      this._merge(s, op, true);
      if (!s.color) s.color = autoColor(s.icon, m.order.indexOf(s.id));
      const items = Array.isArray(op.details) ? op.details : Array.isArray(op.items) ? op.items : [];
      for (const d of items.slice(0, 6)) this._addDetail(s, d);
      if (origin && origin.scene !== s) {
        origin.scene.details.splice(origin.scene.details.indexOf(origin.detail), 1);
        this.touched.add(origin.scene.id);
        this._relink(origin.detail.id, s.id);
      }
      // "take": itens que já estavam na folha passam a fazer parte desta cena (agrupamento).
      for (const tid of Array.isArray(op.take) ? op.take.slice(0, 8) : []) {
        const found = this._findDetail(str(tid, 24));
        if (found) this._moveDetail(found, s);
      }
      if (str(op.ref, 24)) this.refs[str(op.ref, 24)] = s.id;
      this.touched.add(s.id);
    } else if (kind === 'detail') {
      const target = m.scenes.get(str(op.of, 24)) || m.scenes.get(m.order[m.order.length - 1]);
      if (!target) return;
      const found = this._findDetail(id);
      if (found) {
        this._merge(found.detail, op, false);
        this._place1(found.scene, found.detail, op.pos);
        this._oneStar(found.scene, found.detail);
        this.touched.add(found.scene.id);
      } else {
        this._oneStar(target, this._addDetail(target, op));
        this.touched.add(target.id);
      }
    } else if (kind === 'update') {
      const s = m.scenes.get(id);
      if (s) {
        this._merge(s, op, true);
        this.touched.add(s.id);
        return;
      }
      const found = this._findDetail(id);
      if (!found) return;
      this._merge(found.detail, op, false);
      this.touched.add(found.scene.id);
      const dest = m.scenes.get(str(op.of, 24));
      this._moveDetail(found, dest); // com "of", o detalhe muda de cena
      this._place1(dest || found.scene, found.detail, op.pos);
      this._oneStar(dest || found.scene, found.detail);
    } else if (kind === 'remove') {
      const s = m.scenes.get(id);
      if (s) {
        if (op.fix === true || (!isFact(s) && !s.details.some(isFact))) this._dropScene(id);
      } else {
        const found = this._findDetail(id);
        if (!found || (isFact(found.detail) && op.fix !== true)) return;
        found.scene.details.splice(found.i, 1);
        this._relink(id, '');
        this.touched.add(found.scene.id);
      }
    } else if (kind === 'merge') {
      // Vários elementos que são a mesma coisa viram um só: o primeiro fica, os outros somem.
      const ids = (Array.isArray(op.ids) ? op.ids : []).map((x) => str(x, 24)).filter(Boolean).slice(0, 6);
      const keep = m.scenes.get(ids[0]);
      if (keep) {
        for (const other of ids.slice(1)) {
          const o = m.scenes.get(other);
          if (o && o !== keep) {
            if (isFact(o) && (!same(keep.label, o.label) || keep.value !== o.value)) this._addDetail(keep, { ...o, fact: true });
            for (const d of [...o.details]) this._moveDetail({ scene: o, detail: d }, keep);
            this._dropScene(other, keep.id);
          } else {
            const found = this._findDetail(other);
            if (found) this._moveDetail(found, keep);
          }
        }
        this._merge(keep, op, true);
        this.touched.add(keep.id);
        return;
      }
      const first = this._findDetail(ids[0]);
      if (!first) return;
      for (const other of ids.slice(1)) {
        const found = this._findDetail(other);
        if (!found || found.detail === first.detail) continue;
        if (isFact(found.detail) && (!same(first.detail.label, found.detail.label) || first.detail.value !== found.detail.value)) continue;
        if (found.detail.fact) first.detail.fact = true;
        if (found.detail.sources?.length) first.detail.sources = unionSources(first.detail.sources, found.detail.sources);
        if (!first.detail.value && found.detail.value) first.detail.value = found.detail.value;
        if (!first.detail.icon && found.detail.icon) first.detail.icon = found.detail.icon;
        found.scene.details.splice(found.scene.details.indexOf(found.detail), 1);
        this._relink(other, first.detail.id);
        this.touched.add(found.scene.id);
      }
      this._merge(first.detail, op, false);
      this.touched.add(first.scene.id);
    } else if (kind === 'link') {
      // Relação entre duas coisas já desenhadas. Na página organizada ela liga itens ou
      // seções; na composição livre, as cenas em que eles estão.
      const end = (x) => {
        const v = this.refs[x] || x;
        if (m.scenes.has(v)) return v;
        const found = this._findDetail(v);
        return found ? (this.page ? v : found.scene.id) : '';
      };
      const from = end(str(op.from, 24)), to = end(str(op.to, 24));
      if (!from || !to || from === to) return;
      const rel = op.rel ?? 'to';
      if (rel !== 'none' && !RELS.includes(rel)) return;
      const old = m.links.find((l) => (l.from === from && l.to === to) || (l.from === to && l.to === from));
      if (old?.rel === 'cause' && (rel !== 'cause' || old.from !== from) && op.fix !== true) return;
      if (rel === 'none') m.links = m.links.filter((l) => l !== old);
      else {
        const link = { from, to, rel, label: str(op.label, 18),
          sources: unionSources(op.fix === true ? [] : old?.sources, op.sources) };
        if (old) { this.drawn.delete(`${old.from}~${old.to}`); Object.assign(old, link); } else m.links.push(link);
      }
      this.q.push(() => { this._arrowsSoon(false); return 0.7; });
    }
  }

  async _run() {
    if (this.running) return;
    this.running = true;
    this.onbusy?.(true);
    while (this.q.length) {
      const task = this.q.shift();
      let dur = 0;
      try { dur = task() || 0; } catch (e) { console.error(e); }
      this.onchange?.();
      // Com fila longa a mão acelera, para não ficar atrás da conversa.
      // A espera é curta de propósito: o traço continua animando enquanto o próximo começa.
      const pace = this.q.length > 2 ? 0.25 : this.q.length ? 0.5 : 0.8;
      // Janela coberta ou em outra aba: o navegador segura os temporizadores (1 s ou mais
      // cada um), e esperar a animação só faria a fila crescer. O desenho é aplicado direto.
      if (!document.hidden) await sleep(Math.min(dur, 1.5) * 1000 * pace + 80);
    }
    this.running = false;
    this.onbusy?.(false);
  }

  // ------------------------------------------------------------------ desenho

  /** Título: letra de pincel branca dentro de uma nuvem colorida, no canto da folha. */
  _title(title, animate = true) {
    const g = this.Lt;
    g.replaceChildren();
    if (this.page) {
      // Página organizada: faixa de título centralizada no topo, com subtítulo.
      const inner = document.createElementNS(NS, 'g');
      g.appendChild(inner);
      const r = renderPageTitle(inner, title, this.model.subtitle, Math.min((this.W || 1300) - 2 * M, 1040), animate);
      this.shownTitle = title;
      this.titleBox = { w: r.w, h: r.h };
      if (animate) this._settleSoon(this.Lt, this.Lt, r.dur);
      this.layout();
      return r.dur;
    }
    if (!title) { this.titleBox = { w: 0, h: 0 }; this.layout(); return 0; }
    const inner = document.createElementNS(NS, 'g');
    tint(inner, 'yellow');
    g.appendChild(inner);
    const pen = new Pen(inner, `title/${title}`, animate);
    const tl = layoutText(title, ST.title, 300);
    const bw = tl.w + 92, bh = tl.h + 64;
    const cloud = H.cloud(H.rng(`titlecloud/${title}`), 0, 0, bw, bh);
    const st = STYLES[this.style];
    const ink = st.inkTitle; // fora do marcador a nuvem tem contorno e a letra é da cor da tinta
    if (!st.bareTitle) pen.fill(cloud, { cls: ink ? 'cfill' : 'pfill', dur: 0.45 });
    if (ink) pen.stroke(cloud, { cls: st.bareTitle ? 'pen' : '', sw: st.bareTitle ? 4.2 : 3.2, dur: 0.6 });
    pen.text(tl, (bw - tl.w) / 2, (bh - tl.h) / 2 - 2, { cls: ink ? '' : 'wh', align: 'middle', w: tl.w });
    this.shownTitle = title;
    this.titleBox = { w: bw, h: bh };
    if (animate) this._settleSoon(this.Lt, this.Lt, pen.t);
    this.layout();
    return pen.t;
  }

  /** Faixa de conclusão no pé da página organizada. */
  _footer(animate = true) {
    const text = this.page ? this.model.footer : '';
    const r = renderFooter(this.Lf, text, Math.min((this.W || 1300) - 2 * M, 1040), animate);
    this.footBox = { w: r.w, h: r.h };
    if (animate) this._settleSoon(this.Lf, this.Lf, r.dur);
    this.layout();
    return r.dur;
  }

  _upsert(snap, animate = true) {
    let b = this.view.get(snap.id);
    let fresh;
    if (!b) {
      const r = H.rng(`pos/${snap.id}`);
      b = { id: snap.id, rot: f(H.jit(r, 1.3)), jx: f(H.jit(r, 12)), jy: f(r() * 26), isNew: true };
      b.g = document.createElementNS(NS, 'g');
      b.g.setAttribute('class', 'block');
      b.g.dataset.id = snap.id;
      b.inner = document.createElementNS(NS, 'g');
      b.inner.setAttribute('class', 'inner');
      b.g.appendChild(b.inner);
      this.Lb.appendChild(b.g);
      this.view.set(snap.id, b);
      fresh = { all: true };
    } else {
      const o = b.data;
      const art = (x) => (options.art && x.art?.length ? `${x.art.length}/${x.art[0].slice(0, 24)}` : '');
      const key = (x) => JSON.stringify([x.icon, x.draw, x.label, x.value, x.key, x.mark, x.was, art(x)]);
      const old = new Map(o.details.map((d) => [d.id, key(d)]));
      const pic = (x) => ((this.illustrates || this.page) && x.sart?.length ? x.sart.join('|') : '');
      fresh = {
        // A primeira ilustração troca a composição inteira; as seguintes só ajustam o desenho.
        all: o.kind !== snap.kind || o.color !== snap.color || o.ordered !== snap.ordered || !pic(o) !== !pic(snap),
        sart: pic(o) !== pic(snap),
        oldPaths: new Set(o.sart || []),
        main: key(o) !== key(snap),
        newDetails: new Set(snap.details.filter((d) => old.get(d.id) !== key(d)).map((d) => d.id)),
      };
      if (animate) {
        b.inner.classList.remove('bump');
        b.inner.getBoundingClientRect();
        b.inner.classList.add('bump');
      }
    }
    b.data = snap;
    const r = renderScene(b.inner, snap, fresh, animate);
    b.w = r.w;
    b.h = r.h;
    b.hero = r.hero;
    b.anchors = r.anchors || {};
    if (animate) this._settleSoon(b, b.inner, r.dur);
    this.layout();
    if (animate && this.scrolls) b.g.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    return r.dur;
  }

  _remove(id) {
    const b = this.view.get(id);
    if (!b) return 0;
    this.view.delete(id);
    b.g.classList.add('gone');
    setTimeout(() => b.g.remove(), 420);
    this.layout();
    return 0.45;
  }

  // ------------------------------------------------------------------- layout

  /** Cenas já desenhadas, na ordem da narrativa. */
  _path() {
    return this.model.order.map((id) => this.view.get(id)).filter(Boolean);
  }

  /**
   * Encaixa as cenas na folha: seguem em zigue-zague (ida, volta, ida...) e cada uma
   * desce até encostar no que já está acima dela, como numa folha desenhada à mão.
   * Devolve a altura usada.
   */
  _place() {
    if (this.page) return this._placePage();
    const W = this.W, path = this._path();
    const placed = [];
    const floor = (x0, x1) => Math.max(M - GAPY, ...placed.filter((r) => r.x1 > x0 && r.x0 < x1).map((r) => r.y1));
    let x = M, dir = 1, row = 0, bottom = M;
    if (this.titleBox.w) {
      placed.push({ x0: M - 30, x1: M + this.titleBox.w + 14, y1: M + this.titleBox.h + 16 - GAPY * 0.45 });
      x = M + this.titleBox.w + GAPX * 0.9;
      bottom = M + this.titleBox.h + 20;
    }
    for (const b of path) {
      const w = Math.min(b.w, W - 2 * M);
      if (dir > 0 && x + w > W - M && x > M + 1) { dir = -1; row += 1; x = W - M; }
      else if (dir < 0 && x - w < M && x < W - M - 1) { dir = 1; row += 1; x = M; }
      const left = dir > 0 ? x : x - w;
      b.row = row;
      b.x = f(Math.max(M, Math.min(W - M - w, left + b.jx)));
      b.y = f(floor(b.x - GAPX * 0.35, b.x + w + GAPX * 0.35) + GAPY + (row ? b.jy * 0.5 : b.jy));
      placed.push({ x0: b.x, x1: b.x + w, y1: b.y + b.h });
      bottom = Math.max(bottom, b.y + b.h);
      x = dir > 0 ? left + w + GAPX : left - GAPX;
    }
    return bottom + M * 0.8;
  }

  /**
   * Página organizada: título no topo, seções em colunas de largura fixa e conclusão no
   * pé. Cada seção nova entra na coluna mais curta e fica nela, para a página crescer sem
   * que o que já foi lido mude de lugar. A ilustração central prefere a coluna do meio.
   */
  _placePage() {
    const W = this.W, path = this._path();
    const n = Math.max(2, Math.floor((W - 2 * M + COLGAP) / (PAGE_W + COLGAP)));
    if (n !== this.cols) { // a folha alargou: as seções são redistribuídas
      this.cols = n;
      for (const b of this.view.values()) b.col = null;
    }
    const x0 = (W - (n * PAGE_W + (n - 1) * COLGAP)) / 2;
    const top = M + (this.titleBox.h ? this.titleBox.h + 24 : 0);
    const hs = new Array(n).fill(top);
    const mid = Math.floor((n - 1) / 2);
    for (const b of path) {
      if (b.col == null || b.col >= n) {
        let best = 0;
        for (let i = 1; i < n; i++) if (hs[i] < hs[best] - 1) best = i;
        b.col = b.data.kind === 'hero' && hs[mid] - hs[best] < 220 ? mid : best;
      }
      b.x = f(x0 + b.col * (PAGE_W + COLGAP));
      b.y = f(hs[b.col]);
      hs[b.col] += b.h + COLGAP;
    }
    const bottom = Math.max(top, ...hs);
    this.footY = bottom + 4;
    this.bandBox = [top + (bottom - top) * 0.36, (bottom - top) * 0.3];
    return bottom + (this.footBox.h ? this.footBox.h + 14 : 0) + M * 0.6;
  }

  layout() {
    const sw = this.stage.clientWidth || 1200, sh = this.stage.clientHeight || 700;
    const aspect = sh / sw;
    if (!this.W) {
      this.W = Math.max(1150, Math.min(1700, sw * 1.12));
      // A folha só encolhe até certo ponto; daí em diante ela rola e acompanha o desenho
      // mais novo. Assim o que se pinta é sempre o que cabe na tela, por mais que ela cresça.
      this.W0 = this.W;
      this.stageSize = [sw, sh];
    }
    this.maxW = Math.max(this.W, this.W0 * (this.story ? 1.3 : 1.6)); // vale o estilo em uso agora
    let contentH = 0, limit = 0;
    for (let guard = 0; guard < 12; guard++) {
      contentH = this._place();
      // Passou um pouco da folha: basta afastar o enquadramento. Quando passa bastante,
      // a folha fica mais larga e as cenas são reencaixadas.
      limit = this.W * 1.1 * aspect;
      if (contentH <= limit || this.W >= this.maxW) break;
      this.W = Math.min(this.maxW, this.W * 1.14);
    }
    // Folha cheia: as texturas de grão e de aguada (filtros caros) deixam de ser aplicadas.
    if (this.view.size > LITE_AFTER) this.svg.dataset.lite = '1'; else delete this.svg.dataset.lite;
    const fit = this.W * aspect;
    this.H = Math.max(fit, contentH);
    this.scrolls = contentH > limit; // folha no tamanho máximo: passa a rolar
    this.svg.style.height = this.scrolls ? `${Math.round((sw * this.H) / this.W)}px` : '100%';

    let moved = false;
    for (const b of this.view.values()) {
      if (b.x == null) continue;
      b.r = this.page ? 0 : b.rot; // na página organizada as seções ficam alinhadas
      const tr = `translate(${b.x}px,${b.y}px) rotate(${b.r}deg)`;
      if (b.tr === tr) continue;
      b.tr = tr;
      if (b.isNew) {
        b.isNew = false;
        b.g.style.transition = 'none';
        b.g.style.transform = tr;
        b.g.getBoundingClientRect();
        b.g.style.transition = '';
      } else {
        b.g.style.transform = tr;
        moved = true;
      }
    }
    this.titlePos = this.page ? { x: f((this.W - this.titleBox.w) / 2), y: M - 6, rot: 0 } : { x: M + 2, y: M + 2, rot: -3 };
    this.Lt.style.transform = `translate(${this.titlePos.x}px,${this.titlePos.y}px) rotate(${this.titlePos.rot}deg)`;
    this.footPos = { x: f((this.W - this.footBox.w) / 2), y: f(this.footY || 0) };
    this.Lf.style.transform = `translate(${this.footPos.x}px,${this.footPos.y}px)`;
    if (this.page?.band && this.bandBox && this.view.size > 2) {
      this.band.setAttribute('y', f(this.bandBox[0]));
      this.band.setAttribute('height', f(this.bandBox[1]));
    } else this.band.setAttribute('height', 0);
    this._zoom(this.W, this.H);
    this._arrowsSoon(moved);
  }

  /** Anima o enquadramento quando a folha cresce. */
  _zoom(W, H) {
    const set = (w, h) => this.svg.setAttribute('viewBox', `0 0 ${f(w)} ${f(h)}`);
    // Com a folha cheia o enquadramento muda de uma vez: animá-lo repintaria tudo a cada quadro.
    if (!this.vb || this.view.size > LITE_AFTER) { cancelAnimationFrame(this.zoomRaf); this.vb = [W, H]; set(W, H); return; }
    const [w0, h0] = this.vb;
    if (Math.abs(w0 - W) < 0.5 && Math.abs(h0 - H) < 0.5) return;
    cancelAnimationFrame(this.zoomRaf);
    const t0 = performance.now();
    const step = (now) => {
      const t = Math.min(1, (now - t0) / 650);
      const e = 1 - (1 - t) ** 3;
      this.vb = [w0 + (W - w0) * e, h0 + (H - h0) * e];
      set(...this.vb);
      if (t < 1) this.zoomRaf = requestAnimationFrame(step);
    };
    this.zoomRaf = requestAnimationFrame(step);
  }

  // -------------------------------------------------------------------- setas

  _arrowsSoon(moved) {
    clearTimeout(this.arrowTimer);
    if (moved) this.La.style.opacity = 0;
    this.arrowTimer = setTimeout(() => {
      this._arrows();
      this.La.style.opacity = 1;
    }, moved || this.La.style.opacity === '0' ? 730 : 0);
  }

  _arrows(animate = true) {
    const path = this._path();
    // As setas só são refeitas quando muda algo de que elas dependem: numa folha cheia,
    // redesenhar todas a cada anotação nova era o que mais pesava.
    const sig = JSON.stringify([
      this.style, this.titleBox.h, this.footY,
      path.map((b) => [b.id, b.x, b.y, b.w, b.h, b.col, b.hero, b.data.link, b.data.color, this.page ? b.anchors : 0]),
      this.model.links,
    ]);
    if (sig === this.arrowSig && this.La.childNodes.length) return;
    this.arrowSig = sig;
    this.La.replaceChildren();
    if (animate) this._settleSoon(this.La, this.La, 1.2);
    const rect = (b) => ({ x: b.x, y: b.y, w: b.w, h: b.h, c: [b.x + b.hero[0], b.y + b.hero[1]] });
    // Ponto em que a reta do centro de r até "to" sai do retângulo, com uma folga.
    const edge = (r, to, pad = 7) => {
      const [cx, cy] = r.c;
      const dx = to[0] - cx, dy = to[1] - cy;
      const tx = dx > 0 ? (r.x + r.w - cx) / dx : dx < 0 ? (r.x - cx) / dx : Infinity;
      const ty = dy > 0 ? (r.y + r.h - cy) / dy : dy < 0 ? (r.y - cy) / dy : Infinity;
      const t = Math.min(tx, ty);
      const len = Math.hypot(dx, dy) || 1;
      return [cx + dx * t + (dx / len) * pad, cy + dy * t + (dy / len) * pad];
    };
    const inside = (p, r) => p[0] > r.x + 8 && p[0] < r.x + r.w - 8 && p[1] > r.y + 8 && p[1] < r.y + r.h - 8;
    const group = (color) => {
      const g = document.createElementNS(NS, 'g');
      tint(g, color);
      this.La.appendChild(g);
      return g;
    };
    const word = (pen, text, ar, p1, p2) => {
      if (!text) return;
      const ll = layoutText(text, ST.label, 200);
      // A palavra fica ao lado da seta, do lado de fora da curva.
      const dx = p2[0] - p1[0], dy = p2[1] - p1[1];
      const len = Math.hypot(dx, dy) || 1;
      const side = Math.abs(dx) > Math.abs(dy) ? [0, -1] : [1, 0];
      const off = Math.abs(dx) > Math.abs(dy) ? ll.h * 0.5 + 12 : ll.w / 2 + 14;
      pen.text(ll, ar.mid[0] + side[0] * off - ll.w / 2, ar.mid[1] + side[1] * off - ll.h / 2, { cls: 'pen lbl' });
    };
    // Na página organizada a ordem não precisa de setas: só as relações ditas são traçadas.
    if (this.page) { this._pageLinks(group, animate); return; }

    // A trilha da narrativa: cada cena aponta para a seguinte, com a palavra que as liga.
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1], b = path[i];
      const ra = rect(a), rb = rect(b);
      const p1 = edge(ra, rb.c), p2 = edge(rb, ra.c, 10);
      const key = `${a.id}>${b.id}`;
      const pen = new Pen(group(b.data.color), `arrow/${key}`, animate && !this.drawn.has(key));
      this.drawn.add(key);
      const flat = Math.abs(p2[0] - p1[0]) > Math.abs(p2[1] - p1[1]);
      const bend = flat ? (p2[0] > p1[0] ? -0.2 : 0.2) : (a.row % 2 ? -0.18 : 0.18);
      if (STYLES[this.style].draw === 'line') {
        // Na linha contínua o próprio traço segue até o desenho seguinte, com uma laçada.
        const ar = H.curl(pen.rand, ...p1, ...p2, bend, 10);
        pen.stroke(ar.shaft, { sw: 3, dur: 0.5 });
        pen.stroke(ar.head, { sw: 3, dur: 0.1 });
        word(pen, b.data.link, ar, p1, p2);
        continue;
      }
      const ar = H.arrow(pen.rand, ...p1, ...p2, bend, 17);
      pen.stroke(ar.shaft, { cls: 'pen', sw: 4.4, dur: 0.3 });
      pen.stroke(ar.head, { cls: 'pen', sw: 4.4, dur: 0.12 });
      word(pen, b.data.link, ar, p1, p2);
    }

    // Ligações extras entre cenas que não são vizinhas na trilha: tracejadas.
    const sceneOf = (id) => this.view.get(id) || this.view.get(this._findDetail(id)?.scene.id);
    for (const l of this.model.links) {
      const a = sceneOf(l.from), b = sceneOf(l.to);
      if (!a || !b || a === b || a.x == null || b.x == null) continue;
      const ra = rect(a), rb = rect(b);
      const p1 = edge(ra, rb.c), p2 = edge(rb, ra.c);
      if (Math.hypot(p2[0] - p1[0], p2[1] - p1[1]) < 20) continue;
      const others = [...this.view.values()].filter((v) => v !== a && v !== b && v.x != null).map(rect);
      let bend = 0.16, worst = Infinity;
      for (const cand of [0.16, -0.16, 0.34, -0.34, 0.55, -0.55]) {
        const hits = H.arrowPoints(...p1, ...p2, cand).filter((p) => others.some((r) => inside(p, r))).length;
        if (hits < worst) { worst = hits; bend = cand; }
      }
      if (worst > 2) continue; // só chegaria riscando outros desenhos
      const key = `${l.from}~${l.to}`;
      const pen = new Pen(group(b.data.color), `link/${key}`, animate && !this.drawn.has(key));
      this.drawn.add(key);
      const ar = H.arrow(pen.rand, ...p1, ...p2, bend, 13);
      // Seta: um leva ao outro. Duas pontas: tensão entre os dois. Sem ponta: a mesma coisa.
      const parts = l.rel === 'same' ? [ar.shaft] : [ar.shaft, ar.head];
      if (l.rel === 'versus') parts.push(H.arrow(pen.rand, ...p2, ...p1, -bend, 13).head);
      for (const d of parts) {
        const e = pen.node('path', { d, class: 'ink pen dash' });
        if (pen.live) e.classList.add('fade');
      }
      word(pen, l.label, ar, p1, p2);
    }
  }

  /**
   * Ligações da página organizada: relações que a fala estabeleceu entre itens ou seções
   * que já estavam desenhados. O traço corre só pelos corredores vazios (entre as colunas
   * e nas faixas acima e abaixo delas), para nunca riscar o que está escrito.
   */
  _pageLinks(group, animate) {
    const top = M + (this.titleBox.h ? this.titleBox.h + 24 : 0);
    const end = (id) => {
      let b = this.view.get(id);
      if (!b) b = this.view.get(this._findDetail(id)?.scene.id);
      if (!b || b.x == null || b.col == null) return null;
      return { b, col: b.col, y: b.y + (b.anchors?.[id] ?? Math.min(b.h / 2, 30)) };
    };
    const P = (p) => `${f(p[0])} ${f(p[1])}`;
    // Linha quebrada com os cantos arredondados, como quem contorna os blocos à mão.
    const rounded = (pts, r = 10) => {
      let d = `M${P(pts[0])}`;
      for (let i = 1; i < pts.length - 1; i++) {
        const p = pts[i], a = pts[i - 1], b = pts[i + 1];
        const la = Math.hypot(a[0] - p[0], a[1] - p[1]) || 1, lb = Math.hypot(b[0] - p[0], b[1] - p[1]) || 1;
        const ra = Math.min(r, la / 2), rb = Math.min(r, lb / 2);
        d += `L${P([p[0] + ((a[0] - p[0]) / la) * ra, p[1] + ((a[1] - p[1]) / la) * ra])}Q${P(p)} ${P([p[0] + ((b[0] - p[0]) / lb) * rb, p[1] + ((b[1] - p[1]) / lb) * rb])}`;
      }
      return `${d}L${P(pts[pts.length - 1])}`;
    };
    const head = (p, dir) => `M${P([p[0] - dir * 10, p[1] - 6.5])}L${P(p)}L${P([p[0] - dir * 10, p[1] + 6.5])}`;
    let n = 0;
    for (const l of this.model.links) {
      const A = end(l.from), B = end(l.to);
      if (!A || !B) continue;
      const lane = ((n++ % 3) - 1) * 4; // ligações vizinhas não correm uma em cima da outra
      const right = A.col < B.col;
      let d, mid, vertical, dirA, dirB, sx, ex;
      if (A.col === B.col) {
        // Mesma coluna: uma alça pelo corredor à esquerda.
        const x = A.b.x - 1, out = 21 + lane;
        sx = x; ex = x - 2;
        d = `M${P([sx, A.y])}C${P([x - out, A.y])} ${P([x - out, B.y])} ${P([ex, B.y])}`;
        // As palavras de alças vizinhas ficam em alturas diferentes, para não se cobrirem.
        mid = [x - out * 0.7, A.y + (B.y - A.y) * (n % 2 ? 0.34 : 0.66)];
        vertical = true;
        dirA = 1; dirB = 1;
      } else if (Math.abs(A.col - B.col) === 1) {
        // Colunas vizinhas: um S pelo corredor entre elas.
        sx = right ? A.b.x + PAGE_W + 1 : A.b.x - 1;
        ex = right ? B.b.x - 2 : B.b.x + PAGE_W + 2;
        const xm = (sx + ex) / 2;
        d = `M${P([sx, A.y])}C${P([xm + lane, A.y])} ${P([xm + lane, B.y])} ${P([ex, B.y])}`;
        mid = [xm + lane * 0.75, (A.y + B.y) / 2];
        vertical = Math.abs(A.y - B.y) > 70;
        dirA = right ? -1 : 1; dirB = right ? 1 : -1;
      } else {
        // Colunas distantes: sai pelo corredor, passa pela faixa livre de cima ou de baixo
        // das colunas e desce pelo corredor ao lado do destino.
        sx = right ? A.b.x + PAGE_W + 1 : A.b.x - 1;
        ex = right ? B.b.x - 2 : B.b.x + PAGE_W + 2;
        const ga = sx + (right ? 1 : -1) * (COLGAP / 2 - 2 + lane), gb = ex + (right ? -1 : 1) * (COLGAP / 2 - 2 - lane);
        const bottom = (this.footY || 0) - 14;
        const ys = A.y + B.y - 2 * top < 2 * bottom - A.y - B.y ? top - 12 + lane : bottom + lane;
        d = rounded([[sx, A.y], [ga, A.y], [ga, ys], [gb, ys], [gb, B.y], [ex, B.y]]);
        mid = [(ga + gb) / 2, ys];
        vertical = false;
        dirA = right ? -1 : 1; dirB = right ? 1 : -1;
      }
      const key = `${l.from}~${l.to}`;
      const dest = this.view.get(l.to) || this.view.get(this._findDetail(l.to)?.scene.id);
      const pen = new Pen(group(dest?.data.color), `plink/${key}`, animate && !this.drawn.has(key));
      this.drawn.add(key);
      if (l.rel === 'same') {
        const e = pen.node('path', { d, class: 'ink pen dash' });
        if (pen.live) e.classList.add('fade');
      } else {
        pen.stroke(d, { cls: 'pen', sw: 2.6, dur: 0.6 });
        pen.stroke(head([ex, B.y], dirB), { cls: 'pen', sw: 2.6, dur: 0.1 });
        if (l.rel === 'versus') pen.stroke(head([sx, A.y], dirA), { cls: 'pen', sw: 2.6, dur: 0.1 });
      }
      if (l.label) {
        // A palavra da relação fica em cima do traço, numa etiqueta da cor do papel.
        const ll = layoutText(l.label, { ...ST.body, size: 16, lh: 1 }, 150);
        const g0 = pen.g;
        pen.g = pen.node('g', { transform: `translate(${P(mid)}) rotate(${vertical ? -90 : 0})` });
        const e = pen.node('path', { d: `M${f(-ll.w / 2 - 4)} ${f(-ll.h / 2 - 1)}H${f(ll.w / 2 + 4)}V${f(ll.h / 2 + 2)}H${f(-ll.w / 2 - 4)}Z`, class: 'fl paperfill' });
        if (pen.live) e.classList.add('fade');
        pen.text(ll, -ll.w / 2, -ll.h / 2, { cls: 'pen' });
        pen.g = g0;
      }
    }
  }

  // ------------------------------------------------------------- persistência

  factSources() {
    const m = this.model;
    const expand = (ids) => (ids || []).map((id) => m.segments?.get(id)).filter(Boolean);
    const items = m.order.flatMap((id) => {
      const scene = m.scenes.get(id);
      return [scene, ...scene.details];
    });
    return [...items, ...m.links].filter((item) => item.sources?.length || item.wasSources?.length).map((item) => ({
      id: item.id || `${item.from} → ${item.to}`,
      label: item.label || '', value: item.value || '', sources: expand(item.sources),
      ...(item.rel ? { relation: item.rel } : {}),
      ...(item.was ? { previousValue: item.was, previousSources: expand(item.wasSources) } : {}),
    }));
  }

  save() {
    const m = this.model;
    const used = new Set(this.factSources().flatMap((item) => [...item.sources, ...(item.previousSources || [])].map((s) => s.id)));
    if (m.segments) for (const id of m.segments.keys()) if (!used.has(id)) m.segments.delete(id);
    try {
      localStorage.setItem(STORE, JSON.stringify({
        title: m.title, subtitle: m.subtitle, footer: m.footer, ns: this.ns, nd: this.nd,
        scenes: m.order.map((id) => m.scenes.get(id)),
        links: m.links,
        segments: [...(m.segments?.values() || [])],
      }));
    } catch { /* armazenamento indisponível: segue sem salvar */ }
  }

  /** Redesenha, sem animação, o sketchnote salvo da última sessão. */
  restore() {
    let saved;
    try { saved = JSON.parse(localStorage.getItem(STORE) || 'null'); } catch { saved = null; }
    if (!saved || !Array.isArray(saved.scenes)) { this.layout(); return false; }
    const m = this.model;
    m.title = str(saved.title, 60);
    m.subtitle = str(saved.subtitle, 70);
    m.footer = str(saved.footer, 90);
    for (const segment of Array.isArray(saved.segments) ? saved.segments : []) {
      const [valid] = tailSegments([segment], 2500);
      if (valid) m.segments.set(valid.id, valid);
    }
    this.ns = Number(saved.ns) || 0;
    this.nd = Number(saved.nd) || 0;
    for (const s of saved.scenes) {
      if (!s?.id || !Array.isArray(s.details)) continue;
      for (const item of [s, ...s.details]) if (!item.art) delete item.artFor; // figura que não chegou: pede de novo
      delete s.sartFail;
      m.scenes.set(s.id, s);
      m.order.push(s.id);
    }
    const known = (id) => m.scenes.has(id) || Boolean(this._findDetail(id));
    for (const l of saved.links || []) if (known(l.from) && known(l.to)) m.links.push(l);
    this._title(m.title, false);
    this._footer(false);
    for (const id of m.order) this._upsert(structuredClone(m.scenes.get(id)), false);
    clearTimeout(this.arrowTimer);
    this._arrows(false);
    this.onchange?.();
    this._askArt();
    this._askScenes();
    return m.order.length > 0;
  }

  clear() {
    clearTimeout(this.arrowTimer);
    this.artQueue.clear();
    this._reset();
    try { localStorage.removeItem(STORE); } catch { /* sem armazenamento */ }
    this.layout();
    this.onchange?.();
  }

  // ---------------------------------------------------------------- exportar

  async toPNG(scale = 2) {
    const W = this.W, Hh = this.H;
    const clone = this.svg.cloneNode(true);
    clone.setAttribute('xmlns', NS);
    clone.setAttribute('viewBox', `0 0 ${f(W)} ${f(Hh)}`);
    clone.setAttribute('width', Math.round(W * scale));
    clone.setAttribute('height', Math.round(Hh * scale));
    clone.removeAttribute('style');
    clone.querySelector('style').textContent += `*{animation:none!important;transition:none!important}${await embeddedFonts()}`;
    clone.querySelectorAll('#L-blocks > .block').forEach((g) => {
      const b = this.view.get(g.dataset.id);
      if (!b) { g.remove(); return; }
      g.removeAttribute('style');
      g.setAttribute('transform', `translate(${b.x} ${b.y}) rotate(${b.r ?? b.rot})`);
    });
    const t = clone.querySelector('#L-title');
    t.removeAttribute('style');
    t.setAttribute('transform', `translate(${this.titlePos.x} ${this.titlePos.y}) rotate(${this.titlePos.rot})`);
    clone.querySelector('#L-arrows').removeAttribute('style');
    const foot = clone.querySelector('#L-foot');
    foot.removeAttribute('style');
    foot.setAttribute('transform', `translate(${this.footPos.x} ${this.footPos.y})`);

    const url = URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(clone)], { type: 'image/svg+xml;charset=utf-8' }));
    try {
      const img = new Image();
      await new Promise((ok, fail) => { img.onload = ok; img.onerror = () => fail(new Error('could not render the drawing')); img.src = url; });
      await sleep(150); // dá tempo de as fontes embutidas entrarem
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(W * scale);
      canvas.height = Math.round(Hh * scale);
      canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
      return await new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error('falha ao gerar o PNG'))), 'image/png'));
    } finally {
      URL.revokeObjectURL(url);
    }
  }
}

let fontCache;
/** @font-face com as fontes em base64, para o PNG sair com a mesma letra da tela. */
async function embeddedFonts() {
  if (fontCache !== undefined) return fontCache;
  try {
    const css = await (await fetch(FONTS_URL)).text();
    const faces = [...css.matchAll(/\/\*\s*([\w-]+)\s*\*\/\s*(@font-face\s*{[^}]+})/g)]
      .filter((m) => m[1] === 'latin' || m[1] === 'latin-ext')
      .map((m) => m[2]);
    const out = await Promise.all(faces.map(async (face) => {
      const src = /url\((https:[^)]+)\)/.exec(face)?.[1];
      if (!src) return '';
      const buf = new Uint8Array(await (await fetch(src)).arrayBuffer());
      let bin = '';
      for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
      return face.replace(src, `data:font/woff2;base64,${btoa(bin)}`);
    }));
    fontCache = out.join('\n');
  } catch {
    fontCache = ''; // sem rede: o PNG usa as fontes do sistema
  }
  return fontCache;
}
