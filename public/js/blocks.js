// Desenho de cada cena do sketchnote. Uma cena é um grupo solto de desenhos, sem
// moldura: um desenho grande (o ponto da história) com desenhos menores em volta
// (exemplos, causas, partes, números), tinta preta, uma cor da paleta e sombra cinza.
// A "caneta" (Pen) cria os traços em SVG e marca o instante em que cada um começa a
// ser desenhado, para a cena surgir como se feita ao vivo.

import * as H from './hand.js';
import { ICONS, findIcon, cleanDraw, cleanArt, cleanScene, norm } from './icons.js';
import { MODELOS } from './modelos.js';

const NS = 'http://www.w3.org/2000/svg';
const ctx = document.createElement('canvas').getContext('2d');
const f = (n) => Math.round(n * 10) / 10;

const PRINT = "'Patrick Hand','Chalkboard SE','Comic Sans MS',sans-serif";
const BRUSH = "'Caveat Brush','Marker Felt','Bradley Hand',cursive";
const SCRIPT = "'Caveat','Bradley Hand','Segoe Print',cursive";

// Letras do estilo padrão. Cada estilo de arte pode trocar algumas (campo "type").
const BASE_ST = {
  cap: { f: PRINT, wt: 400, size: 18, lh: 1.05, up: true, ls: 1 }, // legenda de um detalhe
  label: { f: SCRIPT, wt: 700, size: 27, lh: 0.95 }, // palavra escrita junto a uma seta
  head: { f: PRINT, wt: 400, size: 31, lh: 1.04, up: true, ls: 1.5 }, // nome da cena
  headScript: { f: BRUSH, wt: 400, size: 42, lh: 0.92 }, // nome da cena, em letra de pincel
  quote: { f: PRINT, wt: 400, size: 46, lh: 1.08, up: true, ls: 2 }, // frase-chave
  title: { f: BRUSH, wt: 400, size: 62, lh: 0.95 },
  stat: { f: PRINT, wt: 400, size: 56, lh: 1 }, // número grande
  dval: { f: PRINT, wt: 400, size: 29, lh: 1.05 }, // número de um detalhe
  num: { f: PRINT, wt: 400, size: 22, lh: 1 }, // número de um passo
  // Página organizada
  body: { f: PRINT, wt: 400, size: 21, lh: 1.14 }, // frase de um item
  phead: { f: PRINT, wt: 400, size: 25, lh: 1.05, up: true, ls: 1.6 }, // nome da seção
  ptitle: { f: PRINT, wt: 400, size: 58, lh: 1.02, up: true, ls: 3 }, // título da página
  sub: { f: SCRIPT, wt: 700, size: 29, lh: 1 }, // subtítulo
  foot: { f: PRINT, wt: 400, size: 27, lh: 1.12, up: true, ls: 2 }, // faixa de conclusão
  pquote: { f: PRINT, wt: 400, size: 25, lh: 1.2, up: true, ls: 1.2 }, // frase central
};
// Letras de cada modelo de página (o resto vem do padrão).
const PAGE_TYPE = {
  memo: {
    phead: { f: BRUSH, size: 41, lh: 0.95, up: false, ls: 0 },
    ptitle: { f: BRUSH, size: 78, lh: 0.98, up: true, ls: 2 },
    pquote: { f: BRUSH, size: 30, lh: 1.06, up: false, ls: 0 },
    foot: { f: BRUSH, size: 34, lh: 1.05, up: false, ls: 0 },
  },
  cards: {
    phead: { f: BRUSH, size: 32, lh: 1, up: false, ls: 0 },
    ptitle: { f: BRUSH, size: 74, lh: 0.98, up: false, ls: 0 },
    pquote: { f: SCRIPT, wt: 700, size: 32, lh: 1, up: false, ls: 0 },
    foot: { f: BRUSH, size: 34, lh: 1.05, up: false, ls: 0 },
  },
};
const HANDWRITTEN = {
  cap: { f: SCRIPT, wt: 700, size: 22, lh: 0.95, up: false, ls: 0 },
  head: { f: SCRIPT, wt: 700, size: 39, lh: 0.92, up: false, ls: 0 },
  quote: { f: BRUSH, wt: 400, size: 54, lh: 0.98, ls: 1 },
  stat: { f: BRUSH, wt: 400, size: 62, lh: 0.95 },
  dval: { f: BRUSH, wt: 400, size: 32, lh: 1 },
  num: { f: SCRIPT, wt: 700, size: 26, lh: 1 },
};

/**
 * Estilos de arte. Cada um define a paleta (tom de preenchimento e tom de traço e letra
 * de cada cor) e como a caneta trabalha:
 *   fill   'solid' pinta chapado, 'hatch' risca por dentro, 'wash' faz uma aguada
 *   double repassa cada traço, como quem esboça a lápis
 *   sw     grossura do traço em relação ao marcador
 *   gap    distância entre os riscos da hachura
 *   hatchW grossura do risco da hachura
 *   wob    filtros de tremor aplicados aos desenhos (o segundo vale para o repasse)
 * As cores de papel e tinta de cada estilo ficam no CSS do quadro (board.js).
 */
export const STYLES = {
  marker: {
    name: 'Marker', fill: 'solid', double: false, sw: 1, wob: ['wob'],
    palette: {
      yellow: { fill: '#fad15c', pen: '#e39a00' },
      red: { fill: '#f8a593', pen: '#e2513a' },
      green: { fill: '#93dccb', pen: '#12a08a' },
      blue: { fill: '#a3c8f8', pen: '#3b7ee0' },
    },
  },
  pencil: {
    name: 'Colored pencil', fill: 'hatch', double: true, sw: 0.7, wob: ['wobA', 'wobB'], inkTitle: true, type: HANDWRITTEN,
    palette: {
      yellow: { fill: '#f0b22a', pen: '#c48600' },
      red: { fill: '#e8735c', pen: '#c5412b' },
      green: { fill: '#45b49c', pen: '#1b8872' },
      blue: { fill: '#5e94e4', pen: '#2e63bf' },
    },
  },
  water: {
    name: 'Watercolor', fill: 'wash', double: false, sw: 0.66, wob: ['wobA'], inkTitle: true, splash: true, type: HANDWRITTEN,
    palette: {
      yellow: { fill: '#f7c64a', pen: '#cf8d05' },
      red: { fill: '#f08672', pen: '#cf472e' },
      green: { fill: '#6ccdb6', pen: '#158c79' },
      blue: { fill: '#7fb1f2', pen: '#326dcb' },
    },
  },
  chalk: {
    name: 'Chalkboard', fill: 'hatch', gap: 9.5, double: false, sw: 1.08, wob: ['wobA'], inkTitle: true, bareTitle: true,
    palette: {
      yellow: { fill: '#ffe38f', pen: '#ffd866' },
      red: { fill: '#ffa99c', pen: '#ff9485' },
      green: { fill: '#a5ecc9', pen: '#86e3b4' },
      blue: { fill: '#a9d0ff', pen: '#8fc1ff' },
    },
  },
};
// Estilos em que a figura não é carimbada: os traços da biblioteca são percorridos ponto
// a ponto e refeitos à mão (campo "draw").
//   'line'     um traço só, sem levantar a caneta, que segue de uma figura para a outra
//   'scribble' rabisco solto de esferográfica, com voltas repetidas sobre o contorno
//   'brush'    pinceladas de nanquim, grossas no meio e finas nas pontas
Object.assign(STYLES, {
  line: {
    name: 'Continuous line', draw: 'line', fill: 'blob', double: false, sw: 0.72, wob: [], inkTitle: true, type: HANDWRITTEN,
    palette: STYLES.marker.palette,
  },
  pen: {
    name: 'Pen scribble', draw: 'scribble', fill: 'hatch', gap: 5, hatchW: 1.3, double: false, sw: 0.52, wob: [], inkTitle: true, type: HANDWRITTEN,
    palette: STYLES.pencil.palette,
  },
  brush: {
    name: 'Brush', draw: 'brush', fill: 'wash', double: false, sw: 1, wob: [], inkTitle: true, splash: true, type: HANDWRITTEN,
    palette: STYLES.water.palette,
  },
});
// Estilos que mudam a composição de cada cena (campo "comp"), e não só o traço. O campo
// "skin" diz de qual estilo vêm o papel, a tinta e os filtros.
//   'scene'  a cena inteira é UMA ilustração feita pela IA, que vai sendo ajustada
//            conforme a fala avança; o texto vira legenda e anotações ao lado
//   'notes'  página de caderno: desenho à esquerda e anotações manuscritas à direita
//   'poster' cartaz: a palavra em letras grandes manda, e os desenhos a acompanham
Object.assign(STYLES, {
  scene: { ...STYLES.water, name: 'Illustrated scene (AI)', comp: 'scene', skin: 'water' },
  notes: { ...STYLES.pen, name: 'Notebook', comp: 'notes', skin: 'pen' },
  poster: { ...STYLES.marker, name: 'Lettering poster', comp: 'poster', skin: 'marker' },
  // 'story' história em quadros: cada momento da narrativa é UM quadro (uma ilustração da
  //         IA com a frase que o narra embaixo); o quadro em aberto vai sendo ajustado
  //         enquanto o momento é contado, e um momento novo abre o quadro seguinte.
  story: { ...STYLES.marker, name: 'Story panels', comp: 'story', skin: 'marker' },
});
// Modelos de página organizada (campo "page"), aprendidos das referências em modelos.js:
// título em faixa, seções em colunas, listas com destaque, passos, checklists, fórmula,
// frase central, ilustração da ideia principal e faixa de conclusão.
for (const id in MODELOS) {
  const m = MODELOS[id];
  STYLES[id] = { name: m.name, page: m.page, ...m.pen, palette: m.palette, type: PAGE_TYPE[id] };
}
export const COLOR_NAMES = Object.keys(STYLES.marker.palette);

export const ST = { ...BASE_ST };
let style = STYLES.marker;

/** Troca o estilo de arte usado pelos próximos desenhos. Devolve o estilo em vigor. */
export function useStyle(id) {
  style = STYLES[id] || STYLES.marker;
  for (const k in BASE_ST) ST[k] = { ...BASE_ST[k], ...(style.type?.[k] || {}) };
  return style;
}

