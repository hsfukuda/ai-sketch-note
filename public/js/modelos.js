// Conjunto de aprendizado: o que foi observado nos sketchnotes de referência (resumos
// visuais de livros, em página única) e como cada observação vira regra no aplicativo.
// Nada das referências é copiado: daqui saem só a gramática da página (que blocos existem
// e como se organizam) e os parâmetros de cada estilo.
//
// Este arquivo é só dados. Ele alimenta os dois lados:
//   - o navegador (blocks.js) monta os estilos de página a partir de MODELOS
//   - o servidor (server.mjs) usa BLOCOS, REGRAS e EXEMPLO para ensinar a IA a organizar
//     a fala em seções, e "prefere" para puxar a página para o jeito de cada modelo

/** O que todas as referências têm em comum, e onde isso está implementado. */
export const REGRAS = [
  { aprendido: 'O título é uma faixa grande no topo, centralizada, com subtítulo pequeno embaixo.', regra: 'título e subtítulo da página (board.js: _title)' },
  { aprendido: 'A página é dividida em seções alinhadas em colunas; cada seção tem um nome curto e um bloco de conteúdo.', regra: 'seções em colunas de largura fixa (board.js: _placePage)' },
  { aprendido: 'Cada linha de uma seção é um desenho pequeno à esquerda e uma frase curta à direita.', regra: 'bloco "list" (blocks.js: pageList)' },
  { aprendido: 'Em cada frase, uma ou duas palavras são destacadas (marca-texto, cor ou letra maior).', regra: 'campo "key" de cada item (blocks.js: Pen.rich)' },
  { aprendido: 'Sequências viram círculos numerados ligados por setas.', regra: 'bloco "steps"' },
  { aprendido: 'Lições, benefícios e ações viram caixas marcadas com ✓; problemas e inimigos, com ✗.', regra: 'blocos "check" e "cross"' },
  { aprendido: 'Uma ideia composta vira fórmula: desenho + desenho + desenho = resultado.', regra: 'bloco "formula"' },
  { aprendido: 'Dois lados em contraste ficam lado a lado com "vs" no meio.', regra: 'bloco "versus"' },
  { aprendido: 'A frase central fica dentro de uma nuvem ou balão, com aspas grandes.', regra: 'bloco "quote"' },
  { aprendido: 'Uma ilustração maior, no meio da página, mostra a ideia principal e amarra o todo.', regra: 'bloco "hero", desenhado pela IA e ajustado conforme a fala' },
  { aprendido: 'A página fecha com uma faixa de conclusão, de uma linha.', regra: 'rodapé da página (board.js: _footer)' },
  { aprendido: 'Poucas cores, com função: cada seção tem a sua e ela se repete no destaque, no número e no traço.', regra: 'campo "color" da seção' },
];

/** Blocos que uma seção pode ser (campo "kind"), como a IA os recebe. */
export const BLOCOS = {
  list: 'the default: rows of a small drawing plus a short phrase. For facts, causes, examples, characteristics, people.',
  steps: 'a numbered sequence joined by arrows. For processes, methods, plans, "first... then...".',
  check: 'a checklist with ticks. For lessons, benefits, results, tips, things to do.',
  cross: 'a list with crosses. For problems, enemies, mistakes, things to avoid.',
  formula: 'two to four drawings in a row joined by + and =, the last one being the result. For "A plus B gives C".',
  versus: 'two items side by side with "vs" between them. For a contrast: before/after, two options, two kinds.',
  quote: 'one sentence inside a cloud with quotation marks. "label" is the sentence itself (at most 12 words) in the speaker\'s words. For the motto, the central claim, a stressed sentence.',
  hero: 'the big illustration of the page, drawn for the main idea. "label" is the central message (at most 8 words) and "pic" describes the picture. Exactly one per page.',
};

