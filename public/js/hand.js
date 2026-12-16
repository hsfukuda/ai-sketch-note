// Geometria "desenhada à mão": todo traço leva um leve tremor, sempre a partir
// de um gerador com semente, para que um mesmo bloco não mude de forma ao ser redesenhado.

export function hash(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function rng(seed) {
  let a = typeof seed === 'string' ? hash(seed) : seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const jit = (rand, amp) => (rand() * 2 - 1) * amp;
const f = (n) => Math.round(n * 10) / 10;

/** Curva suave passando pelos pontos (Catmull-Rom convertida em Béziers). */
export function spline(pts, closed = false, cont = false) {
  const n = pts.length;
  if (n < 2) return '';
  const at = (i) => (closed ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `${cont ? 'L' : 'M'}${f(pts[0][0])} ${f(pts[0][1])}`;
  const segs = closed ? n : n - 1;
  for (let i = 0; i < segs; i++) {
    const p0 = at(i - 1), p1 = at(i), p2 = at(i + 1), p3 = at(i + 2);
    d += ` C${f(p1[0] + (p2[0] - p0[0]) / 6)} ${f(p1[1] + (p2[1] - p0[1]) / 6)} ${f(p2[0] - (p3[0] - p1[0]) / 6)} ${f(p2[1] - (p3[1] - p1[1]) / 6)} ${f(p2[0])} ${f(p2[1])}`;
  }
  return closed ? `${d}Z` : d;
}

export function wline(rand, x1, y1, x2, y2, wob = 1.5) {
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const n = Math.max(2, Math.round(len / 70));
  const nx = -(y2 - y1) / len, ny = (x2 - x1) / len;
  const bow = jit(rand, Math.min(4, len * 0.018));
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const off = Math.sin(Math.PI * t) * bow + jit(rand, i === 0 || i === n ? wob * 0.5 : wob);
    pts.push([x1 + (x2 - x1) * t + nx * off, y1 + (y2 - y1) * t + ny * off]);
  }
  return spline(pts);
}

/** Retângulo de quatro traços (um por lado) que passam um pouco dos cantos. */
export function wrect(rand, x, y, w, h, over = 4) {
  const o = () => rand() * over;
  const k = () => jit(rand, 1.4);
  return [
    wline(rand, x - o(), y + k(), x + w + o(), y + k()),
    wline(rand, x + w + k(), y - o(), x + w + k(), y + h + o()),
    wline(rand, x + w + o(), y + h + k(), x - o(), y + h + k()),
    wline(rand, x + k(), y + h + o(), x + k(), y - o()),
  ];
}

/** Caixa fechada (para preencher), com cantos suaves e lados levemente tortos. */
export function wbox(rand, x, y, w, h, r = 7) {
  const k = (a = 2.2) => jit(rand, a);
  const x0 = x + k(), y0 = y + k(), x1 = x + w + k(), y1 = y + k();
  const x2 = x + w + k(), y2 = y + h + k(), x3 = x + k(), y3 = y + h + k();
  return `M${f(x0 + r)} ${f(y0)} Q${f((x0 + x1) / 2)} ${f(y0 + k(3))} ${f(x1 - r)} ${f(y1)} Q${f(x1)} ${f(y1)} ${f(x1)} ${f(y1 + r)}`
    + ` Q${f(x1 + k(3))} ${f((y1 + y2) / 2)} ${f(x2)} ${f(y2 - r)} Q${f(x2)} ${f(y2)} ${f(x2 - r)} ${f(y2)}`
    + ` Q${f((x2 + x3) / 2)} ${f(y2 + k(3))} ${f(x3 + r)} ${f(y3)} Q${f(x3)} ${f(y3)} ${f(x3)} ${f(y3 - r)}`
    + ` Q${f(x3 + k(3))} ${f((y0 + y3) / 2)} ${f(x0)} ${f(y0 + r)} Q${f(x0)} ${f(y0)} ${f(x0 + r)} ${f(y0)}Z`;
}

/** Círculo/elipse de uma volta e um pouco, como quem fecha o traço por cima. */
export function wellipse(rand, cx, cy, rx, ry, over = 0.1) {
  const n = 10;
  const a0 = rand() * Math.PI * 2;
  const total = Math.PI * 2 * (1 + over);
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const a = a0 + (total * i) / n;
    const k = 1 + jit(rand, 0.03) + (i / n) * 0.035;
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return spline(pts);
}

/** Mancha orgânica (as nuvens de cor atrás dos desenhos). */
export function blob(rand, cx, cy, rx, ry, irr = 0.16) {
  const n = 8;
  const a0 = rand() * Math.PI * 2;
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (Math.PI * 2 * i) / n;
    const k = 1 + jit(rand, irr);
    pts.push([cx + Math.cos(a) * rx * k, cy + Math.sin(a) * ry * k]);
  }
  return spline(pts, true);
}

export function cloud(rand, x, y, w, h) {
  const cx = x + w / 2, cy = y + h / 2;
  const n = Math.max(7, Math.round((w + h) / 52));
  const a0 = -Math.PI / 2 + jit(rand, 0.2);
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = a0 + (Math.PI * 2 * (i + jit(rand, 0.16))) / n;
    pts.push([cx + (Math.cos(a) * w) / 2, cy + (Math.sin(a) * h) / 2]);
  }
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const p = pts[i], q = pts[(i + 1) % n];
    const r = Math.hypot(q[0] - p[0], q[1] - p[1]) * (0.56 + rand() * 0.1);
    d += ` A${f(r)} ${f(r)} 0 0 1 ${f(q[0])} ${f(q[1])}`;
  }
  return `${d}Z`;
}