/** Aplica uma cor da paleta do estilo a um grupo (tudo dentro dele herda). */
export function tint(el, color) {
  const c = style.palette[color] || style.palette.yellow;
  el.style.setProperty('--c', c.fill);
  el.style.setProperty('--p', c.pen);
}

let uid = 0; // para dar nome aos recortes das hachuras
const WOB = { wob: [1.4, 7], wobA: [2.4, 4], wobB: [2.8, 13] }; // tremor: [força, semente]

/**
 * Rabisco em zigue-zague que cobre a caixa: recortado pela forma, é a hachura de quem
 * pinta com lápis ou giz.
 */
function scribble(rand, box, gap) {
  const y0 = box.y - 2, y1 = box.y + box.height + 2;
  const lean = (y1 - y0) * 0.55;
  let d = '';
  for (let x = box.x - lean - gap; x < box.x + box.width + gap; x += gap) {
    d += `${d ? 'L' : 'M'}${f(x + H.jit(rand, gap * 0.25))} ${f(y1)} L${f(x + lean + H.jit(rand, gap * 0.25))} ${f(y0)} `;
  }
  return d.trim();
}

/** Fontes que precisam estar carregadas antes de medir qualquer texto. */
export const FONT_LOADS = ["400 20px 'Patrick Hand'", "400 20px 'Caveat Brush'", "700 20px 'Caveat'"];

function width(text, st) {
  ctx.font = `${st.wt} ${st.size}px ${st.f}`;
  return ctx.measureText(text).width + (st.ls || 0) * text.length;
}

/** Quebra o texto em linhas que cabem em maxW e guarda a largura de cada uma. */
export function layoutText(str, st, maxW) {
  const text = st.up ? String(str || '').toLocaleUpperCase() : String(str || '');
  const sp = width(' ', st);
  const lines = [];
  let cur = { words: [], w: 0 };
  for (const t of text.trim().split(/\s+/).filter(Boolean)) {
    const w = width(t, st);
    if (cur.words.length && cur.w + sp + w > maxW) { lines.push(cur); cur = { words: [], w: 0 }; }
    cur.w = cur.words.length ? cur.w + sp + w : w;
    cur.words.push(t);
  }
  if (cur.words.length) lines.push(cur);
  return { lines, w: Math.max(0, ...lines.map((l) => l.w)), h: lines.length * st.size * st.lh, st };
}

/** Como layoutText, mas encolhe a letra se uma palavra sozinha não couber. */
function fit(str, st, maxW) {
  const lay = layoutText(str, st, maxW);
  if (lay.w <= maxW) return lay;
  return layoutText(str, { ...st, size: Math.max(st.size * 0.66, (st.size * maxW) / lay.w) }, maxW + 2);
}

// ----------------------------------------------- refazer a figura à mão

let meter; // caminho invisível usado só para medir e percorrer traços
/** Pontos ao longo de um traço SVG, um a cada "step" unidades. */
function sample(d, step) {
  if (!meter) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'position:absolute;width:0;height:0;overflow:hidden';
    meter = document.createElementNS(NS, 'path');
    svg.appendChild(meter);
    document.body.appendChild(svg);
  }
  meter.setAttribute('d', d);
  let len = 0;
  try { len = meter.getTotalLength(); } catch { len = 0; }
  if (!len) return [];
  const n = Math.max(2, Math.round(len / step));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const p = meter.getPointAtLength((len * i) / n);
    pts.push([p.x, p.y]);
  }
  return pts;
}

const strokeCache = new Map();
/** Os traços de um doodle como sequências de pontos: { pts, closed, acc }. */
function strokesOf(paths) {
  const key = paths.join('|');
  let out = strokeCache.get(key);
  if (out) return out;
  out = [];
  for (const p of paths) {
    const acc = p[0] === '@';
    for (const sub of p.replace(/^@/, '').split(/(?=M)/)) {
      const pts = sample(sub.trim(), 4);
      if (pts.length < 2) continue;
      const a = pts[0], b = pts[pts.length - 1];
      out.push({ pts, acc, closed: /[Zz]$/.test(sub.trim()) || Math.hypot(a[0] - b[0], a[1] - b[1]) < 1.5 });
    }
  }
  strokeCache.set(key, out);
  return out;
}

const dist = (a, b) => Math.hypot(a[0] - b[0], a[1] - b[1]);
const polyLen = (pts) => pts.reduce((sum, p, i) => (i ? sum + dist(p, pts[i - 1]) : 0), 0);
const sparse = (pts) => pts.filter((_, i) => i % 2 === 0 || i === pts.length - 1);

/** Tremor de mão: desvia os pontos em ondas lentas, sem quebrar o traço. */
function shake(rand, pts, amp) {
  const ph = [rand(), rand(), rand(), rand()].map((v) => v * Math.PI * 2);
  const f1 = 0.35 + rand() * 0.2, f2 = 0.13 + rand() * 0.08;
  return pts.map(([x, y], i) => [
    x + (Math.sin(i * f1 + ph[0]) * 0.5 + Math.sin(i * f2 + ph[1])) * amp * 0.7,
    y + (Math.sin(i * f1 + ph[2]) * 0.5 + Math.sin(i * f2 + ph[3])) * amp * 0.7,
  ]);
}

/** Deformação suave que depende do lugar: passar duas vezes pelo mesmo ponto dá o mesmo traço. */
function sway(rand, pts, amp) {
  const ph = [rand(), rand(), rand(), rand()].map((v) => v * Math.PI * 2);
  return pts.map(([x, y]) => [
    x + (Math.sin(x * 0.11 + y * 0.05 + ph[0]) + 0.6 * Math.sin(x * 0.04 - y * 0.09 + ph[1])) * amp,
    y + (Math.sin(y * 0.1 - x * 0.06 + ph[2]) + 0.6 * Math.sin(x * 0.08 + y * 0.03 + ph[3])) * amp,
  ]);
}

/**
 * Junta todos os traços de uma figura num percurso só, como quem desenha sem levantar
 * a caneta. Para ir ao próximo traço a caneta pode voltar por cima do que já riscou
 * (sem deixar marca nova) até o ponto mais perto dele, e só então atravessa o espaço em
 * branco: os saltos ficam curtos e a figura continua reconhecível.
 */
function oneLine(strokes, entry) {
  const left = strokes.slice();
  const out = [];
  let cur = entry;
  while (left.length) {
    let best = null;
    const back = Math.max(0, out.length - 160); // até onde vale a pena voltar
    for (let i = 0; i < left.length; i++) {
      const st = left[i];
      const ends = st.closed ? st.pts.map((p, k) => [p, k]) : [[st.pts[0], 0], [st.pts[st.pts.length - 1], -1]];
      for (const [p, k] of ends) {
        // sem voltar
        let cost = dist(p, cur);
        if (!best || cost < best.cost) best = { cost, i, k, from: out.length - 1 };
        // voltando por cima do traço até out[q]
        let walked = 0;
        for (let q = out.length - 2; q >= back; q--) {
          walked += dist(out[q], out[q + 1]);
          if (q % 2) continue;
          cost = dist(p, out[q]) + walked * 0.22;
          if (cost < best.cost) best = { cost, i, k, from: q };
        }
      }
    }
    for (let q = out.length - 2; q >= best.from; q--) out.push(out[q]); // volta por cima
    const st = left.splice(best.i, 1)[0];
    let pts = st.pts;
    if (st.closed) pts = [...pts.slice(best.k), ...pts.slice(1, best.k + 1)];
    else if (best.k === -1) pts = pts.slice().reverse();
    out.push(...pts);
    cur = out[out.length - 1];
  }
  return out;
}

/** Pincelada: contorno fechado em volta do traço, grosso no meio e fino nas pontas. */
function brushShape(rand, pts, width) {
  const n = pts.length;
  if (n < 2) return '';
  const ph = rand() * Math.PI * 2;
  const left = [], right = [];
  for (let i = 0; i < n; i++) {
    const t = i / (n - 1);
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    const len = dist(a, b) || 1;
    const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
    const taper = Math.sin(Math.PI * (0.06 + t * 0.88)) ** 0.6;
    const w = (width / 2) * (0.16 + 0.84 * taper) * (0.8 + 0.2 * Math.sin(t * 7 + ph));
    left.push([pts[i][0] + nx * w, pts[i][1] + ny * w]);
    right.push([pts[i][0] - nx * w, pts[i][1] - ny * w]);
  }
  return `${H.spline(left)} ${H.spline(right.reverse(), false, true)}Z`;
}

// Partes fechadas de um doodle (as que dá para pintar por dentro).
const CIRCLE = /^M[-\d.]+ [-\d.]+a[-\d. ]+a[-\d. ]+$/;
function closedParts(paths) {
  const out = [];
  for (const p of paths) {
    for (const sub of p.replace(/^@/, '').split(/(?=M)/)) {
      const d = sub.trim();
      if (/[Zz]$/.test(d) || CIRCLE.test(d)) out.push(d);
    }
  }
  return out;
}

export class Pen {
  constructor(g, seed, animate = true) {
    this.g = g;
    this.rand = H.rng(seed);
    this.t = 0; // relógio do desenho, em segundos
    this.animate = animate;
    this.live = animate;
  }

  /** Liga/desliga a animação para a próxima parte (partes antigas não são redesenhadas). */
  on(cond) { this.live = this.animate && Boolean(cond); return this; }
  j(amp) { return H.jit(this.rand, amp); }

  node(tag, attrs = {}, parent = this.g) {
    const e = document.createElementNS(NS, tag);
    for (const k in attrs) e.setAttribute(k, attrs[k]);
    parent.appendChild(e);
    return e;
  }

  _anim(e, cls, dur, at) {
    if (!this.live) return;
    e.classList.add(cls);
    e.style.setProperty('--d', `${(at ?? this.t).toFixed(2)}s`);
    e.style.setProperty('--t', `${dur.toFixed(2)}s`);
    if (at == null) this.t += dur * 0.72;
  }

