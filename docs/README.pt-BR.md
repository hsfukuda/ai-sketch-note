# Sketchnote ao Vivo

Ouve a conversa pelo microfone e desenha um sketchnote em tempo real, feito de desenhos e
quase sem texto. O desenho é atualizado **enquanto a pessoa fala**. A barra mostra o atraso desde a fala até a chegada das operações de desenho.

A folha é uma composição única, sem caixas: cada ponto da conversa vira uma **cena**, um
desenho grande com desenhos menores em volta (exemplos, causas, partes, números). As cenas têm
tamanhos diferentes, se encaixam umas nas outras na ordem em que a história é contada e são
ligadas por setas com a palavra que leva de um ponto ao seguinte ("por isso", "mas",
"resultado"). O desenho é corrigido e completado conforme a conversa avança.

- **Cor com significado**: amarelo para ideias, oportunidades e dinheiro; azul para tecnologia,
  dados e processos; vermelho para problemas e riscos; verde para soluções e resultados.
  Traço preto e sombra cinza em tudo.
- **Pouco texto**: a cena leva um nome de 1 a 3 palavras; um detalhe só ganha legenda quando o
  desenho sozinho não diz (um nome próprio, um termo específico). A frase que a pessoa enfatiza
  é escrita grande, com marca-texto.

## Como rodar

Use Node 20 ou mais novo e instale as dependências de assinatura da OCI com `npm install`.

```bash
cd sketchnote-ao-vivo
npm install
node server.mjs
```

Abra <http://localhost:4173> no **Chrome ou no Edge**, clique no microfone e autorize o uso.

- **Microfone**: liga e desliga a escuta. A legenda na barra mostra o que foi entendido.
- **Estilo de arte**: troca o jeito de desenhar na hora, inclusive do que já está na folha, e fica lembrado para a próxima vez.
  - *Marcador*: traço preto firme e cor chapada, como caneta de quadro branco.
  - *Lápis de cor*: esboço a grafite com traço repassado e cor riscada por dentro, em papel creme.
  - *Aquarela*: traço fino de nanquim e manchas de tinta que passam das bordas.
  - *Giz na lousa*: giz branco e giz colorido sobre lousa escura.
  - *Linha contínua*: cada figura é feita num traço só, sem levantar a caneta, e o traço segue de uma figura para a outra; a cor entra como manchas atrás.
  - *Rabisco de caneta*: esferográfica azul em folha pautada, com voltas repetidas sobre o contorno e cor rabiscada.
  - *Pincel*: pinceladas de nanquim, grossas no meio e finas nas pontas, com aguadas de cor.

  Nos três últimos a figura não é carimbada: os traços da biblioteca são percorridos ponto a ponto e refeitos à mão (`freehand` em `blocks.js`).
- **Página organizada** (três modelos, no fim da lista de estilos): em vez de uma trilha de cenas, a IA organiza a fala em **seções** de uma página, como um resumo visual de livro. A página tem faixa de título com subtítulo, seções alinhadas em colunas e faixa de conclusão no pé. Cada seção tem um nome curto e um bloco: lista (desenho + frase curta com a palavra-chave destacada), passos numerados, checklist com ✓, lista com ✗, fórmula (a + b = c), contraste (a vs b), frase central em nuvem e a ilustração da ideia principal, feita pela IA e ajustada conforme a fala. Cada fato novo entra na seção a que pertence, mesmo que ela tenha sido aberta bem antes; a IA também reescreve, junta e move itens para manter a página limpa.
  - **Infográfico organizado**: traço fino, nomes de seção sublinhados, destaque com marca-texto, título em faixa.
  - **Memo visual**: uma cor só mais cinza, nomes de seção em lettering de pincel, destaque pela cor da palavra, balões de fala e faixa de cor no fundo.
  - **Cartões coloridos**: cada seção num cartão arredondado com sua cor, nomes sobre pincelada de marca-texto.
  - O **conjunto de aprendizado** dessas páginas está em `public/js/modelos.js`: o que foi observado nas referências (`REGRAS` e `aprendido`), os blocos (`BLOCOS`), os parâmetros de cada modelo (`MODELOS`) e uma página de exemplo (`EXEMPLO`). O navegador monta os estilos a partir dele e o servidor o usa para ensinar a IA; para criar um modelo novo, basta acrescentar uma entrada em `MODELOS`.