/** Raminho que liga o desenho principal a um detalhe logo abaixo. */
export function branch(rand, x1, y1, x2, y2) {
  const dy = y2 - y1;
  return `M${f(x1 + jit(rand, 1))} ${f(y1)} C${f(x1 + jit(rand, 2))} ${f(y1 + dy * 0.65)} ${f(x2 + jit(rand, 2))} ${f(y1 + dy * 0.3)} ${f(x2)} ${f(y2)}`;
}

const quad = (x1, y1, mx, my, x2, y2, t) => [
  (1 - t) * (1 - t) * x1 + 2 * (1 - t) * t * mx + t * t * x2,
  (1 - t) * (1 - t) * y1 + 2 * (1 - t) * t * my + t * t * y2,
];

/** Pontos ao longo de uma seta curva (para testar se ela atravessa um bloco). */
export function arrowPoints(x1, y1, x2, y2, bend, n = 9) {
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
  const pts = [];
  for (let i = 0; i <= n; i++) pts.push(quad(x1, y1, mx, my, x2, y2, i / n));
  return pts;
}

export function arrow(rand, x1, y1, x2, y2, bend = 0.18, head = 13) {
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
  const n = 6;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const p = quad(x1, y1, mx, my, x2, y2, i / n);
    const w = i === 0 || i === n ? 0 : 1.6;
    pts.push([p[0] + jit(rand, w), p[1] + jit(rand, w)]);
  }
  const a = Math.atan2(y2 - my, x2 - mx);
  const s = 0.48;
  return {
    shaft: spline(pts),
    head: `M${f(x2 - Math.cos(a - s) * head)} ${f(y2 - Math.sin(a - s) * head)} L${f(x2)} ${f(y2)} L${f(x2 - Math.cos(a + s) * head)} ${f(y2 - Math.sin(a + s) * head)}`,
    mid: quad(x1, y1, mx, my, x2, y2, 0.5),
  };
}

/** Faixa de pincel preta do título: bordas onduladas e pontas inclinadas. */
export function ribbon(rand, x, y, w, h) {
  const n = 5;
  const top = [], bottom = [];
  const amp = Math.min(5, h * 0.07);
  const ph = rand() * Math.PI;
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const wave = Math.sin(ph + t * Math.PI * 1.6) * amp;
    top.push([x + w * t + (i === 0 ? -6 : i === n ? 10 : 0), y + wave + jit(rand, 1.2)]);
    bottom.push([x + w * (1 - t) + (i === 0 ? 4 : i === n ? -12 : 0), y + h + Math.sin(ph + (1 - t) * Math.PI * 1.6) * amp + jit(rand, 1.2)]);
  }
  return `${spline(top)} ${spline(bottom, false, true)}Z`;
}

/**
 * Ligação entre dois desenhos na linha contínua: o traço vai de um ao outro e dá uma
 * laçada no caminho. Devolve como arrow(), com "mid" fora da laçada (para a palavra).
 */
