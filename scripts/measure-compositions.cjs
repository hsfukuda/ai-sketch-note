// Playwright CLI run-code. Usa o renderizador real com fatos controlados para leitura às cegas.
async (page) => {
  const { output } = await (await page.request.get('http://127.0.0.1:43030/cases')).json();
  await page.goto('http://127.0.0.1:43031/');
  await page.waitForFunction(() => Boolean(window.sketchnote));
  const cards = [
    { id: 'processo', style: 'info', title: 'Liberação de pedidos',
      node: { op: 'section', label: 'Preparar os pedidos', color: 'blue', items: [
        { label: 'Conferir as notas', icon: 'document' }, { label: 'Separar os lotes', icon: 'box' }, { label: 'Avisar os clientes', icon: 'phone' }] },
      simple: { kind: 'list' }, visual: { kind: 'steps' } },
    { id: 'comparacao', style: 'info', title: 'Opções de entrega',
      node: { op: 'section', label: 'Escolher a rota', color: 'green', items: [
        { label: 'Entrega direta', icon: 'rocket', value: '2 dias' }, { label: 'Entrega agendada', icon: 'clock', value: '4 dias' }] },
      simple: { kind: 'list' }, visual: { kind: 'versus' } },
    { id: 'metrica', style: 'marker', title: 'Indicador de atendimento',
      node: { op: 'scene', label: 'Entregas no prazo', color: 'green', value: '80%', details: [
        { label: '10 pedidos no total', icon: 'document', fact: true }] },
      simple: { icon: 'chart' }, visual: { icon: 'pie' } },
  ];
  for (const card of cards) {
    for (const key of ['simple', 'visual']) {
      await page.evaluate(({ style, title, node }) => {
        const board = window.sketchnote.board;
        board.clear();
        board.artist = null;
        board.setStyle(style);
        board.setArt(false);
        board.enqueue({ title, ops: [node] });
      }, { style: card.style, title: card.title, node: { ...card.node, ...card[key] } });
      await page.waitForFunction(() => window.sketchnote.board.model.scenes.size === 1 && !window.sketchnote.board.running);
      await page.locator('#stage').screenshot({ path: output + '/composicoes/' + card.id + '-' + key + '.png', animations: 'disabled' });
    }
  }
  return { comparisons: cards.map(c => c.id), variants: ['simple', 'visual'] };
}