- **Estilos que mudam a composição**, e não só o traço:
  - **Cena ilustrada (IA)**: cada cena é uma ilustração única, grande, desenhada pela IA para o que foi dito, e que **evolui**: quando a fala acrescenta algo, a IA recebe o desenho que já está na folha e o ajusta (o crocodilo vira o crocodilo comendo uma pessoa); só os traços novos são riscados. O texto vira legenda e, para nomes e números, anotações ao lado. A primeira ilustração chegou em cerca de 5 s e cada ajuste em 5 a 9 s nos testes; até lá vale a figura da biblioteca. Precisa da IA configurada.
  - **Caderno anotado**: desenho à esquerda e coluna de anotações à mão à direita, em papel pautado.
  - **Cartaz de letras**: a palavra em letras grandes manda; o desenho pousa no canto dela e os detalhes viram uma fileira de desenhos pequenos.
- **Figuras da IA**: sempre ligadas quando o servidor tem a chave do OCI GenAI. A IA desenha cada figura do zero, do jeito da ideia que foi dita (uma carteira para "faltava dinheiro", um vagão para "perto do metrô"). A figura pronta da biblioteca aparece na hora e é trocada pela da IA quando ela chega: de 3 a 6 s depois, nos testes. Vale para todos os estilos de arte.
- **Idioma**: com OCI Generative AI configurado, o microfone detecta o idioma de cada trecho automaticamente. A legenda e o quadro preservam português, espanhol e inglês, inclusive quando a fala troca de idioma no meio de uma frase. A barra indica quando a captura multilíngue está ativa. Os parâmetros antigos `?escuta=pt`, `?escuta=en` e `?escuta=es` só têm efeito quando o servidor oferece a captura de um idioma pelo navegador.
- **Demo** (só pelo console do navegador): `sketchnote.startDemo()` simula uma reunião, palavra por palavra.
- **Salvar PNG**: baixa a folha em alta resolução.
- **Limpar**: apaga e começa outro. O desenho atual fica salvo no navegador e volta se a página for recarregada.

## Como funciona

1. `public/js/audio-capture.js` identifica pausas e entrega trechos de até 5,8 segundos a `public/js/multilingual.js`. O servidor recebe os trechos pelo `POST /api/transcribe` e transcreve com o Gemini 2.5 Flash ou Flash-Lite no OCI Generative AI. O texto volta na ordem de captura. Sem OCI configurado, `public/js/speech.js` oferece a captura de um idioma pelo navegador.
2. `public/js/app.js` envia o trecho e o estado atual do quadro para `POST /api/sketch` quando a frase termina (1,2 s sem palavra nova), ou a cada 10 palavras numa fala longa sem pausa, ou depois de 3 s sem nada novo. O pedido diz se o trecho termina no fim de uma frase (`ends`). Um trecho que ainda não rendeu desenho é reenviado junto com o seguinte.

   Antes o trecho ia a cada 4 palavras, e a IA completava as frases pela metade com palpites ("faltou bateria para logar" virava "o app pede bateria"). Comparação com as mesmas falas, pedaços de 4 palavras e regras antigas contra frases inteiras e regra nova: numa conversa informal, 43 notas viraram 24, com bem menos invenção; numa reunião de trabalho, 20 notas (muitas reescritas da mesma ideia) viraram 10, com todos os fatos (3 dias, muita gente desiste, 5 minutos, compliance). Os pedidos caíram pela metade. Medido com reconhecedor simulado: a frase curta é desenhada cerca de 3 s depois da última palavra.

   Numa fala sem pausas (um vídeo, uma palestra) a frase nunca "termina", e a IA chegou a esperar 11 vezes seguidas, acumulando 23 s de fala antes de desenhar. Por isso ela pode esperar uma vez só: o pedido seguinte leva `waited`, e ela desenha o que já estiver completo. Com a fala contínua dessa sessão, a maior espera caiu de 13 s para 7 s. O atraso mostrado na barra (e no Diagnóstico) conta desde a palavra mais antiga do trecho, inclusive a que voltou de um pedido vazio.