  stroke(d, o = {}) {
    const parent = o.parent || this.g;
    const cls = o.cls || '';
    const thin = /\b(mk|hat)\b/.test(cls) ? 1 : style.sw; // marca-texto e hachura têm grossura própria
    if (style.draw === 'brush' && thin === style.sw && !/\b(mk|hat)\b/.test(cls)) {
      const pts = sample(d, 6);
      if (pts.length > 1) { // todo traço vira pincelada
        const shape = brushShape(this.rand, pts, (Number(o.sw) || 3) * 2);
        const b = this.node('path', { d: shape, class: `fl ${/\bpen\b/.test(cls) ? 'pfill' : 'inkfill'}` }, parent);
        this._anim(b, 'fadeq', o.dur ?? 0.3, o.at);
        return b;
      }
    }
    const e = this.node('path', { d, class: `ink ${cls}`.trim(), pathLength: 1 }, parent);
    if (o.sw) e.style.strokeWidth = f(Number(o.sw) * thin * 100) / 100;
    const at = o.at ?? this.t;
    this._anim(e, 'draw', o.dur ?? 0.4, o.at);
    // Esboço a lápis: o traço é repassado um pouco fora do lugar.
    if (style.double && !o.parent && thin !== 1) {
      const g = this.node('path', {
        d, class: `ink ghost ${cls}`.trim(), pathLength: 1,
        transform: `translate(${f(this.j(1.7))} ${f(this.j(1.7))}) rotate(${f(this.j(0.5))})`,
      }, parent);
      if (o.sw) g.style.strokeWidth = e.style.strokeWidth;
      this._anim(g, 'draw', o.dur ?? 0.4, at + 0.05);
    }
    return e;
  }

  /** Pinta uma forma fechada do jeito do estilo: chapado, hachura ou aguada. */
  fill(d, o = {}) {
    const parent = o.parent || this.g;
    if (style.fill === 'hatch') return this.hatch(d, parent, o);
    const e = this.node('path', { d, class: `fl ${o.cls || ''}`.trim() }, parent);
    this._anim(e, o.fade ? 'fade' : 'pop', o.dur ?? 0.35, o.at);
    return e;
  }

  /** Hachura: um rabisco contínuo recortado pela forma, desenhado como quem pinta. */
  hatch(d, parent, o = {}) {
    const id = `hc${++uid}`;
    const shape = this.node('path', { d }, parent);
    let box = o.box;
    if (!box) {
      try { box = shape.getBBox(); } catch { box = null; }
      if (!box || !box.width) box = { x: -160, y: -160, width: 320, height: 320 };
    }
    this.node('clipPath', { id }, parent).appendChild(shape);
    const gap = o.gap ?? style.gap ?? 6.5;
    const e = this.node('path', {
      d: scribble(this.rand, box, gap), class: `ink hat ${o.cls || ''}`.trim(), pathLength: 1, 'clip-path': `url(#${id})`,
    }, parent);
    e.style.strokeWidth = f((o.w ?? style.hatchW ?? 2.3) * 100) / 100;
    this._anim(e, 'draw', o.dur ?? 0.45, o.at);
    return e;
  }

  /** Guarda a altura de um item dentro da seção, para as ligações saberem onde chegar. */
  anchor(id, y) { if (id) (this.anchors ||= {})[id] = f(y); }

  /**
   * Marca feita depois, por cima do que já estava desenhado: estrela (o mais importante),
   * círculo (reforçado), alerta, visto (feito ou confirmado), dúvida ou risco (descartado).
   * A caixa é a do texto ou desenho marcado; devolve quanto a marca avança à direita.
   */
  mark(kind, bx, by, bw, bh) {
    const cx = bx + bw + 15, cy = by + Math.min(bh / 2, 15);
    if (kind === 'circle') {
      this.stroke(H.wellipse(this.rand, bx + bw / 2, by + bh / 2, bw / 2 + 9, bh / 2 + 6), { cls: 'pen', sw: 2.6, dur: 0.4 });
      return 10;
    }
    if (kind === 'strike') {
      this.stroke(H.wline(this.rand, bx - 3, by + bh - 2, bx + bw + 3, by + 2, 1.5), { cls: 'pen', sw: 3.4, dur: 0.25 });
      return 4;
    }
    if (kind === 'star') {
      let d = '';
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5, r = i % 2 ? 5 : 11.5;
        d += `${i ? 'L' : 'M'}${f(cx + Math.cos(a) * r + this.j(0.5))} ${f(cy + Math.sin(a) * r + this.j(0.5))}`;
      }
      d += 'Z';
      this.fill(d, { cls: 'pfill', dur: 0.2 });
      this.stroke(d, { sw: 2, dur: 0.25 });
    } else if (kind === 'check') {
      this.stroke(`M${f(cx - 10)} ${f(cy)}L${f(cx - 3)} ${f(cy + 8)}L${f(cx + 12)} ${f(cy - 12)}`, { cls: 'pen', sw: 4.2, dur: 0.2 });
    } else if (kind === 'alert') {
      this.stroke(`M${f(cx)} ${f(cy - 12)}L${f(cx + 12)} ${f(cy + 9)}L${f(cx - 12)} ${f(cy + 9)}Z`, { cls: 'pen', sw: 2.6, dur: 0.25 });
      this.stroke(`M${f(cx)} ${f(cy - 4)}L${f(cx)} ${f(cy + 2)}M${f(cx)} ${f(cy + 5.5)}L${f(cx)} ${f(cy + 6)}`, { cls: 'pen', sw: 2.8, dur: 0.1 });
    } else if (kind === 'question') {
      const ql = layoutText('?', { ...ST.num, size: 30 }, 30);
      this.text(ql, cx - ql.w / 2, cy - ql.h / 2, { cls: 'pen', bold: true });
    } else return 0;
    return 30;
  }

  /** O que valia antes de uma correção: letra pequena, apagada e riscada. Devolve o tamanho. */
  was(text, x, y, maxW, o = {}) {
    const wl = fit(String(text), { ...ST.body, size: 17 }, maxW);
    const x0 = o.align === 'middle' ? x + (maxW - wl.w) / 2 : x;
    this.text(wl, x0, y, { cls: 'was' });
    this.stroke(H.wline(this.rand, x0 - 3, y + wl.h * 0.52, x0 + wl.w + 3, y + wl.h * 0.44, 0.8), { cls: 'pen', sw: 2.2, dur: 0.15 });
    return wl;
  }

  /** Passada de marca-texto, na cor da cena. */
  marker(x1, y, x2, thick) {
    const d = H.wline(this.rand, x1, y + this.j(1.5), x2, y + this.j(1.5), 0.8);
    return this.stroke(d, { cls: 'mk', sw: f(thick), dur: 0.2 });
  }

  /** Seta curtinha, para ligar dois desenhos da mesma cena. */
  arrow(x1, y1, x2, y2, bend, o = {}) {
    if (style.draw === 'line') return; // na linha contínua é o próprio traço que liga os desenhos
    const ar = H.arrow(this.rand, x1, y1, x2, y2, bend, o.head ?? 8);
    this.stroke(ar.shaft, { cls: o.cls ?? 'pen', sw: o.sw ?? 2.8, dur: 0.14 });
    if (o.head !== 0) this.stroke(ar.head, { cls: o.cls ?? 'pen', sw: o.sw ?? 2.8, dur: 0.08 });
  }

  /** Escreve um texto já diagramado. Devolve a altura ocupada. */
  text(lay, x, y, o = {}) {
    const st = lay.st;
    let yy = y;
    for (const ln of lay.lines) {
      const x0 = o.align === 'middle' ? x + ((o.w ?? lay.w) - ln.w) / 2 : x;
      const base = yy + st.size * 0.8;
      if (o.mark) this.marker(x0 - 5, base - st.size * 0.27, x0 + ln.w + 5, st.size * 0.66);
      const cls = `tx ${o.bold ? 'b' : ''} ${o.cls || ''}`.replace(/\s+/g, ' ').trim();
      const te = this.node('text', { x: f(x0), y: f(base), class: cls, 'font-size': f(st.size) });
      te.style.fontFamily = st.f;
      te.style.fontWeight = st.wt;
      if (st.ls) te.style.letterSpacing = `${st.ls}px`;
      const line = ln.words.join(' ');
      if (!this.live) {
        te.textContent = line;
      } else {
        for (const ch of line) {
          const s = this.node('tspan', { class: 'ch' }, te);
          s.textContent = ch;
          s.style.setProperty('--d', `${this.t.toFixed(3)}s`);
          this.t += ch === ' ' ? 0.02 : 0.014;
        }
      }
      yy += st.size * st.lh;
    }
    return lay.h;
  }

  /**
   * Escreve um texto já diagramado destacando as palavras de "keys": com marca-texto e
   * letra mais cheia ou, nos estilos de destaque por cor, na cor da seção.
   */
  rich(lay, x, y, keys, o = {}) {
    const st = lay.st;
    const sp = width(' ', st);
    const byColor = style.page?.hl === 'color';
    let yy = y;
    for (const ln of lay.lines) {
      const x0 = o.align === 'middle' ? x + ((o.w ?? lay.w) - ln.w) / 2 : x;
      const base = yy + st.size * 0.8;
      let xx = x0;
      const hits = ln.words.map((wd) => {
        const hit = keys?.has(keyWord(wd));
        const ww = width(wd, st);
        if (hit && !byColor) this.marker(xx - 3, base - st.size * 0.28, xx + ww + 3, st.size * 0.74);
        xx += ww + sp;
        return hit;
      });
      const te = this.node('text', { x: f(x0), y: f(base), class: `tx ${o.cls || ''}`.trim(), 'font-size': f(st.size) });
      te.style.fontFamily = st.f;
      te.style.fontWeight = st.wt;
      if (st.ls) te.style.letterSpacing = `${st.ls}px`;
      ln.words.forEach((wd, i) => {
        const kw = hits[i] ? (byColor ? 'kwc' : 'kw') : '';
        const text = (i ? ' ' : '') + wd;
        if (!this.live) {
          const sp1 = this.node('tspan', kw ? { class: kw } : {}, te);
          sp1.textContent = text;
          return;
        }
        for (const ch of text) {
          const c = this.node('tspan', { class: `ch ${kw}`.trim() }, te);
          c.textContent = ch;
          c.style.setProperty('--d', `${this.t.toFixed(3)}s`);
          this.t += ch === ' ' ? 0.012 : 0.009;
        }
      });
      yy += st.size * st.lh;
    }
    return lay.h;
  }

  /**
   * Desenha um doodle: contorno a tinta, partes fechadas pintadas na cor da cena
   * (um pouco fora do registro, como marcador) e traços de destaque na cor forte.
   * Sem parte fechada, a cor entra como uma mancha atrás do desenho.
   */
  icon(item, x, y, size, o = {}) {
    const s = size / 100;
    const sw = (o.sw || 3) / s;
    const paths = o.paths || iconPaths(item);
    const tr = `translate(${f(x)} ${f(y)}) scale(${s.toFixed(3)})`;
    if (style.draw) return this.freehand(paths, x, y, size, tr, o);
    const live0 = this.live;
    // Tremor de mão calculado uma vez nos pontos do traço (antes era um filtro, refeito a
    // cada pintura): força e semente de cada tipo de tremor.
    const W = WOB[style.wob[0]], G = WOB[style.wob[1]];
    const wd = (d) => (W ? H.wobble(d, W[0], W[1]) : d);
    const g = this.node('g', { transform: tr });
    let wash = null;
    if (!o.plain) {
      const closed = closedParts(o.fillFirst ? paths.slice(0, 1) : paths);
      const d = wd(closed.length ? closed.join(' ') : H.blob(this.rand, 50, 54, 36, 31, 0.14));
      const live = this.live;
      this.live = false; // a cor é animada depois, quando o contorno termina
      if (style.fill === 'hatch') {
        wash = this.hatch(d, g, { cls: 'cfill', box: { x: 0, y: 0, width: 100, height: 100 }, gap: (style.gap ?? 6.5) / s, w: (style.hatchW ?? 2.4) / s });
      } else {
        const off = this.node('g', { transform: `translate(${(3 / s).toFixed(1)} ${(4 / s).toFixed(1)})` }, g);
        wash = this.node('path', { class: 'fl cfill', d }, off);
      }
      this.live = live;
    }
    // No esboço a lápis o contorno é repassado com outro tremor.
    const ghost = style.double && G ? this.node('g', { transform: tr, class: 'ghostg' }) : null;
    for (const p of paths) {
      const acc = p[0] === '@';
      const d = acc ? p.slice(1) : p;
      const opt = { cls: acc || o.plain ? 'pen' : '', sw: (acc ? sw * 1.2 : sw).toFixed(2), dur: o.dur ?? 0.24 };
      // Desenho ajustado: o traço que já estava na folha fica como está; só o novo é riscado.
      if (o.old) this.live = live0 && !o.old.has(p);
      const at = this.t;
      this.stroke(wd(d), { ...opt, parent: g });
      if (ghost) this.stroke(H.wobble(d, G[0], G[1]), { ...opt, parent: ghost, at: at + 0.06 });
    }
    this.live = live0;
    if (!o.old?.size) this._washIn(wash);
  }

  /** A cor entra depois do contorno: hachura riscada ou mancha que aparece. */
  _washIn(wash) {
    if (!wash || !this.live) return;
    const hat = style.fill === 'hatch';
    wash.classList.add(hat ? 'draw' : 'fade');
    wash.style.setProperty('--d', `${Math.max(0, this.t - 0.1).toFixed(2)}s`);
    if (hat) wash.style.setProperty('--t', '0.55s');
    this.t += hat ? 0.2 : 0.08;
  }

  /**
   * A mesma figura, mas refeita à mão em vez de carimbada: os traços da biblioteca são
   * percorridos ponto a ponto e redesenhados do jeito do estilo (um traço só, rabisco
   * ou pinceladas).
   */
  freehand(paths, x, y, size, tr, o = {}) {
    const s = size / 100;
    const strokes = strokesOf(paths);
    let wash = null;
    if (!o.plain) {
      const live = this.live;
      this.live = false;
      if (style.fill === 'blob') {
        wash = this.node('path', { class: 'fl cfill', d: H.blob(this.rand, x + size * 0.55, y + size * 0.57, size * 0.4, size * 0.35, 0.2) });
      } else {
        const closed = closedParts(paths);
        const d = closed.length ? closed.join(' ') : H.blob(this.rand, 50, 54, 36, 31, 0.14);
        const g = this.node('g', { transform: tr });
        if (style.fill === 'hatch') {
          wash = this.hatch(d, g, { cls: 'cfill', box: { x: 0, y: 0, width: 100, height: 100 }, gap: (style.gap ?? 6.5) / s, w: (style.hatchW ?? 2.4) / s });
        } else {
          const off = this.node('g', { transform: `translate(${(3 / s).toFixed(1)} ${(4 / s).toFixed(1)})` }, g);
          wash = this.node('path', { class: 'fl cfill', d }, off);
        }
      }
      this.live = live;
    }

    if (style.draw === 'line') {
      // Um traço só: entra por onde a caneta parou, percorre a figura inteira e para.
      const at = this.cursor;
      const entry = at ? [(at[0] - x) / s, (at[1] - y) / s] : [-8, 96];
      const body = sway(this.rand, oneLine(strokes, entry), 1.5 / s).map(([px, py]) => [x + px * s, y + py * s]);
      if (!body.length) return;
      const first = body[0];
      // Chega por baixo, numa barriga, para não riscar o que está no caminho.
      const lead = at
        ? [at, [(at[0] + first[0]) / 2, Math.max(at[1], first[1]) + 10 + Math.abs(first[0] - at[0]) * 0.07]]
        : [[x - 20, y + size * 0.97]];
      const all = [...lead, ...body];
      this.stroke(H.spline(all), { cls: o.plain ? 'pen' : '', sw: o.sw || 3, dur: Math.max(0.4, Math.min(2.2, polyLen(all) / 700)) });
      this.cursor = all[all.length - 1];
    } else {
      const g = this.node('g', { transform: tr });
      const sw = (o.sw || 3) / s;
      for (const st of strokes) {
        const pen = st.acc || o.plain;
        if (style.draw === 'scribble') {
          // Contorno fechado leva duas voltas, a segunda um pouco fora da primeira.
          const lap = st.closed ? [...st.pts, ...st.pts.slice(1), ...st.pts.slice(1, 4)] : st.pts;
          const pts = shake(this.rand, sparse(lap), 1.9 / s);
          this.stroke(H.spline(pts), { parent: g, cls: pen ? 'pen' : '', sw, dur: Math.max(0.14, Math.min(0.7, (polyLen(pts) * s) / 420)) });
        } else {
          const lap = st.closed ? [...st.pts, ...st.pts.slice(1, 4)] : st.pts;
          const pts = shake(this.rand, sparse(lap), 1.1 / s);
          const e = this.node('path', { d: brushShape(this.rand, pts, sw * 2.2), class: `fl ${pen ? 'pfill' : 'inkfill'}` }, g);
          this._anim(e, 'fadeq', 0.22);
        }
      }
    }
    this._washIn(wash);
  }
}

