// Cenários de teste: falas que começam com uma ideia e depois mudam o sentido do que já
// foi desenhado. Cada cenário é falado pelo mesmo caminho do microfone e, no fim, confere
// se a folha ficou com as relações certas e com a ideia central em destaque.
//
// No console do navegador:
//   await sketchnote.cenario()                    // lista os cenários
//   await sketchnote.cenario('sintoma-e-causa')   // roda um (estilo 'info' por padrão)
//   await sketchnote.cenario('culpado-errado', { estilo: 'notes' })
//   await sketchnote.cenarios()                   // roda todos e devolve o placar

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

export const CENARIOS = {
  // O que parecia ser o assunto (cortar custos) era só o meio para outro (crescer no digital).
  'corte-vira-expansao': {
    falas: [
      'Vamos falar do plano para o ano que vem. A primeira coisa é cortar custos: vamos fechar duas lojas e reduzir o estoque.',
      'Também vamos renegociar o aluguel das lojas que ficam.',
      'Mas atenção, o objetivo não é economizar. Todo esse dinheiro vai financiar a abertura da loja online, que é a nossa grande aposta.',
      'Então o corte de custos é só o meio. O plano de verdade é crescer no digital.',
    ],
    checks: [
      ['ideia central passou a ser o digital', (v) => v.central(/online|digital/)],
      ['corte de custos ligado à loja online', (v) => v.liga(/cort|cust|fechar|estoque|aluguel|economi|dinheiro/, /online|digital/)],
      ['loja online aparece uma vez só', (v) => v.vezes(/loja online/) <= 2],
      ['fechar lojas continua na folha', (v) => v.tem(/fechar|duas lojas/)],
    ],
  },
  // O que parecia causa (preço) é descartado; a causa real encadeia os sintomas.
  'sintoma-e-causa': {
    falas: [
      'As vendas caíram trinta por cento neste trimestre. Os clientes estão reclamando do atendimento e a entrega está atrasando.',
      'A gente achava que o problema era o preço alto.',
      'Mas investigando, descobrimos que o preço não tem nada a ver. A causa de tudo é o sistema novo de estoque, que trava e atrasa as entregas.',
      'E o atraso na entrega é o que gera as reclamações e derruba as vendas.',
    ],
    checks: [
      ['preço alto riscado como causa', (v) => v.marca(/pre[çc]o/, 'strike') || !v.tem(/pre[çc]o/)],
      ['estoque aponta para o atraso da entrega', (v) => v.causa(/sistema|estoque/, /entrega|atras/)],
      ['atraso aponta para reclamações ou queda nas vendas', (v) => v.causa(/entrega|atras/, /reclama|vendas/)],
      ['causa real é a ideia central', (v) => v.central(/sistema|estoque/)],
      ['30% aparece', (v) => v.tem(/30|trinta/)],
    ],
  },
  // Uma comparação que recebe uma correção de número e termina em decisão.
  'duas-opcoes-decisao': {
    falas: [
      'Temos duas opções para hospedar o sistema: nuvem ou servidor próprio.',
      'A nuvem é mais barata e escala rápido. O servidor próprio dá mais controle, mas custa caro e demora seis meses.',
      'Aliás, corrigindo, o servidor próprio demora nove meses, não seis.',
      'Depois de discutir, a decisão é ir de nuvem. O servidor próprio está descartado.',
    ],
    checks: [
      ['prazo corrigido para nove meses', (v) => v.tem(/nove|9/) && !v.vivo(/seis meses|6 meses/)],
      ['o prazo antigo ficou riscado', (v) => v.corrigido(/nove|9/)],
      ['servidor próprio descartado', (v) => v.marca(/servidor/, 'strike')],
      ['nuvem é a decisão em destaque', (v) => v.central(/nuvem/) || v.marca(/nuvem/, 'check')],
    ],
  },
  // A ameaça do começo vira oportunidade: o medo inicial deixa de valer.
  'ameaca-vira-oportunidade': {
    falas: [
      'Muita gente tem medo de que a inteligência artificial tire empregos no nosso time de atendimento.',
      'O risco é perder quarenta vagas.',
      'Só que o piloto mostrou o contrário. Com a inteligência artificial respondendo as dúvidas simples, o time passou a cuidar dos casos difíceis, e a satisfação do cliente subiu.',
      'Ninguém foi demitido. Na verdade abrimos dez vagas novas. Então a inteligência artificial é uma oportunidade para o time, não uma ameaça.',
    ],
    checks: [
      ['perda de 40 vagas deixou de valer', (v) => v.marca(/40|quarenta/, 'strike') || v.corrigido(/dez|10/) || !v.tem(/40|quarenta/)],
      ['dez vagas novas aparecem', (v) => v.tem(/dez|10/)],
      ['ideia central é a oportunidade', (v) => v.central(/oportunidade/)],
      ['título não fala mais só de ameaça', (v) => !/medo|amea[çc]a|risco/i.test(v.titulo) || /oportunidade/i.test(v.titulo)],
    ],
  },
  // O culpado apontado no começo é inocentado e a decisão tomada é desfeita.
  'culpado-errado': {
    falas: [
      'O projeto atrasou dois meses. O motivo foi o fornecedor, que entregou as peças fora do prazo.',
      'Por isso vamos trocar de fornecedor.',
      'Espera, revendo os registros, o fornecedor entregou no prazo. Quem atrasou fomos nós, que mudamos o projeto três vezes.',
      'Então não vamos trocar de fornecedor. A lição é congelar o escopo antes de começar.',
    ],
    checks: [
      ['trocar de fornecedor foi desfeito', (v) => v.marca(/trocar/, 'strike') || !v.tem(/trocar/)],
      ['culpa do fornecedor não vale mais', (v) => !v.vivo(/fornecedor.*(fora|atras)|(fora|atras).*fornecedor/)],
      ['mudanças no projeto aparecem como causa', (v) => v.tem(/mud(amos|an[çc]as?)|tr[êe]s vezes|3 vezes/)],
      ['lição em destaque: congelar o escopo', (v) => v.central(/escopo/)],
      ['fornecedor não aparece mais ligado ao atraso', (v) => !v.links.some((l) => /fornecedor/i.test(l.de) && /atras/i.test(l.para))],
    ],
  },
};