3. `server.mjs` pede ao OCI Generative AI as **operações de desenho**: criar a próxima cena (com a palavra da seta), pendurar um detalhe numa cena, corrigir, mover, remover, ligar duas cenas distantes, definir o título. As instruções pedem desenhos, não frases.
4. `public/js/board.js` aplica as operações uma a uma e encaixa as cenas na folha: elas seguem em zigue-zague (ida, volta, ida) e cada uma desce até encostar no que já está acima, com uma seta colorida de cada cena para a seguinte. Quando a folha enche, o enquadramento se afasta e a folha fica mais larga.
5. `public/js/blocks.js` e `hand.js` fazem o traço à mão, a pintura e a animação; os estilos de arte ficam em `STYLES` (`blocks.js`, como a caneta trabalha e a paleta) e no CSS de `board.js` (papel, tinta e filtros); `icons.js` tem a biblioteca de doodles (veja todos em <http://localhost:4173/icones.html>). Uma porcentagem com o ícone `pie` vira um gráfico de pizza de verdade; passos em sequência saem numerados e ligados por setas.

Se a IA não responder, o app continua desenhando por palavras-chave (`local.js`) e avisa na barra.

## O que cada fala faz com o desenho

O sketch não cresce só para a frente. Antes de desenhar, a IA compara as palavras novas com tudo
o que já está na folha e classifica o que elas fazem; essa leitura aparece por alguns segundos no
canto superior direito (e fica em `window.sketchnote.reads`).

| Leitura | Quando acontece | O que muda no desenho |
| --- | --- | --- |
| novo | fato que não estava na folha | item ou seção nova, no lugar a que pertence |
| completou | mais sobre algo já desenhado | o próprio elemento é reescrito ou ganha número |
| corrigiu | "na verdade", "aliás", plano que mudou | conteúdo novo, com o antigo riscado ao lado |
| descartou | algo foi rejeitado ou deixou de valer | o elemento continua legível, riscado |
| confirmou | feito, aprovado, respondido | visto (✓) no elemento |
| destacou | repetido, prioridade, alerta, dúvida | estrela (vai para o topo), círculo, alerta ou "?" |
| ligou | relação dita entre duas coisas | seta (leva a), seta dupla (tensão) ou linha (o mesmo), com a palavra da relação |
| agrupou | várias coisas são parte de uma só | seção nova que recolhe os itens; itens iguais são fundidos |
| promoveu | um item virou assunto próprio | o item vira seção |
| reordenou | ordem ou prioridade mudou | o item muda de posição |
| reenquadrou | o assunto era outro | título, tipo, cor ou lugar dos elementos são refeitos |
| concluiu | fechamento | frase central ou faixa de conclusão |

Na página organizada as ligações correm só pelos corredores vazios (entre as colunas e nas faixas
acima e abaixo delas), para não riscar o texto. Na composição livre elas ligam as cenas.

## História em quadros (modo narrativo)

Estilo `História em quadros`. Em vez de anotações agrupadas por assunto, a fala vira uma
sequência de **momentos**, lidos em ordem como uma tira: cada quadro tem UMA ilustração da IA e
UMA frase completa que narra aquele momento, e a seta entre dois quadros leva a palavra que os
liga ("então", "mas", "por isso"). A cada trecho de fala a IA toma uma única decisão:

- **mesmo momento** (um traço do personagem, o lugar, alguém que aparece, uma surpresa): o quadro
  em aberto é ajustado. "Um gato" vira "um gato gordo", depois "um gato gordo andava pela
  calçada", depois "...mas encontrou um cachorro", sempre na mesma figura;
- **a história andou** (outra atividade, outro lugar, uma consequência, uma decisão): nasce o
  quadro seguinte ("o gato e o cachorro jogaram xadrez") e os anteriores ficam como estavam;
- **repetição** do que já foi contado: nada muda;
- **correção** de um fato: o quadro que o contém é corrigido.

O quadro anterior vai como referência para o desenho do seguinte, para os mesmos personagens
saírem com a mesma cara. Em reuniões, os quadros são os passos do raciocínio (situação, problema,
causa, decisão, próximo passo). Neste estilo a revisão em segundo plano fica desligada: o passado
da narrativa não é reescrito.

## Duas leituras: rápida e revisão

- **Leitura rápida** (`SKETCH_MODEL`): a cada frase (ou a cada 10 palavras), desenha o que foi dito. É ela
  que mantém o tempo real, mas, por ver só fragmentos, quase sempre acrescenta ou reescreve.
- **Revisão** (`REVIEW_MODEL`, por padrão o mesmo modelo de desenho, com raciocínio): roda em
  segundo plano, uma por vez, logo depois de cada leitura rápida. Relê as frases inteiras do
  último minuto e acerta o que elas significam juntas: o que deixou de valer (riscado), as
  cadeias de causa (ligações), a ideia central (título, ilustração, estrela e conclusão), itens
  repetidos ou no lugar errado. Leva de 1,5 a 4 s e nunca segura o desenho ao vivo. As leituras
  dela aparecem com borda tracejada. `REVIEW_MODEL=none` desliga.

## Cenários de teste

`public/js/cenarios.js` traz falas que começam com uma ideia e depois mudam o sentido do que já
foi desenhado (o corte de custos que era só o meio, a causa errada, a decisão entre duas opções,
a ameaça que vira oportunidade, o culpado inocentado). Cada cenário é falado pelo mesmo caminho
do microfone e confere a folha no fim. No console do navegador:

```js
await sketchnote.cenario()                                  // lista
await sketchnote.cenario('sintoma-e-causa')                 // roda um no Infográfico organizado
await sketchnote.cenario('culpado-errado', { estilo: 'notes' })
await sketchnote.cenarios()                                 // roda todos
```

O resultado traz o placar das conferências, as leituras feitas e um resumo em texto da folha.
Como a IA não é determinística, o placar varia um pouco de uma rodada para outra.

## Configuração

Com Node.js 20.12 ou mais recente, o servidor lê o `.env` ao lado de `server.mjs`. O Git ignora esse arquivo, e as variáveis do ambiente do processo têm prioridade.

| Variável | Padrão | Para quê |
| --- | --- | --- |
| `OCI_GENAI_API_KEY` | item `oci-genai-api-key` do Keychain (macOS) | chave do OCI Generative AI; fica só no servidor |
| `OCI_GENAI_REGION` | `us-chicago-1` | região do endpoint |
| `SKETCH_MODEL` | `openai.gpt-4.1,xai.grok-4.20-0309-non-reasoning` | modelos, em ordem de tentativa |
| `SKETCH_SPEECH_MODEL` | seleção por duração do trecho | modelo de transcrição de áudio; `none` ativa a captura de um idioma pelo navegador |
| `OCI_TRANSCRIBE_REGION` | `sa-vinhedo-1` | região do GPT-Transcribe quando `SKETCH_SPEECH_MODEL=openai.gpt-transcribe` |
| `OCI_TRANSCRIBE_COMPARTMENT_ID` | definido pelo operador | compartimento autorizado para transcrição com GPT-Transcribe |
| `OCI_TRANSCRIBE_PROFILE` / `OCI_TRANSCRIBE_CONFIG_FILE` | `DEFAULT` / `~/.oci/config` | perfil IAM do OCI com chave de assinatura para GPT-Transcribe |
| `OCI_SKETCH_REGION` | região do endpoint OCI configurado | direciona opcionalmente a interpretação do desenho para uma região via mesma configuração IAM |
| `SKETCH_MULTILINGUAL_MODEL` | `openai.gpt-6.2-sol` | modelo que cria as anotações na captura multilíngue |
| `SKETCH_MULTILINGUAL_API` | `chat` | `chat` ou `responses` para o modelo principal do desenho multilíngue |
| `SKETCH_RESPONSES_URL` | `<SKETCH_LLM_BASE_URL>/responses` | endpoint opcional de Responses na OCI, com chave de API |
| `SKETCH_MULTILINGUAL_EFFORT` | `low` para GPT-6.2 Sol | esforço de raciocínio do modelo principal na captura multilíngue. GPT-6 Luna aceita, entre outros, `none`, `low`, `medium` e `high` |
| `SKETCH_MULTILINGUAL_SERVICE_TIER` | padrão do endpoint | solicita `fast` para o modelo principal na captura multilíngue e registra no diagnóstico o modo efetivamente usado |
| `SKETCH_AUDIO_CHUNK_MS` | `5800` | duração máxima do corte, entre 1000 e 5800 ms, preservando a detecção de pausas |
| `SKETCH_TRANSCRIBE_STREAM` | `0` | `1` ativa prévias da legenda no streaming do resultado de cada trecho do GPT-Transcribe |
| `SKETCH_VISUAL_COMPOSITIONS` | `0` | `1` pede ao modelo composições para etapas, comparações e métricas |
| `DRAW_MODEL` | `openai.gpt-6.2-sol` | modelo que desenha as figuras do zero (Figuras da IA) e as ilustrações do estilo Cena ilustrada |
| `REVIEW_MODEL` | igual a `DRAW_MODEL` | modelo da revisão em segundo plano (relações, o que deixou de valer, ideia central); `none` desliga |
| `REVIEW_EFFORT` | `low` | esforço de raciocínio da revisão |
| `DRAW_EFFORT` | `low` | esforço de raciocínio desse modelo; `none` não envia o ajuste |
| `PORT` / `HOST` | `4173` / `127.0.0.1` | onde o servidor escuta |

Compare os interpretadores com o mesmo áudio, o mesmo estilo e a revisão na mesma configuração. Meça o primeiro traço visível e os fatos preservados para escolher o perfil.

Para desenhar figuras do zero é o contrário: os modelos rápidos (`gpt-4.1`, `gpt-4o`, `grok-4.20`) devolvem borrões irreconhecíveis, e só os modelos com raciocínio desenham bem. O `gpt-6.2-sol` com esforço baixo levou de 3,6 a 4,7 s por figura, o melhor tempo entre os que desenham bem; por isso as figuras da IA são pedidas em segundo plano, até quatro ao mesmo tempo, sem segurar o desenho ao vivo.

### Piloto com Terra

Use o [perfil Terra Fast do README](../README.md#terra-validation-profile) com `OCI_GENAI_API_KEY`, `OCI_TRANSCRIBE_COMPARTMENT_ID` e seu perfil IAM. O Terra 6.1 `low` Fast interpreta a fala via Responses em Chicago. O GPT‑Transcribe recebe o áudio em Vinhedo. O Sol 6.2 `low` revisa o quadro em segundo plano via Chat Completions e a cadeia de fallback do desenho também usa Chat Completions.

As prévias da transcrição aparecem apenas na legenda. O app envia os finais em ordem de captura e os usa para embasar os fatos e relações do desenho. O modo local trabalha com composição livre, Info e História. O diagnóstico registra p95, a soma de `usage.total_tokens` devolvidos pela API e os segundos do GPT-Transcribe. Se a API omitir o total, a soma de entrada e saída aparece separada como derivada. O custo usa os preços de entrada, cache, saída e transcrição. Quando a opção com texto está ativa, o relatório inclui os trechos associados aos fatos.

Rode `npm test` para conferir o fluxo de Responses, as prévias, o fallback e a origem dos fatos. Para reproduzir os testes com áudio, use o [servidor de replay](../scripts/serve-session-replays.mjs) e o [script de medição do Playwright](../scripts/measure-session-replays.cjs).

## Publicar numa VM (com senha)

O navegador só libera o microfone em páginas HTTPS (ou em `localhost`), por isso na VM o app
roda com certificado do Let's Encrypt, no endereço `https://SEU-DOMINIO`
(o sslip.io é um serviço de DNS público que aponta esse nome para o IP da VM).

- `auth.mjs`: login por senha. A senha nunca fica no código nem em texto claro: o servidor
  guarda só o resumo dela (scrypt) em `APP_PASSWORD_HASH`. O login vale 12 horas (cookie
  HttpOnly, Secure, SameSite), e 5 senhas erradas seguidas bloqueiam aquele IP por 10 minutos.
  Sem `APP_PASSWORD_HASH` o acesso é livre (uso local), a não ser que `REQUIRE_PASSWORD=1`: aí
  o app recusa tudo até a senha ser configurada.
- `scripts/configurar.mjs`: grava a senha (só o resumo) ou a chave do OCI GenAI em
  `/etc/sketchnote/env`, perguntando sem mostrar o que é digitado.
- `deploy/sketchnote.service`: serviço do systemd, com usuário próprio (`sketchnote`), sem
  permissão de escrita no disco, nas portas 443 (HTTPS) e 80 (redireciona para HTTPS e atende
  a renovação do certificado).
- `deploy/copiar-certificado.sh`: gancho do certbot que copia o certificado renovado para o
  serviço e o reinicia.

Na VM (Oracle Linux 9), já feito: Node.js 22 e certbot instalados pelos repositórios da Oracle,
app em `/opt/sketchnote`, configuração em `/etc/sketchnote/env` (a partir de
`deploy/env.exemplo`), serviço instalado e portas 80 e 443 abertas no firewall da VM.

Falta:

1. Liberar as portas TCP 80 e 443 (origem 0.0.0.0/0) na security list da subnet ou no NSG da
   VM, no console do Oracle Cloud.
2. Definir a senha e a chave, na VM:
   ```bash
   sudo node /opt/sketchnote/scripts/configurar.mjs senha
   sudo node /opt/sketchnote/scripts/configurar.mjs chave
   ```
3. Emitir o certificado e ligar o serviço:
   ```bash
   sudo certbot certonly --standalone -d SEU-DOMINIO --register-unsafely-without-email --agree-tos
   sudo /etc/letsencrypt/renewal-hooks/deploy/sketchnote.sh
   sudo certbot reconfigure --cert-name SEU-DOMINIO --webroot -w /var/lib/sketchnote/acme
   sudo systemctl enable --now sketchnote
   ```
   O último `reconfigure` faz as renovações automáticas (`certbot-renew.timer`) usarem o
   próprio app na porta 80, em vez de precisar dela livre.

Para atualizar o app depois: copiar os arquivos para `/opt/sketchnote` e
`sudo systemctl restart sketchnote`.

## Para onde vão os dados

- **Áudio**: na captura multilíngue, os trechos vão do navegador para o servidor do app e seguem para o OCI Generative AI na região configurada. O app processa os trechos em memória. No modo de um idioma, o navegador usa o serviço de reconhecimento de voz do fabricante.
- **Texto da conversa**: os trechos transcritos vão para o OCI Generative AI, na região configurada. Com as Figuras da IA, o nome de cada desenho também vai, para ser desenhado. No estilo Cena ilustrada vai a descrição de cada cena e o desenho atual dela, para ser ajustado.
- **Desenho e origem dos fatos**: o navegador guarda o quadro e os trechos confirmados citados nele no `localStorage`. Limpar o quadro apaga esses dados e descarta o áudio ainda pendente da folha anterior. Se o microfone estiver ligado, a captura continua para a folha nova. O diagnóstico exporta os trechos apenas quando a pessoa escolhe incluir o texto.

Leve isso em conta antes de usar em reuniões com conteúdo confidencial.

## Desempenho com a folha cheia

O custo de cada atualização não deve crescer com a quantidade de desenhos. Para isso:

- o tremor de mão do traço é calculado **uma vez**, nos pontos do desenho (`wobble` em
  `hand.js`); antes era um filtro do SVG refeito a cada pintura de cada desenho;
- a partir de 12 cenas a folha entra no **modo leve**: as texturas de grão (lápis, giz) e de
  aguada (aquarela, pincel) deixam de ser aplicadas e o enquadramento muda sem animação;
- a folha só encolhe até 1,6x (1,3x na História em quadros); depois ela **rola** e acompanha o
  desenho mais novo, de modo que só é pintado o que cabe na tela;
- depois de animado, cada desenho é assentado (letras juntas, animações soltas) e as setas só
  são refeitas quando mudam;
- os pedidos à IA têm tamanho limitado: na História em quadros vão só os 12 quadros mais
  recentes, e a revisão em segundo plano espera um intervalo proporcional à anterior.

Medição (Chrome sem janela, 2000x1100 a 2x, tempo de pintar a folha inteira): com 25 quadros,
250 ms antes e 165 ms depois; com 50 quadros, 167 ms.

### Sessões longas no modo de um idioma

Numa sessão longa medida com fala simulada (60 frases, folha com cerca de 50 desenhos), o app
em si não fica mais lento: cada pedido à IA leva perto de 2 s do começo ao fim, o atraso da fala
ao desenho fica em torno de 4 s e não há travamento na página.

Três tentativas de mexer na escuta do navegador foram feitas e **retiradas**, porque nos testes
reais a captura piorou com elas: renovar a sessão de escuta a cada 2 minutos, religar a escuta
quando ela parecia travada e ler o volume do microfone em paralelo (isso abre o microfone uma
segunda vez). A escuta voltou a ser a que funcionava: uma sessão contínua, religada quando o próprio
navegador a encerra.

**Escuta presa no meio de uma frase.** O relatório de uma sessão real mostrou o que trava: o
reconhecedor do Chrome deixa as últimas palavras em prévia e para de responder por 20 a 50 s.
Tudo o que é dito nesse tempo se perde, e o desenho para junto. Normalmente uma frase fecha 1 a
2 s depois de uma pausa; por isso, quando há palavras em prévia e nenhuma resposta há mais de
2,5 s, a escuta é abortada e religada em 0,15 s, e as palavras já ouvidas são entregues. Em
silêncio, sem prévia pendente, nada acontece. A perda cai de dezenas de segundos para cerca de
2,5 s por trava. O relatório do Diagnóstico conta essas religadas (coluna `presa`) e registra cada
uma no texto. Numa sessão real de 3,5 minutos a escuta ficou presa 7 vezes e foi religada em todas.

**Janela oculta.** Com a janela coberta, minimizada ou em outra aba, o Chrome segura os
temporizadores da página (cada um passa a esperar pelo menos 1 s e, depois de alguns minutos
oculta, cerca de um por minuto). O reconhecimento de voz continua ouvindo, mas a detecção da
escuta presa e o envio do texto à IA dependiam de temporizador: na sessão real, com a janela
oculta, a escuta ficou presa 18 s e 25 s sem ser religada. Esses temporizadores agora rodam num
Worker (`timer.js`), cujo relógio o Chrome não segura. Medido com a página oculta: o relógio
normal da página passou a bater a cada 1 s em vez de 0,4 s, e a escuta presa foi detectada e
religada no tempo certo. A contenção mais forte, depois de vários minutos oculta, não foi testada.
A pintura do desenho continua parada enquanto a janela está oculta e é refeita quando ela volta.

**Diagnóstico.** O botão "Diagnóstico" não abre o microfone: ele só observa o que o
reconhecedor e a IA já fazem. Ao ser clicado de novo, baixa um relatório com uma linha a cada
30 s (palavras entregues, respostas do reconhecedor, sessões, pedidos à IA e quantos vieram
vazios, atraso, pintura da página, tempo com a janela oculta). O relatório registra os modelos
tentados e o p95 da captura, fila, transcrição, interpretação e SVG. Na captura multilíngue,
mede também do fim estimado da voz até o quadro após a inserção da cena do trecho. Na hora de baixar ele pergunta se
deve incluir o texto: com OK, o relatório traz também cada frase definitiva do reconhecedor (com
a confiança dele), as palavras que ficaram só em prévia e se perderam, e o que a IA desenhou com
cada trecho. O arquivo fica só na sua máquina.

## Qualidade da transcrição

O reconhecimento de voz pode errar palavras, principalmente nomes, siglas e termos
técnicos. A aplicação reduz o efeito desses erros no desenho.

- **A IA lê pelo sentido.** Ela sabe que o texto é transcrito por máquina, escreve na folha a
  palavra que a pessoa quis dizer ("o racle" vira Oracle, "a pi" vira API, "concerto do sistema"
  vira conserto) e devolve o trecho corrigido, que passa a valer na legenda e no contexto dos
  próximos trechos.
- **Versão definitiva da frase no modo de um idioma.** As palavras são desenhadas a partir de
  prévias. Quando a frase fecha, o navegador entrega a versão definitiva, mais correta; se ela
  difere do que já foi usado, a legenda e o contexto são trocados e a revisão relê a folha.

## Limites conhecidos

- A captura multilíngue requer um navegador com AudioWorklet e acesso ao microfone via HTTPS ou localhost. A captura de um idioma requer suporte à Web Speech API.
- O microfone capta o ambiente. Para uma chamada de vídeo, deixe o som sair pelo alto-falante.
- Não há identificação de quem fala.
- O atraso da captura multilíngue varia com a duração do trecho e o tempo de resposta dos modelos de transcrição e desenho.
- Vozes que se sobrepõem no mesmo microfone podem reduzir a precisão da transcrição.