const keyWord = (w) => norm(w).replace(/[^a-z0-9]/g, '');
/** Palavras a destacar num item (campo "key"). */
// Palavrinhas de ligação ("um", "de", "o") não são destacadas sozinhas pela frase toda.
const keysOf = (item) => new Set(String(item.key || '').split(/\s+/).map(keyWord).filter((w) => w.length > 2 || /\d/.test(w)));

/** Opções de desenho. art: usar a figura que a IA desenhou do zero, quando houver. */
export const options = { art: false };

/**
 * Escolhe os traços do desenho: figura feita do zero pela IA (se a opção estiver ligada
 * e ela já tiver chegado), nome da biblioteca, doodle da IA ou palavra-chave do rótulo.
 */
export function iconPaths(item) {
  if (options.art) {
    const art = cleanArt(item.art);
    if (art) return art;
  }
  if (item.icon && ICONS[item.icon]) return ICONS[item.icon];
  const draw = cleanDraw(item.draw);
  if (draw) return draw;
  return ICONS[findIcon(item.icon) || findIcon(item.label) || 'spark'];
}

/** "73%" -> 73 (ou null se não for uma porcentagem entre 0 e 100). */
function percent(value) {
  const m = /^(\d+(?:[.,]\d+)?)\s*%$/.exec(String(value || '').trim());
  if (!m) return null;
  const v = parseFloat(m[1].replace(',', '.'));
  return v >= 0 && v <= 100 ? v : null;
}

/** Gráfico de pizza com a fatia pintada na proporção do número. */
function donut(pen, cx, cy, r, p) {
  const a = -Math.PI / 2 + (Math.PI * 2 * Math.min(p, 99.9)) / 100;
  const x1 = f(cx + Math.cos(a) * r), y1 = f(cy + Math.sin(a) * r);
  pen.fill(H.blob(pen.rand, cx + 4, cy + 5, r, r, 0.03), { cls: 'cfill', fade: true });
  pen.fill(`M${cx} ${cy} L${cx} ${f(cy - r)} A${f(r)} ${f(r)} 0 ${p > 50 ? 1 : 0} 1 ${x1} ${y1} Z`, { cls: 'pfill' });
  pen.stroke(H.wellipse(pen.rand, cx, cy, r, r), { sw: 3.2, dur: 0.45 });
  pen.stroke(`M${cx} ${cy} L${cx} ${f(cy - r)} M${cx} ${cy} L${x1} ${y1}`, { sw: 2.6, dur: 0.2 });
}

/** Guarda a área ocupada pelo que já foi desenhado. */
class Extent {
  constructor() { this.x0 = Infinity; this.y0 = Infinity; this.x1 = -Infinity; this.y1 = -Infinity; }
  add(x0, y0, x1, y1) {
    this.x0 = Math.min(this.x0, x0); this.y0 = Math.min(this.y0, y0);
    this.x1 = Math.max(this.x1, x1); this.y1 = Math.max(this.y1, y1);
  }
}

// ------------------------------------------------------------------ detalhes

/** Tamanho do desenho de um detalhe: varia um pouco de um para outro. */
const detailSize = (d) => 58 + (H.hash(`size/${d.id}`) % 15);

