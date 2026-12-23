import assert from 'node:assert/strict';
import test from 'node:test';
import { setImmediate as turn } from 'node:timers/promises';
import { localSketch } from '../public/js/local.js';

// O módulo mede fontes no canvas. Aqui exercitamos o estado da folha, sem pintura.
globalThis.document = { createElement: () => ({ getContext: () => ({}) }) };
const { Board } = await import('../public/js/board.js');
const { options } = await import('../public/js/blocks.js');
delete globalThis.document;

function boardWith(style = 'marker') {
  return Object.assign(Object.create(Board.prototype), {
    style,
    revision: 0,
    model: { title: '', subtitle: '', footer: '', scenes: new Map(), order: [], links: [] },
    q: [],
    artQueue: new Map(),
    artBusy: 0,
    sceneBusy: new Set(),
    drawn: new Set(),
    ns: 0,
    nd: 0,
    save() {},
    _run() {},
  });
}

const apply = (board, ...ops) => board.enqueue({ ops });

test('a continuação conserva a negação original e acrescenta o fato novo', () => {
  const board = boardWith();
  apply(board, { op: 'scene', id: 's1', label: 'Apoio, não método', icon: 'person' });
  apply(board, { op: 'update', id: 's1', label: 'Apoio em nova experiência' });
  apply(board, { op: 'detail', of: 's1', label: 'Iniciar um projeto', icon: 'document' });
  const [scene] = board.getState().scenes;
  assert.equal(scene.label, 'Apoio em nova experiência');
  assert.deepEqual(scene.details.map(({ label }) => label), ['Apoio, não método', 'Iniciar um projeto']);
  assert.equal(scene.details[0].fact, true);
});

test('uma correção explícita substitui a afirmação e mantém o valor anterior riscado', () => {
  const board = boardWith();
  apply(board, { op: 'scene', id: 's1', label: 'Prazo de entrega', icon: 'clock' });
  apply(board, { op: 'detail', of: 's1', label: 'Prazo', value: '3 dias', fact: true });
  const detail = board.model.scenes.get('s1').details[0];
  apply(board, { op: 'update', id: detail.id, label: 'Novo processo', value: '5 dias' });
  assert.equal(detail.label, 'Prazo');
  assert.equal(detail.value, '3 dias');
  apply(board, { op: 'update', id: detail.id, value: '5 dias', fix: true });
  assert.equal(detail.value, '5 dias');
  assert.equal(detail.was, '3 dias');
});

test('lotação e agrupamento preservam os detalhes factuais', () => {
  const board = boardWith();
  apply(board, { op: 'scene', id: 's1', label: 'Atendimento' });
  apply(board, { op: 'scene', id: 's2', label: 'Piloto não foi aprovado' });
  for (let i = 1; i <= 8; i++) apply(board, { op: 'detail', of: 's1', label: 'Teste ' + i, fact: true });
  apply(board, { op: 'detail', of: 's1', label: 'Anexo geral' });
  apply(board, { op: 'merge', ids: ['s1', 's2'] });
  const [scene] = board.getState().scenes;
  assert.equal(scene.details.length, 9);
  assert.ok(scene.details.some(({ label }) => label === 'Piloto não foi aprovado'));
  assert.ok(!scene.details.some(({ label }) => label === 'Anexo geral'));
});

test('uma nota factual só é removida quando a operação declara correção', () => {
  const board = boardWith('info');
  apply(board, { op: 'section', id: 's1', label: 'Projeto' });
  apply(board, { op: 'item', of: 's1', label: 'A equipe decidiu continuar', fact: true });
  const [{ items: [{ id }] }] = board.getState().sections;
  apply(board, { op: 'remove', id });
  assert.equal(board.getState().sections[0].items.length, 1);
  apply(board, { op: 'remove', id, fix: true });
  assert.equal(board.getState().sections[0].items.length, 0);
});

test('o quadro narrativo conserva a frase factual que recebeu um complemento', () => {
  const board = boardWith('story');
  apply(board, { op: 'scene', id: 's1', label: 'O piloto não foi aprovado' });
  apply(board, { op: 'update', id: 's1', label: 'A equipe agendou novo teste' });
  const [{ text, fact }] = board.getState().beats;
  assert.match(text, /não foi aprovado/);
  assert.match(text, /agendou novo teste/);
  assert.equal(fact, true);
});