/** Modelos de página aprendidos: de onde vêm, o que os distingue e seus parâmetros. */
export const MODELOS = {
  info: {
    name: 'Organized infographic',
    origem: 'resumo de livro em infográfico de traço fino: ideia central, estrutura em passos, quem ganha, veredito',
    aprendido: [
      'Fundo branco, traço preto fino e regular, quase técnico.',
      'Nome da seção em letra de forma espaçada, sublinhado na cor da seção, com um tracejado que segue até a borda.',
      'Destaque com marca-texto claro atrás de uma ou duas palavras.',
      'Título dentro de uma faixa retangular com sombra colorida.',
      'Seções soltas, sem moldura: o alinhamento em colunas é que organiza.',
    ],
    prefere: 'Prefer "list" sections with one drawing per row, one "steps" section for the method or process, and a "hero" with the central message in the middle of the talk. Headings are plain category names ("Ideia central", "Por que importa", "Quem ganha", "Como funciona").',
    page: { card: false, head: 'underline', hl: 'marker', title: 'ribbon' },
    pen: { fill: 'solid', double: false, sw: 0.74, wob: ['wob'] },
    palette: {
      yellow: { fill: '#ffd79a', pen: '#e07f1f' },
      red: { fill: '#f8beb1', pen: '#d34a35' },
      green: { fill: '#bfe6c4', pen: '#2f9150' },
      blue: { fill: '#bfe4f3', pen: '#2488b0' },
    },
  },
  memo: {
    name: 'Visual memo',
    origem: 'memo visual feito à mão em tablet: título em letras de bloco, lettering misturado, duas cores e cinza',
    aprendido: [
      'Paleta de uma cor só mais cinza e preto; a cor aparece em faixas de fundo, letras e formas.',
      'O nome da seção é lettering grande de pincel na cor do memo, com sombra.',
      'O destaque de uma frase é feito trocando a cor e o peso da palavra, sem marca-texto.',
      'Frases importantes ficam dentro de balões de fala pintados.',
      'Título em letras de bloco dentro de uma caixa com sombra deslocada.',
      'Mais frases e menos listas: cada seção tem poucas linhas.',
    ],
    prefere: 'Prefer short sections of 2 or 3 items, several "quote" sections for the strong sentences and questions, and "versus" for contrasts. Headings are the key concept itself, one or two strong words ("Vulnerabilidade", "Sistema 1"), not category names.',
    page: { card: false, head: 'script', hl: 'color', title: 'block', bubble: true, band: true },
    pen: { fill: 'solid', double: false, sw: 0.8, wob: ['wob'] },
    palette: {
      yellow: { fill: '#f2b5aa', pen: '#c95f50' },
      red: { fill: '#f2b5aa', pen: '#c95f50' },
      green: { fill: '#f2b5aa', pen: '#c95f50' },
      blue: { fill: '#f2b5aa', pen: '#c95f50' },
    },
  },
  cards: {
    name: 'Colored cards',
    origem: 'resumo de livro em cartões: cada assunto num cartão arredondado, com checklists, passos e fórmula',
    aprendido: [
      'Cada seção é um cartão de cantos arredondados com fundo bem claro na cor da seção.',
      'O nome da seção é escrito em letra cheia sobre uma pincelada de marca-texto.',
      'Checklists com ✓, listas com ✗, passos com círculos numerados coloridos.',
      'Uma fórmula no meio da página resume a ideia (a + b + c = resultado).',
      'Título enorme com pinceladas de marca-texto atrás; várias cores vivas, uma por cartão.',
      'A página fecha com a frase final entre aspas.',
    ],
    prefere: 'Prefer "check" sections for lessons, benefits and tips, "cross" for the problem or the enemy, "steps" for the method, and one "formula" when the idea is a sum of parts. Use all four colors across the page. Headings like "Ideia principal", "O problema", "A solução", "Passos", "Resultados", "Lembre-se".',
    page: { card: true, head: 'swash', hl: 'marker', title: 'marker' },
    pen: { fill: 'solid', double: false, sw: 0.78, wob: ['wob'] },
    palette: {
      yellow: { fill: '#ffe466', pen: '#dba100' },
      red: { fill: '#ffbdc9', pen: '#df4470' },
      green: { fill: '#c6ee9c', pen: '#4a9e2b' },
      blue: { fill: '#a9dcf6', pen: '#2a8bcc' },
    },
  },
};

/** Página de exemplo, no formato do quadro, mostrada à IA como referência de organização. */
export const EXEMPLO = {
  title: 'Detox de dopamina',
  subtitle: 'como recuperar o foco',
  footer: 'Menos estímulo, mais vida',
  sections: [
    { id: 's1', kind: 'hero', label: 'Reinicie o cérebro', pic: 'a tired brain unplugging itself from a glowing phone', color: 'yellow', key: 'cérebro' },
    { id: 's2', kind: 'cross', label: 'O problema', icon: 'warning', color: 'red', items: [
      { id: 'd1', label: 'recompensas rápidas o dia todo', key: 'rápidas' },
      { id: 'd2', label: 'o foco e a motivação caem', key: 'foco' },
    ] },
    { id: 's3', kind: 'steps', label: 'Como fazer', icon: 'stairs', color: 'blue', items: [
      { id: 'd3', icon: 'magnifier', label: 'identificar os gatilhos', key: 'gatilhos' },
      { id: 'd4', icon: 'cross', label: 'cortar ou limitar', key: 'limitar' },
      { id: 'd5', icon: 'book', label: 'trocar por hábitos melhores', key: 'hábitos' },
    ] },
    { id: 's4', kind: 'check', label: 'Resultados', icon: 'trophy', color: 'green', items: [
      { id: 'd6', label: 'mais foco e disciplina', key: 'foco' },
      { id: 'd7', label: 'menos ansiedade', key: 'ansiedade' },
    ] },
    { id: 's5', kind: 'quote', label: 'Não é sobre zero prazer, é sobre escolhas melhores', key: 'escolhas melhores', color: 'yellow' },
  ],
};