/** Um desenho pequeno, levemente inclinado, com legenda só se houver. Devolve a altura. */
function detail(pen, X, d, cx, y, cw, step, fixed) {
  const size = fixed || detailSize(d);
  const r = H.rng(`tilt/${d.id}`);
  const g0 = pen.g;
  // Na linha contínua nada é inclinado: o traço precisa chegar no ponto exato.
  pen.g = pen.node('g', { transform: `rotate(${style.draw === 'line' ? 0 : f(H.jit(r, 4.5))} ${f(cx)} ${f(y + size / 2)})` });
  pen.icon(d, cx - size / 2, y, size, { sw: 2.8 });
  const extra = d.mark ? pen.mark(d.mark, cx - size / 2, y, size, size) : 0;
  if (step) {
    const nl = layoutText(`${step}`, ST.num, 40);
    pen.text(nl, cx - size / 2 - nl.w - 3, y - 8, { cls: 'pen', bold: true });
  }
  let yy = y + size + 5;
  let tw = size;
  if (d.value) {
    const vl = fit(d.value, ST.dval, cw - 6);
    pen.text(vl, cx - (cw - 6) / 2, yy, { align: 'middle', w: cw - 6, cls: 'pen', bold: true });
    yy += vl.h + 1;
    tw = Math.max(tw, vl.w);
  }
  if (d.was) {
    const wl = pen.was(d.was, cx - (cw - 6) / 2, yy, cw - 6, { align: 'middle' });
    yy += wl.h + 1;
    tw = Math.max(tw, wl.w);
  }
  if (d.label) {
    const cl = fit(d.label, ST.cap, cw - 6);
    pen.text(cl, cx - (cw - 6) / 2, yy, { align: 'middle', w: cw - 6, cls: 'pen' });
    yy += cl.h;
    tw = Math.max(tw, cl.w);
  }
  pen.g = g0;
  X.add(cx - tw / 2 - 4, y - 4, cx + Math.max(tw / 2, size / 2 + extra) + 4, yy + 2);
  return { h: yy - y, size };
}

/** Detalhes em linhas de até três, desencontrados. Em cenas ordenadas, ligados por setas. */
function rows(pen, X, s, fr, list, y, first = 1) {
  const n = list.length;
  if (!n) return y;
  const per = n <= 3 ? n : n === 4 ? 2 : 3;
  const cw = 124;
  let k = 0;
  for (let r = 0; r * per < n; r++) {
    const row = list.slice(r * per, (r + 1) * per);
    const x0 = -(row.length * cw) / 2;
    let rowH = 0;
    row.forEach((d, i) => {
      pen.on(fr.all || fr.newDetails.has(d.id));
      const dcx = x0 + cw * (i + 0.5);
      const dy = s.ordered ? 0 : (i + r) % 2 ? 13 : 0;
      const out = detail(pen, X, d, dcx, y + dy, cw, s.ordered ? first + k : 0);
      rowH = Math.max(rowH, out.h + dy);
      if (s.ordered && i < row.length - 1) pen.arrow(dcx + out.size / 2 + 8, y + out.size / 2, dcx + cw - 38, y + out.size / 2, -0.12);
      k += 1;
    });
    y += rowH + 14;
  }
  return y - 14;
}

// ------------------------------------------------------- miolo de cada tipo

/** Nome da cena: ora em letra de forma, ora em pincel, com passada de marca-texto. */
function heading(s, maxW) {
  const script = H.hash(`letter/${s.id}`) % 3 === 0;
  return fit(s.label, script ? ST.headScript : ST.head, maxW);
}

/** Desenho grande com sombra, número e nome, e os desenhos menores em volta. */
function bodyIdea(pen, X, s, fr) {
  const list = s.details || [];
  const flank = s.ordered ? [] : list.slice(0, 2);
  const rest = s.ordered ? list : list.slice(2);
  const S = s.ordered ? 108 : 118 + Math.min(list.length, 4) * 8;
  const R = S / 2;

  pen.on(fr.all).fill(H.blob(pen.rand, R * 0.14, R * 0.93, R * 0.84, R * 0.17, 0.1), { cls: 'shade', fade: true });
  if (style.splash) pen.fill(H.blob(pen.rand, pen.j(8), pen.j(6), R * 1.02, R * 0.9, 0.2), { cls: 'cfill splash', fade: true });
  pen.on(fr.all || fr.main);
  const p = percent(s.value);
  if (p != null && (!s.icon || s.icon === 'pie')) donut(pen, 0, 0, R * 0.8, p);
  else pen.icon(s, -R, -R, S, { sw: 3.3 });
  X.add(-R, -R, R + 4, R + R * 0.12);
  if (s.mark) {
    const m = s.mark === 'circle' || s.mark === 'strike' ? [-R, -R, S, S] : [R - 34, -R - 6, 8, 30];
    X.add(-R - 12, -R - 10, R + pen.mark(s.mark, ...m) + 6, R + 8);
  }

  const alone = !list.length;
  const maxW = alone ? 200 : 236;
  const vl = s.value ? fit(String(s.value), ST.stat, maxW) : null;
  const hl = s.label ? heading(s, maxW) : null;
  const th = (vl ? vl.h : 0) + (hl ? hl.h : 0) + (vl && hl ? 4 : 0);
  const tw = Math.max(vl ? vl.w : 0, hl ? hl.w : 0);
  let y = R + (style.draw === 'line' ? 24 : 14); // na linha contínua o traço passa por baixo do desenho
  if (th) {
    // Sozinho, o desenho leva o nome ao lado; com detalhes em volta, embaixo.
    const tx = alone ? R + 18 : -tw / 2;
    const top = alone ? -th / 2 : y;
    let ty = top;
    const o = alone ? {} : { align: 'middle', w: tw };
    if (vl) { pen.text(vl, tx, ty, { ...o, cls: 'pen', bold: true }); ty += vl.h + 4; }
    if (hl) pen.text(hl, tx, ty, { ...o, mark: true, bold: hl.st.f !== ST.headScript.f });
    X.add(tx - 6, top, tx + tw + 6, top + th);
    if (s.was) { // correção: o que valia antes fica riscado logo abaixo
      const wl = pen.was(s.was, tx, top + th + 2, Math.max(tw, 120), o.align ? { align: 'middle' } : {});
      X.add(tx - 6, top, tx + Math.max(tw, 120) + 6, top + th + wl.h + 4);
      if (!alone) y += wl.h + 4;
    }
    if (!alone) y += th + 12;
  }

  flank.forEach((d, i) => {
    pen.on(fr.all || fr.newDetails.has(d.id));
    const side = i === 0 ? 1 : -1;
    const size = detailSize(d);
    const dcx = side * (R + 34 + size / 2);
    const dy = -R * 0.5 + (i ? 16 : -4);
    pen.arrow(side * (R + 3), dy + size * 0.42, dcx - side * (size / 2 + 4), dy + size / 2, side * 0.22, { head: 7 });
    const out = detail(pen, X, d, dcx, dy, 118, 0);
    y = Math.max(y, dy + out.h + 12);
  });
  return rows(pen, X, s, fr, rest, y + (rest.length ? 4 : 0));
}

/** Frase-chave: letras grandes com marca-texto e risquinhos de ênfase dos dois lados. */
function bodyQuote(pen, X, s, fr) {
  const len = (s.label || '').length;
  const st = { ...ST.quote, size: len <= 14 ? 50 : len <= 30 ? 42 : 35 };
  const tl = layoutText(s.label, st, 320);
  const top = -tl.h / 2;
  pen.on(fr.all || fr.main);
  if ((s.icon && ICONS[s.icon]) || cleanDraw(s.draw)) {
    pen.icon(s, -38, top - 84, 76, { sw: 3 });
    X.add(-42, top - 86, 44, top);
  }
  pen.text(tl, -tl.w / 2, top, { align: 'middle', w: tl.w, mark: true, bold: true, cls: 'b2' });
  for (const side of [-1, 1]) {
    const x = side * (tl.w / 2 + 16);
    for (const a of [-0.5, 0, 0.5]) {
      const y = a * Math.min(tl.h, 70) * 0.8;
      pen.stroke(H.wline(pen.rand, x, y, x + side * 17, y + a * 16, 0.6), { cls: 'pen', sw: 3.4, dur: 0.07 });
    }
  }
  X.add(-tl.w / 2 - 36, top - 4, tl.w / 2 + 36, top + tl.h + 6);
  return rows(pen, X, s, fr, s.details || [], top + tl.h + 22);
}

/** Pergunta: balão de pensamento pintado, com um "?" grande ao lado. */
function bodyQuestion(pen, X, s, fr) {
  const tl = fit(s.label, { ...ST.head, size: 29 }, 210);
  const w = tl.w + 70, h = tl.h + 54;
  const d = H.cloud(H.rng(`${s.id}/cloud`), -w / 2, -h / 2, w, h);
  pen.on(fr.all);
  pen.fill(d, { cls: 'cfill', fade: true, parent: pen.node('g', { transform: 'translate(5 6)' }) });
  pen.stroke(d, { sw: 3.1, dur: 0.6 });
  pen.stroke(H.wellipse(pen.rand, -w / 2 + 18, h / 2 + 16, 7, 6), { sw: 2.5, dur: 0.1 });
  pen.stroke(H.wellipse(pen.rand, -w / 2 + 2, h / 2 + 29, 4, 3.5), { sw: 2.5, dur: 0.08 });
  pen.icon({ icon: 'question' }, w / 2 + 2, -h / 2 - 18, 58, { sw: 4, plain: true });
  pen.on(fr.all || fr.main).text(tl, -tl.w / 2, -tl.h / 2, { align: 'middle', w: tl.w, bold: true });
  X.add(-w / 2 - 10, -h / 2 - 20, w / 2 + 62, h / 2 + 34);
  return rows(pen, X, s, fr, s.details || [], h / 2 + 40);
}

// ------------------------------------------- outras composições de uma ideia

/**
 * Cena ilustrada: uma ilustração só, grande, feita pela IA para a cena inteira. Quando a
 * fala acrescenta algo, a IA ajusta o mesmo desenho e só os traços novos são riscados.
 * O nome vira legenda manuscrita e os detalhes com nome ou número, anotações ao lado.
 * Enquanto a ilustração não chega, vale a composição de figuras da biblioteca.
 */