/** Fotografia da folha em formato fácil de conferir. */
export function vista(board) {
  const m = board.model;
  const els = [];
  for (const id of m.order) {
    const s = m.scenes.get(id);
    els.push({ id: s.id, tipo: s.kind, texto: `${s.label || ''} ${s.value || ''}`.trim(), mark: s.mark || '', was: s.was || '', sec: s.id });
    for (const d of s.details) {
      els.push({ id: d.id, tipo: 'item', texto: `${d.label || ''} ${d.value || ''}`.trim(), mark: d.mark || '', was: d.was || '', sec: s.id });
    }
  }
  const by = new Map(els.map((e) => [e.id, e]));
  // Para uma ligação vale o texto do elemento e o da seção em que ele está; quando a
  // ligação chega numa cena inteira (composição livre), vale também o que está dentro dela.
  const around = (id) => {
    const e = by.get(id);
    if (!e) return '';
    const inside = e.tipo === 'item' ? [] : els.filter((x) => x.sec === id).map((x) => x.texto);
    return [e.texto, by.get(e.sec)?.texto || '', ...inside].join(' | ');
  };
  const i = (re) => new RegExp(re.source, 'i'); // as conferências não dependem de maiúsculas
  const hit = (re) => els.filter((e) => i(re).test(e.texto));
  return {
    titulo: m.title || '',
    rodape: m.footer || '',
    els,
    links: m.links.map((l) => ({ ...l, de: by.get(l.from)?.texto || '', para: by.get(l.to)?.texto || '' })),
    tem: (re) => hit(re).length > 0,
    /** Existe e não está riscado. */
    vivo: (re) => hit(re).some((e) => e.mark !== 'strike'),
    vezes: (re) => hit(re).length,
    marca: (re, mark) => hit(re).some((e) => e.mark === mark),
    corrigido: (re) => hit(re).some((e) => e.was),
    liga: (a, b) => m.links.some((l) => (i(a).test(around(l.from)) && i(b).test(around(l.to))) || (i(b).test(around(l.from)) && i(a).test(around(l.to)))),
    causa: (a, b) => m.links.some((l) => (l.rel === 'cause' || l.rel === 'to')
      && i(a).test(by.get(l.from)?.texto || '') && i(b).test(by.get(l.to)?.texto || '')),
    /** A ideia aparece onde a folha põe o que é central: título, ilustração, conclusão, frase ou estrela. */
    central: (re) => i(re).test(m.title || '') || i(re).test(m.footer || '')
      || els.some((e) => i(re).test(e.texto) && (e.tipo === 'hero' || e.tipo === 'quote' || e.mark === 'star')),
  };
}