export function curl(rand, x1, y1, x2, y2, bend = 0.18, head = 10, r = 12) {
  const mx = (x1 + x2) / 2 - (y2 - y1) * bend, my = (y1 + y2) / 2 + (x2 - x1) * bend;
  const len = Math.hypot(x2 - x1, y2 - y1) || 1;
  const ux = (x2 - x1) / len, uy = (y2 - y1) / len;
  const side = bend > 0 ? 1 : -1;
  const win = Math.min(0.3, 62 / len); // trecho do caminho ocupado pela laçada
  const n = 30;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = quad(x1, y1, mx, my, x2, y2, t);
    if (len > 70 && t > 0.5 - win / 2 && t < 0.5 + win / 2) {
      const a = ((t - (0.5 - win / 2)) / win) * Math.PI * 2;
      const along = -Math.sin(a) * r * 1.5, out = (1 - Math.cos(a)) * r * side;
      p[0] += ux * along - uy * out;
      p[1] += uy * along + ux * out;
    }
    const w = i === 0 || i === n ? 0 : 1;
    pts.push([p[0] + jit(rand, w), p[1] + jit(rand, w)]);
  }
  const a = Math.atan2(y2 - my, x2 - mx);
  const s = 0.48;
  return {
    shaft: spline(pts),
    head: `M${f(x2 - Math.cos(a - s) * head)} ${f(y2 - Math.sin(a - s) * head)} L${f(x2)} ${f(y2)} L${f(x2 - Math.cos(a + s) * head)} ${f(y2 - Math.sin(a + s) * head)}`,
    mid: quad(x1, y1, mx, my, x2, y2, 0.2),
  };
}

// ------------------------------------------------------------------- tremor
// O tremor de mão do traço era um filtro do SVG (ruído + deslocamento), recalculado a cada
// pintura de cada desenho: com a folha cheia, isso é o que mais pesava. Aqui o mesmo tremor
// é aplicado UMA vez, direto nos pontos do traço; depois disso o desenho é um vetor comum.
const wobCache = new Map();

/** Desloca de leve os pontos de um caminho SVG (comandos M L H V C Q A Z, absolutos ou relativos). */
export function wobble(d, amp = 1.3, seed = 7) {
  if (!amp || typeof d !== 'string') return d;
  const key = `${amp}/${seed}/${d}`;
  const hit = wobCache.get(key);
  if (hit) return hit;
  const tok = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) || [];
  const dx = (x, y) => amp * 0.5 * (Math.sin(x * 0.083 + y * 0.047 + seed) + Math.sin(y * 0.121 - x * 0.039 + seed * 1.7));
  const dy = (x, y) => amp * 0.5 * (Math.sin(y * 0.079 + x * 0.051 + seed * 2.3) + Math.sin(x * 0.117 - y * 0.043 + seed * 0.6));
  const r1 = (n) => Math.round(n * 10) / 10;
  const P = (x, y) => `${r1(x + dx(x, y))} ${r1(y + dy(x, y))}`;
  let out = '', i = 0, cx = 0, cy = 0, sx = 0, sy = 0, cmd = '', bad = false;
  const num = () => { const n = Number(tok[i++]); if (!Number.isFinite(n)) bad = true; return n; };
  while (i < tok.length && !bad) {
    if (/[a-zA-Z]/.test(tok[i])) cmd = tok[i++];
    const C = cmd.toUpperCase();
    const rel = cmd !== C;
    const ox = rel ? cx : 0, oy = rel ? cy : 0;
    if (C === 'Z') {
      out += 'Z'; cx = sx; cy = sy;
      if (i < tok.length && !/[a-zA-Z]/.test(tok[i])) bad = true;
    } else if (C === 'M') {
      const x = ox + num(), y = oy + num();
      out += `M${P(x, y)}`; cx = sx = x; cy = sy = y;
      cmd = rel ? 'l' : 'L';
    } else if (C === 'L' || C === 'H' || C === 'V') {
      let x = cx, y = cy;
      if (C === 'L') { x = ox + num(); y = oy + num(); } else if (C === 'H') x = ox + num(); else y = oy + num();
      // Reta comprida é partida em pedaços, para também tremer no meio.
      const n = Math.max(1, Math.round(Math.hypot(x - cx, y - cy) / 16));
      for (let k = 1; k <= n; k++) out += `L${P(cx + ((x - cx) * k) / n, cy + ((y - cy) * k) / n)}`;
      cx = x; cy = y;
    } else if (C === 'C' || C === 'Q') {
      const pts = [];
      for (let k = 0; k < (C === 'C' ? 3 : 2); k++) pts.push([ox + num(), oy + num()]);
      out += C + pts.map((p) => P(p[0], p[1])).join(' ');
      [cx, cy] = pts[pts.length - 1];
    } else if (C === 'A') {
      const a = [num(), num(), num(), num(), num()];
      const x = ox + num(), y = oy + num();
      out += `A${a.join(' ')} ${P(x, y)}`;
      cx = x; cy = y;
    } else bad = true;
  }
  const res = bad ? d : out; // caminho que não foi entendido fica como estava
  if (wobCache.size > 4000) wobCache.clear();
  wobCache.set(key, res);
  return res;
}