function bodyScene(pen, X, s, fr) {
  const art = cleanScene(s.sart);
  if (!art) return bodyIdea(pen, X, s, fr);
  const S = 272, R = S / 2;
  pen.on(fr.all).fill(H.blob(pen.rand, R * 0.08, R * 0.9, R * 0.88, R * 0.12, 0.1), { cls: 'shade', fade: true });
  pen.fill(H.blob(pen.rand, pen.j(10), pen.j(8), R * 0.98, R * 0.8, 0.22), { cls: 'cfill splash', fade: true });
  pen.on(fr.all || fr.sart);
  pen.icon(s, -R, -R, S, { sw: 3, paths: art, fillFirst: true, dur: 0.3, old: fr.all ? null : fr.oldPaths });
  X.add(-R, -R, R, R + 4);

  pen.on(fr.all || fr.main);
  if (s.value) {
    const vl = fit(String(s.value), ST.stat, 190);
    pen.text(vl, R * 0.5, -R - vl.h * 0.55, { cls: 'pen', bold: true });
    X.add(R * 0.5 - 4, -R - vl.h * 0.55, R * 0.5 + vl.w + 6, -R + vl.h * 0.5);
  }
  let y = R + 10;
  if (s.label) {
    const hl = fit(s.label, ST.headScript, 280);
    const x0 = -hl.w / 2;
    pen.text(hl, x0, y, { align: 'middle', w: hl.w });
    y += hl.h + 5;
    pen.stroke(H.wline(pen.rand, x0 - 4, y, x0 + hl.w + 8, y - 3, 2.6), { cls: 'pen', sw: 3.4, dur: 0.18 });
    X.add(x0 - 8, R + 8, x0 + hl.w + 10, y + 6);
  }
  // Anotações: só o que o desenho não consegue dizer (nomes e números).
  const annotations = (s.details || []).filter((d) => d.label || d.value);
  const facts = annotations.filter((d) => d.fact);
  const spare = Math.max(0, 4 - facts.length);
  const notes = spare ? [...facts, ...annotations.filter((d) => !d.fact).slice(-spare)] : facts;
  const lays = notes.map((d) => fit([d.value, d.label].filter(Boolean).join(' '), ST.label, 176));
  let ny = -lays.reduce((sum, l) => sum + l.h + 9, 0) / 2;
  const nx = R + 20;
  notes.forEach((d, i) => {
    const l = lays[i];
    pen.on(fr.all || fr.newDetails.has(d.id));
    const my = ny + l.st.size * 0.52;
    pen.stroke(H.wline(pen.rand, nx - 14, my + pen.j(3), nx + 6, my, 0.8), { cls: 'pen', sw: 2.6, dur: 0.07 });
    pen.text(l, nx + 13, ny, { cls: 'pen' });
    X.add(nx - 14, ny - 2, nx + 13 + l.w + 6, ny + l.h + 2);
    ny += l.h + 9;
  });
  return y;
}

/**
 * História em quadros: a ilustração do momento, o número do quadro e, embaixo, a frase
 * inteira que narra aquele momento. O tamanho do quadro é o mesmo com ou sem a
 * ilustração pronta, para a folha não pular quando ela chega.
 */
function bodyStory(pen, X, s, fr) {
  const art = cleanScene(s.sart);
  const S = 248, R = S / 2, TW = 316;
  pen.on(fr.all).fill(H.blob(pen.rand, pen.j(8), pen.j(6), R * 1.02, R * 0.84, 0.2), { cls: 'cfill splash', fade: true });
  pen.on(fr.all || fr.sart || (!art && fr.main));
  if (art) pen.icon(s, -R, -R, S, { sw: 3, paths: art, fillFirst: true, dur: 0.3, old: fr.all ? null : fr.oldPaths });
  else if (hasDrawing(s)) pen.icon(s, -R * 0.5, -R * 0.5, R, { sw: 3 });
  else {
    // A ilustração ainda está sendo feita: três pontinhos de "desenhando".
    for (const dx of [-22, 0, 22]) pen.fill(H.blob(pen.rand, dx, 0, 5.5, 5.5, 0.1), { cls: 'pfill', dur: 0.15 });
  }
  X.add(-TW / 2, -R - 6, TW / 2, R + 4);
  if (s.n) { // número do quadro: a ordem em que a história é contada
    pen.on(fr.all);
    const cx = -R + 6, cy = -R + 10;
    pen.fill(H.blob(pen.rand, cx, cy, 17, 17, 0.05), { cls: 'pfill', dur: 0.2 });
    const nl = layoutText(`${s.n}`, { ...ST.num, size: 24 }, 40);
    pen.text(nl, cx - nl.w / 2, cy - nl.h / 2 - 1, { cls: 'wh', bold: true });
  }
  let y = R + 12;
  if (s.label) {
    // A frase só é escrita letra a letra quando o quadro nasce; depois ela é trocada de
    // uma vez, para acompanhar a fala sem ficar se reescrevendo.
    pen.on(fr.all);
    const l = layoutText(s.label, { ...ST.body, size: 23 }, TW);
    pen.rich(l, -TW / 2, y, keysOf(s), { align: 'middle', w: TW });
    y += l.h;
    X.add(-TW / 2 - 4, R + 8, TW / 2 + 4, y + 4);
  }
  return y;
}

/**
 * Caderno anotado: o desenho fica à esquerda e, à direita, uma coluna de anotações à mão:
 * o nome sublinhado e cada detalhe numa linha, com um desenho pequeno e sua palavra.
 */
function bodyNotes(pen, X, s, fr) {
  const list = s.details || [];
  const S = 112, R = S / 2;
  pen.on(fr.all).fill(H.blob(pen.rand, R * 0.1, R * 0.93, R * 0.8, R * 0.15, 0.1), { cls: 'shade', fade: true });
  pen.on(fr.all || fr.main);
  const p = percent(s.value);
  if (p != null && (!s.icon || s.icon === 'pie')) donut(pen, 0, 0, R * 0.8, p);
  else pen.icon(s, -R, -R, S, { sw: 3.2 });
  X.add(-R, -R, R + 4, R + R * 0.12);

  const cx = R + 34; // começo da coluna de anotações
  let y = -R + 2;
  if (s.value) {
    const vl = fit(String(s.value), ST.stat, 230);
    pen.text(vl, cx, y, { cls: 'pen', bold: true });
    X.add(cx, y, cx + vl.w + 6, y + vl.h);
    y += vl.h + 2;
  }
  if (s.label) {
    const hl = fit(s.label, ST.head, 240);
    pen.text(hl, cx, y, { bold: true });
    y += hl.h + 3;
    pen.stroke(H.wline(pen.rand, cx - 2, y, cx + hl.w + 6, y - 2, 1.4), { cls: 'pen', sw: 2.6, dur: 0.14 });
    pen.stroke(H.wline(pen.rand, cx + 4, y + 5, cx + hl.w * 0.7, y + 4, 1.2), { cls: 'pen', sw: 2.2, dur: 0.1 });
    X.add(cx - 2, -R, cx + hl.w + 8, y + 8);
    y += 16;
  }
  const top = y;
  // Detalhes com palavra: uma linha cada. Os que são só desenho ficam juntos no fim.
  const lines = list.filter((d) => d.label || d.value || s.ordered);
  const bare = list.filter((d) => !lines.includes(d));
  lines.forEach((d, i) => {
    pen.on(fr.all || fr.newDetails.has(d.id));
    const lead = s.ordered ? `${i + 1}.` : '';
    let x = cx + 6;
    if (lead) {
      const nl = layoutText(lead, ST.num, 40);
      pen.text(nl, x, y + 6, { cls: 'pen', bold: true });
      x += nl.w + 6;
    }
    pen.icon(d, x, y, 38, { sw: 2.4 });
    const text = [d.value, d.label].filter(Boolean).join(' ');
    let h = 38;
    if (text) {
      const l = fit(text, ST.cap, 190);
      pen.text(l, x + 46, y + Math.max(0, (38 - l.h) / 2), {});
      h = Math.max(h, l.h);
      X.add(cx, y, x + 46 + l.w + 6, y + h);
    } else X.add(cx, y, x + 42, y + h);
    y += h + 7;
  });
  if (bare.length) {
    bare.forEach((d, i) => {
      pen.on(fr.all || fr.newDetails.has(d.id));
      pen.icon(d, cx + 6 + i * 50, y + (i % 2 ? 5 : 0), 42, { sw: 2.5 });
    });
    X.add(cx, y, cx + 6 + bare.length * 50, y + 50);
    y += 52;
  }
  if (list.length) {
    // Chave à mão que amarra o desenho às anotações.
    pen.on(fr.all);
    const x = R + 15, b = Math.max(top + 30, y - 8);
    pen.stroke(`M${f(x + 8)} ${f(top - 4)} Q${f(x)} ${f(top - 4)} ${f(x)} ${f(top + 8)} L${f(x)} ${f(b - 8)} Q${f(x)} ${f(b)} ${f(x + 8)} ${f(b)}`, { cls: 'pen', sw: 2.2, dur: 0.25 });
  }
  return y;
}

/**
 * Cartaz de letras: aqui quem manda é a palavra, em letras grandes de pincel na cor da
 * cena, com um traço grosso embaixo. O desenho principal pousa no canto da palavra e os
 * detalhes viram uma fileira de desenhos pequenos.
 */
function bodyPoster(pen, X, s, fr) {
  if (!s.label) return bodyIdea(pen, X, s, fr);
  const list = s.details || [];
  const len = s.label.length;
  const st = { ...ST.title, size: len <= 9 ? 78 : len <= 18 ? 62 : 50 };
  const tl = fit(s.label, st, 340);
  const top = -tl.h / 2;
  const S = 92;
  const ix = -tl.w / 2 - S * 0.78, iy = top - S * 0.5;

  pen.on(fr.all || fr.main);
  const g0 = pen.g;
  pen.g = pen.node('g', { transform: `rotate(-7 ${f(ix + S / 2)} ${f(iy + S / 2)})` });
  const p = percent(s.value);
  if (p != null && (!s.icon || s.icon === 'pie')) donut(pen, ix + S / 2, iy + S / 2, S * 0.42, p);
  else pen.icon(s, ix, iy, S, { sw: 3.2 });
  pen.g = g0;
  X.add(ix - 6, iy - 6, ix + S + 6, iy + S + 6);

  pen.text(tl, -tl.w / 2, top, { cls: 'pen b2', bold: true });
  let y = top + tl.h + 6;
  pen.stroke(H.wline(pen.rand, -tl.w / 2 - 6, y, tl.w / 2 + 10, y - 4, 2), { sw: 6, dur: 0.22 });
  X.add(-tl.w / 2 - 8, top, tl.w / 2 + 12, y + 6);
  if (s.value) {
    const vl = fit(String(s.value), { ...ST.stat, size: 60 }, 220);
    pen.text(vl, tl.w / 2 - vl.w * 0.4, top - vl.h * 0.9, { bold: true, cls: 'b2' });
    X.add(tl.w / 2 - vl.w * 0.4 - 4, top - vl.h * 0.9, tl.w / 2 + vl.w * 0.6 + 6, top);
  }
  y += 16;
  if (!list.length) return y;
  // Fileira de desenhos pequenos, alinhada à esquerda da palavra.
  let x = -tl.w / 2 + 4;
  let rowH = 0;
  list.forEach((d, i) => {
    pen.on(fr.all || fr.newDetails.has(d.id));
    const cw = d.label || d.value ? 96 : 58;
    if (x + cw > Math.max(tl.w / 2, 190) + 30 && i) { x = -tl.w / 2 + 4; y += rowH + 8; rowH = 0; }
    if (s.ordered && x > -tl.w / 2 + 5) pen.arrow(x - 9, y + 23, x + 3, y + 23, -0.1, { head: 5 });
    const out = detail(pen, X, d, x + cw / 2, y, cw, 0, 46);
    rowH = Math.max(rowH, out.h);
    x += cw + (s.ordered ? 10 : 2);
  });
  return y + rowH;
}