test('o fato referencia o trecho confirmado e conserva a origem anterior numa correção', () => {
  const board = boardWith('info');
  board.enqueue({ ops: [{ op: 'section', id: 's1', label: 'Prazo', value: '5 dias', fact: true, sources: ['inventado'] }] },
    null, [{ id: 'fala-1', text: 'O prazo ficou em cinco dias.' }]);
  board.enqueue({ ops: [{ op: 'update', id: 's1', value: '7 dias', fix: true, sources: ['fala-2'] }] },
    null, [{ id: 'fala-2', text: 'Corrigindo, o prazo ficou em sete dias.' }]);
  const [fact] = board.factSources();
  assert.equal(fact.value, '7 dias');
  assert.deepEqual(fact.sources.map(s => s.id), ['fala-2']);
  assert.equal(fact.previousValue, '5 dias');
  assert.deepEqual(fact.previousSources.map(s => s.id), ['fala-1']);
});

test('uma relação causal tem extremos válidos e só muda de direção em correção explícita', () => {
  const board = boardWith();
  apply(board, { op: 'scene', id: 's1', label: 'Bloqueio no estoque' }, { op: 'scene', id: 's2', label: 'Entrega atrasada' });
  apply(board, { op: 'link', from: 's1', to: 'sumiu', rel: 'cause' }, { op: 'link', from: 's1', to: 's1', rel: 'cause' });
  assert.deepEqual(board.getState().links, []);
  board.enqueue({ ops: [{ op: 'link', from: 's1', to: 's2', rel: 'cause' }] }, null,
    [{ id: 'fala-1', text: 'O bloqueio no estoque provocou o atraso.' }]);
  apply(board, { op: 'link', from: 's2', to: 's1', rel: 'cause' });
  assert.equal(board.getState().links[0].from, 's1');
  assert.deepEqual(board.factSources().find(fact => fact.relation === 'cause').sources.map(s => s.id), ['fala-1']);
  apply(board, { op: 'link', from: 's2', to: 's1', rel: 'cause', fix: true });
  assert.equal(board.getState().links[0].from, 's2');
});

test('modo local desenha nos formatos Info e História', () => {
  const page = boardWith('info');
  page.enqueue(localSketch('A equipe conferiu os dados.', page.getState()));
  page.enqueue(localSketch('O prazo não passou de 7 dias.', page.getState()));
  assert.equal(page.getState().sections[0].items[0].label, 'O prazo não passou de 7 dias.');
  const story = boardWith('story');
  story.enqueue(localSketch('O projeto não foi cancelado.', story.getState()));
  story.enqueue(localSketch('A equipe começou outra etapa.', story.getState()));
  assert.deepEqual(story.getState().beats.map(beat => beat.text),
    ['O projeto não foi cancelado.', 'A equipe começou outra etapa.']);
});

test('a ilustração individual na fila redesenha os dados atuais da cena', async (t) => {
  const board = boardWith();
  apply(board, { op: 'scene', id: 's1', label: 'Prazo de cinco dias', details: [{ label: 'Documento do contrato' }] });
  const scene = board.model.scenes.get('s1');
  const [item] = scene.details;
  const art = options.art;
  t.after(() => { options.art = art; });
  options.art = true;
  board.q = [];
  board.artist = async () => ['M0 0 L10 10'];
  board._upsert = ({ label }) => label;
  item.artFor = board._thing(item, scene);
  board.artQueue.set(item, { scene, item, thing: item.artFor });
  board._pumpArt();
  await turn();
  const [render] = board.q;
  scene.label = 'Prazo de sete dias';
  assert.equal(render(), 'Prazo de sete dias');
});

test('uma cena usa a legenda atual e ignora uma figura que perdeu a descrição de origem', async () => {
  const board = boardWith('info');
  apply(board, { op: 'section', id: 's1', kind: 'hero', label: 'Plano inicial', pic: 'Lista de pedidos' });
  const scene = board.model.scenes.get('s1');
  board.q = [];
  board._upsert = ({ label }) => label;
  const requests = [];
  board.artist = (description) => new Promise((resolve) => requests.push({ description, resolve }));
  board._askScenes();
  requests[0].resolve(['M0 0 L10 10', 'M10 10 L15 5']);
  await turn();
  const renderFirst = board.q.shift();
  scene.label = 'Plano revisado';
  assert.equal(renderFirst(), 'Plano revisado');

  scene.pic = 'Pedidos revisados';
  board._askScenes();
  scene.pic = 'Pedidos aprovados';
  requests[1].resolve(['M0 0 L20 20', 'M20 20 L15 5']);
  await turn();
  assert.equal(board.q.length, 0);
  assert.equal(scene.sartShows, 'Lista de pedidos');
  assert.equal(requests[2].description, 'Pedidos aprovados');
});