/** Texto curto com tudo o que ficou na folha, para ler o resultado de um cenário. */
function resumo(v) {
  const lines = [`TÍTULO: ${v.titulo}`];
  for (const e of v.els) {
    const extra = `${e.mark ? ` <${e.mark}>` : ''}${e.was ? ` (antes: ${e.was})` : ''}`;
    lines.push(e.tipo === 'item' ? `   - ${e.id} ${e.texto}${extra}` : `[${e.tipo}] ${e.id} ${e.texto}${extra}`);
  }
  for (const l of v.links) lines.push(`LIGA: "${l.de}" ${l.rel === 'versus' ? '<->' : l.rel === 'same' ? '---' : '-->'} "${l.para}"${l.label ? ` (${l.label})` : ''}`);
  if (v.rodape) lines.push(`CONCLUSÃO: ${v.rodape}`);
  return lines.join('\n');
}

export async function rodar(sk, id, { estilo = 'info', ms = 150 } = {}) {
  if (!id) return Object.keys(CENARIOS);
  const c = CENARIOS[id];
  if (!c) throw new Error(`cenário desconhecido: ${id}`);
  const { board, state } = sk;
  board.clear();
  board.setStyle(estilo);
  const sel = document.getElementById('art');
  if (sel) sel.value = estilo;
  document.body.dataset.art = board.skin;
  state.context = '';
  state.carry = '';
  sk.reads.length = 0;
  state.reviewed = 0;
  let worst = 0;
  for (const fala of c.falas) {
    await sk.speak(fala, ms);
    await sleep(900);
    worst = Math.max(worst, state.lag);
  }
  // Espera a IA responder o último trecho e a mão terminar de desenhar.
  // (inclui a revisão em segundo plano, que acerta relações e ideia central)
  await sleep(900);
  for (let i = 0; i < 240 && (state.thinking || state.buffer || state.reviewing || state.reviewDue || board.running); i++) await sleep(250);
  await sleep(400);
  const v = vista(board);
  const checks = c.checks.map(([nome, fn]) => {
    let ok = false;
    try { ok = Boolean(fn(v)); } catch { ok = false; }
    return { nome, ok };
  });
  return {
    id, estilo,
    passou: checks.filter((k) => k.ok).length,
    total: checks.length,
    checks,
    atraso: Math.round(worst * 10) / 10,
    revisoes: state.reviewed,
    leituras: sk.reads.map((r) => `${r.review ? 'REV ' : ''}${r.does}${r.on ? `:${r.on}` : ''} ${r.note}`),
    folha: resumo(v),
  };
}

export async function rodarTodos(sk, opts) {
  const out = [];
  for (const id of Object.keys(CENARIOS)) out.push(await rodar(sk, id, opts));
  return out;
}