// ============================================================ página organizada
// Cada seção ocupa uma coluna de largura fixa: nome da seção em cima e, embaixo, um bloco
// de conteúdo conforme o tipo (lista, passos, checklist, fórmula, frase, ilustração).

export const PAGE_W = 384;

const hasDrawing = (d) => Boolean((d.icon && ICONS[d.icon]) || cleanDraw(d.draw) || (options.art && cleanArt(d.art)));
const rectPath = (x, y, w, h) => `M${f(x)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x)}Z`;

/** Nome da seção, com seu desenho pequeno e, se houver, o número grande à direita. */
function pageHead(pen, s, fr, x, y, w) {
  const P = style.page;
  pen.on(fr.all || fr.main);
  const isz = 50;
  const icon = hasDrawing(s);
  let tx = x;
  if (icon) { pen.icon(s, x, y, isz, { sw: 2.7 }); tx = x + isz + 10; }
  const vl = s.value ? fit(String(s.value), { ...ST.stat, size: 40 }, 140) : null;
  const tw = w - (tx - x) - (vl ? vl.w + 12 : 0) - (s.mark && s.mark !== 'strike' ? 32 : 0);
  let h = icon ? isz : 0;
  if (s.label) {
    const hl = fit(s.label, ST.phead, tw);
    const ty = icon ? y + Math.max(0, (isz - hl.h) / 2 - 3) : y;
    if (P.head === 'swash') {
      pen.text(hl, tx + 4, ty, { mark: true, bold: true });
    } else if (P.head === 'script') {
      const live = pen.live;
      pen.live = false;
      pen.text(hl, tx + 2.5, ty + 2.5, { cls: 'sh' }); // sombra do lettering
      pen.live = live;
      pen.text(hl, tx, ty, { cls: 'pen', bold: true });
    } else {
      pen.text(hl, tx, ty, { bold: true });
      const uy = ty + hl.h + 3;
      pen.stroke(H.wline(pen.rand, tx - 2, uy, tx + hl.w + 4, uy - 1, 1.2), { cls: 'pen', sw: 3.4, dur: 0.14 });
      if (tx + hl.w + 16 < x + w - 20 && !vl) {
        const e = pen.node('path', { d: `M${f(tx + hl.w + 14)} ${f(uy)}L${f(x + w)} ${f(uy)}`, class: 'ink pen dash' });
        if (pen.live) e.classList.add('fade');
      }
    }
    if (s.mark) pen.on(fr.all || fr.main).mark(s.mark, tx - 2, ty, hl.w + 4, hl.h);
    h = Math.max(h, ty - y + hl.h + (P.head === 'underline' ? 8 : 2));
  }
  pen.anchor(s.id, y + Math.max(h, 30) / 2);
  if (vl) pen.text(vl, x + w - vl.w, y + Math.max(0, (h - vl.h) / 2), { cls: 'pen', bold: true });
  return h ? y + h + 13 : y;
}

/** Linhas de desenho pequeno + frase curta. mode: 'list', 'steps', 'check' ou 'cross'. */
function pageList(pen, s, fr, x, y, w, mode = 'list') {
  const list = s.details || [];
  let prev = null; // base do círculo do passo anterior
  list.forEach((d, i) => {
    pen.on(fr.all || fr.newDetails.has(d.id));
    let tx = x, rowH = 0;
    if (mode === 'steps') {
      const cx = x + 16, cy = y + 19;
      if (prev != null && y - prev > 9) pen.arrow(cx, prev + 2, cx, y + 2, 0.02, { head: 5, sw: 2.2 });
      pen.fill(H.blob(pen.rand, cx, cy, 15, 15, 0.04), { cls: 'cfill', dur: 0.2 });
      pen.stroke(H.wellipse(pen.rand, cx, cy, 15, 15), { sw: 2.3, dur: 0.14 });
      const nl = layoutText(`${i + 1}`, { ...ST.num, size: 21 }, 30);
      pen.text(nl, cx - nl.w / 2, cy - nl.h / 2 - 1, { bold: true });
      prev = cy + 16;
      tx = x + 42;
      rowH = 38;
    } else if (mode === 'check' || mode === 'cross') {
      const bx = x + 2, by = y + 5;
      for (const side of H.wrect(pen.rand, bx, by, 20, 20, 2)) pen.stroke(side, { sw: 2, dur: 0.04 });
      const mark = mode === 'check'
        ? `M${bx + 4} ${by + 11}L${bx + 9} ${by + 17}L${bx + 23} ${by - 3}`
        : `M${bx + 3} ${by + 3}L${bx + 18} ${by + 18}M${bx + 18} ${by + 2}L${bx + 3} ${by + 17}`;
      pen.stroke(mark, { cls: 'pen', sw: 3.8, dur: 0.14 });
      tx = x + 34;
      rowH = 30;
    }
    const plain = mode === 'check' || mode === 'cross';
    if (!plain && hasDrawing(d)) {
      pen.icon(d, tx, y, 40, { sw: 2.5 });
      tx += 50;
      rowH = Math.max(rowH, 40);
    } else if (mode === 'list') {
      pen.fill(H.blob(pen.rand, x + 9, y + 14, 4.6, 4.6, 0.08), { cls: 'pfill', dur: 0.1 });
      tx = x + 26;
    }
    const side = d.mark && d.mark !== 'strike'; // marca ao lado do texto: reserva o lugar dela
    const tw = x + w - tx - (side ? 32 : 0);
    let ty = y, textW = 0, textY = y;
    if (d.value) {
      const vl = fit(String(d.value), { ...ST.dval, size: 25 }, tw);
      pen.text(vl, tx, ty, { cls: 'pen', bold: true });
      textW = vl.w;
      if (d.was && vl.w + 90 < tw) textW += 12 + pen.was(d.was, tx + vl.w + 12, ty + 6, tw - vl.w - 12).w;
      ty += vl.h;
    }
    if (d.was && !d.value) {
      const wl = pen.was(d.was, tx, ty, tw);
      textW = wl.w;
      ty += wl.h;
    }
    if (d.label) {
      const l = layoutText(d.label, ST.body, tw);
      if (!d.value && !d.was && rowH > l.h) ty += (rowH - l.h) / 2 - 1; // uma linha só: centrada no desenho
      if (ty === y || (!d.value && !d.was)) textY = ty;
      pen.rich(l, tx, ty, keysOf(d));
      if (d.mark === 'strike') {
        l.lines.forEach((ln, k) => {
          const ly = ty + ST.body.size * ST.body.lh * k + ST.body.size * 0.56;
          pen.stroke(H.wline(pen.rand, tx - 3, ly + 1, tx + ln.w + 3, ly - 1, 0.9), { cls: 'pen', sw: 2.6, dur: 0.16 });
        });
      }
      textW = Math.max(textW, l.w);
      ty += l.h;
    }
    if (side) pen.mark(d.mark, tx - 2, textY, textW + 4, ty - textY);
    pen.anchor(d.id, y + Math.max(rowH, ty - y) / 2);
    y += Math.max(rowH, ty - y) + 10;
  });
  return list.length ? y - 4 : y;
}

/** Desenhos em fila ligados por + e = (fórmula) ou por "vs" (contraste). */
function pageFormula(pen, s, fr, x, y, w, vs) {
  const list = (s.details || []).slice(0, 4);
  const n = list.length;
  if (!n) return y;
  const opW = 30;
  const cw = (w - (n - 1) * opW) / n;
  let maxH = 0;
  list.forEach((d, i) => {
    pen.on(fr.all || fr.newDetails.has(d.id));
    const cx = x + i * (cw + opW) + cw / 2;
    const sz = Math.min(60, cw - 8);
    if (i) {
      const sym = vs ? 'vs' : i === n - 1 && n > 2 ? '=' : '+';
      const ol = layoutText(sym, { ...ST.dval, size: vs ? 25 : 36 }, 44);
      pen.text(ol, cx - cw / 2 - opW / 2 - ol.w / 2, y + sz / 2 - ol.h / 2, { cls: 'pen', bold: true });
    }
    if (hasDrawing(d)) pen.icon(d, cx - sz / 2, y, sz, { sw: 2.6 });
    if (d.mark && hasDrawing(d)) pen.mark(d.mark, cx - sz / 2, y, d.mark === 'circle' || d.mark === 'strike' ? sz : sz - 26, sz);
    pen.anchor(d.id, y + sz / 2);
    let yy = y + (hasDrawing(d) ? sz + 4 : 8);
    if (d.value) {
      const vl = fit(String(d.value), { ...ST.dval, size: 25 }, cw - 4);
      pen.text(vl, cx - (cw - 4) / 2, yy, { align: 'middle', w: cw - 4, cls: 'pen', bold: true });
      yy += vl.h;
    }
    if (d.label) {
      const l = fit(d.label, { ...ST.body, size: 19 }, cw - 4);
      const result = !vs && i === n - 1 && n > 2;
      const keys = result ? new Set(d.label.split(/\s+/).map(keyWord)) : keysOf(d);
      pen.rich(l, cx - (cw - 4) / 2, yy, keys, { align: 'middle', w: cw - 4 });
      yy += l.h;
    }
    maxH = Math.max(maxH, yy - y);
  });
  return y + maxH + 4;
}

/** Frase central dentro de uma nuvem (ou balão de fala), com aspas grandes. */
function pageQuote(pen, s, fr, x, y, w) {
  pen.on(fr.all || fr.main);
  const tl = layoutText(s.label || '', ST.pquote, w - 84);
  const bh = tl.h + 50;
  const bubble = style.page.bubble;
  const bx = x + 3, bw = w - 6, r = 16;
  const d = bubble
    ? `M${f(bx + r)} ${f(y)}H${f(bx + bw - r)}Q${f(bx + bw)} ${f(y)} ${f(bx + bw)} ${f(y + r)}V${f(y + bh - r)}Q${f(bx + bw)} ${f(y + bh)} ${f(bx + bw - r)} ${f(y + bh)}`
      + `H${f(bx + 78)}L${f(bx + 44)} ${f(y + bh + 20)}L${f(bx + 52)} ${f(y + bh)}H${f(bx + r)}Q${f(bx)} ${f(y + bh)} ${f(bx)} ${f(y + bh - r)}V${f(y + r)}Q${f(bx)} ${f(y)} ${f(bx + r)} ${f(y)}Z`
    : H.cloud(H.rng(`${s.id}/quote`), bx, y, bw, bh);
  pen.fill(d, { cls: bubble ? 'cfill bubble' : 'cfill splash', fade: true });
  pen.stroke(d, { sw: 2.6, dur: 0.5 });
  const qs = { f: BRUSH, wt: 400, size: 58, lh: 1 };
  pen.text(layoutText('\u201C', qs, 60), bx + 20, y + 6, { cls: 'pen' });
  const close = layoutText('\u201D', qs, 60);
  pen.text(close, bx + bw - 22 - close.w, y + bh - 44, { cls: 'pen' });
  pen.rich(tl, x + 42, y + 25, keysOf(s), { align: 'middle', w: w - 84 });
  if (s.mark) pen.mark(s.mark, bx + bw - 62, y - 8, 8, 30);
  pen.anchor(s.id, y + bh / 2);
  return pageList(pen, s, fr, x, y + bh + (bubble ? 30 : 14), w);
}

/**
 * Ilustração da ideia principal: desenhada pela IA para a página e ajustada conforme a
 * fala (até ela chegar, vale a figura da biblioteca). Embaixo, a mensagem central numa faixa.
 */
function pageHero(pen, s, fr, x, y, w) {
  const art = cleanScene(s.sart);
  const S = art ? Math.min(w - 20, 300) : 150;
  const cx = x + w / 2;
  pen.on(fr.all).fill(H.blob(pen.rand, cx + 4, y + S * 0.52, S * 0.54, S * 0.44, 0.2), { cls: 'cfill splash', fade: true });
  pen.on(fr.all || fr.main || fr.sart);
  if (art) pen.icon(s, cx - S / 2, y, S, { sw: 3, paths: art, fillFirst: true, dur: 0.3, old: fr.all ? null : fr.oldPaths });
  else pen.icon(s, cx - S / 2, y, S, { sw: 3.2 });
  pen.anchor(s.id, y + S / 2);
  y += S + 12;
  pen.on(fr.all || fr.main);
  if (s.label) {
    const tl = layoutText(s.label, ST.pquote, w - 56);
    const bh = tl.h + 24;
    pen.fill(rectPath(x + 12, y + 5, w - 16, bh), { cls: 'pfill', fade: true }); // sombra da faixa
    pen.fill(rectPath(x + 6, y, w - 16, bh), { cls: 'paperfill', fade: true });
    for (const side of H.wrect(pen.rand, x + 6, y, w - 16, bh, 3)) pen.stroke(side, { sw: 2.6, dur: 0.08 });
    pen.rich(tl, x + 26, y + 12, keysOf(s), { align: 'middle', w: w - 56 });
    y += bh + 20;
  }
  return pageList(pen, s, fr, x, y, w);
}

const PAGE = {
  list: (...a) => pageList(...a, 'list'),
  steps: (...a) => pageList(...a, 'steps'),
  check: (...a) => pageList(...a, 'check'),
  cross: (...a) => pageList(...a, 'cross'),
  formula: (...a) => pageFormula(...a, false),
  versus: (...a) => pageFormula(...a, true),
};
export const PAGE_KINDS = [...Object.keys(PAGE), 'hero'];

/** Uma seção da página organizada. Devolve a altura ocupada. */
function pageSection(pen, bg, s, fr) {
  const P = style.page;
  const pad = P.card ? 18 : 8;
  const x = pad, w = PAGE_W - 2 * pad;
  let y = pad;
  if (s.kind === 'quote' || s.kind === 'question') y = pageQuote(pen, s, fr, x, y, w);
  else if (s.kind === 'hero') y = pageHero(pen, s, fr, x, y, w);
  else {
    y = pageHead(pen, s, fr, x, y, w);
    const kind = PAGE[s.kind] ? s.kind : s.ordered ? 'steps' : 'list';
    y = PAGE[kind](pen, s, fr, x, y, w);
  }
  y += pad;
  if (P.card) {
    // Cartão: fundo bem claro na cor da seção e contorno a tinta, atrás do conteúdo.
    const d = H.wbox(H.rng(`card/${s.id}`), 3, 3, PAGE_W - 6, y - 4, 18);
    pen.node('path', { d, class: 'fl cardfill' }, bg);
    pen.on(fr.all).stroke(d, { parent: bg, sw: 2.3, dur: 0.6, at: 0 });
  }
  return y;
}

/** Título da página organizada: faixa centralizada no topo, com subtítulo. */
export function renderPageTitle(g, title, subtitle, maxW, animate = true) {
  g.replaceChildren();
  if (!title) return { w: 0, h: 0, dur: 0 };
  const P = style.page;
  tint(g, P.title === 'block' ? 'red' : 'yellow');
  const pen = new Pen(g, `ptitle/${title}`, animate);
  const tl = fit(title, ST.ptitle, maxW - 110);
  const sl = subtitle ? fit(subtitle, ST.sub, maxW - 110) : null;
  const inner = Math.max(tl.w, sl ? sl.w : 0);
  const boxed = P.title !== 'marker';
  const bw = inner + (boxed ? 96 : 40);
  const th = tl.h + 34;
  if (boxed) {
    pen.fill(rectPath(10, 10, bw - 10, th), { cls: P.title === 'block' ? 'shade' : 'pfill', fade: true });
    pen.fill(rectPath(0, 0, bw - 10, th), { cls: 'paperfill', fade: true });
    for (const side of H.wrect(pen.rand, 0, 0, bw - 10, th, 5)) pen.stroke(side, { sw: 3.6, dur: 0.14 });
    pen.text(tl, (bw - 10 - tl.w) / 2, 17, { align: 'middle', w: tl.w, bold: true, cls: 'b2' });
  } else {
    pen.text(tl, (bw - tl.w) / 2, 14, { align: 'middle', w: tl.w, bold: true, cls: 'b2', mark: true });
  }
  let h = th + (boxed ? 10 : 0);
  if (sl) {
    pen.text(sl, (bw - sl.w) / 2, h + 4, { align: 'middle', w: sl.w });
    h += sl.h + 8;
  }
  return { w: bw, h, dur: pen.t };
}

/** Faixa de conclusão, no pé da página. */
export function renderFooter(g, text, maxW, animate = true) {
  g.replaceChildren();
  if (!text) return { w: 0, h: 0, dur: 0 };
  tint(g, 'yellow');
  const pen = new Pen(g, `foot/${text}`, animate);
  const tl = fit(text, ST.foot, maxW - 120);
  const bw = tl.w + 110, bh = tl.h + 30;
  if (style.page.title === 'marker') {
    pen.text(tl, (bw - tl.w) / 2, 15, { align: 'middle', w: tl.w, bold: true, mark: true });
  } else {
    pen.fill(rectPath(8, 8, bw - 8, bh), { cls: 'cfill', fade: true });
    pen.fill(rectPath(0, 0, bw - 8, bh), { cls: 'paperfill', fade: true });
    for (const side of H.wrect(pen.rand, 0, 0, bw - 8, bh, 4)) pen.stroke(side, { sw: 3, dur: 0.12 });
    pen.text(tl, (bw - 8 - tl.w) / 2, 15, { align: 'middle', w: tl.w, bold: true });
  }
  return { w: bw, h: bh + 10, dur: pen.t };
}

const COMP = { scene: bodyScene, notes: bodyNotes, poster: bodyPoster, story: bodyStory };
const BODY = { idea: bodyIdea, quote: bodyQuote, question: bodyQuestion };
export const KIND_NAMES = [...Object.keys(BODY), ...PAGE_KINDS];

/**
 * (Re)desenha uma cena dentro de g.
 * fresh = { all, main, newDetails:Set } diz quais partes são novas e devem ser animadas.
 * Devolve { w, h, dur, hero }: tamanho ocupado, duração da animação (s) e o centro do
 * desenho principal (para onde as setas apontam), tudo em relação ao canto do grupo.
 */
export function renderScene(g, s, fresh, animate = true) {
  g.replaceChildren();
  tint(g, s.color);
  const body = document.createElementNS(NS, 'g');
  g.appendChild(body);
  const pen = new Pen(body, `${s.id}/${s.kind}`, animate);
  const fr = { all: false, main: false, newDetails: new Set(), ...fresh };
  if (style.page) {
    const bg = document.createElementNS(NS, 'g');
    g.insertBefore(bg, body);
    const h = Math.ceil(pageSection(pen, bg, s, fr));
    return { w: PAGE_W, h, dur: pen.t, hero: [PAGE_W / 2, h / 2], anchors: pen.anchors || {} };
  }
  const X = new Extent();
  const draw = s.kind === 'idea' || !BODY[s.kind] ? COMP[style.comp] || bodyIdea : BODY[s.kind];
  draw(pen, X, s, fr);
  const pad = 6;
  const ox = f(pad - X.x0), oy = f(pad - X.y0);
  body.setAttribute('transform', `translate(${ox} ${oy})`);
  return { w: Math.ceil(X.x1 - X.x0 + 2 * pad), h: Math.ceil(X.y1 - X.y0 + 2 * pad), dur: pen.t, hero: [ox, oy] };
}
