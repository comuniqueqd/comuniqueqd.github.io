# Spec: tela inicial que leva às telas certas, ficha nova do entregador e Calendário com mais funções

Interno (não faz parte do app). Montada com o usuário em 21/12/2026, a partir das prévias mandadas na conversa (dados fictícios): `inicio-novos`, `tudo3` (Meta do mês, Restrições em andamento, Ativos), `tudo4` (telas citadas), `ficha` e `calendario-ideias`. **Aprovada pelo usuário em 21/12/2026, com as propostas das 5 dúvidas abertas.**

A 0.9.2 (Previsão × o que aconteceu, gráfico dos avisos com todas as horas, quadros de planejar em linhas) já está feita no ramo `claude/v0.9.2` e sai antes. O resto sai em partes; a ordem está em "Entregas", no fim.

## Pedido

1. A tela inicial (Tarefas para hoje) vira um **resumo** com quadrados numerados que são botões. Cada botão leva a uma tela que já existe, ajustada para explicar aquele número e o que está ligado a ele.
2. Algumas tabelas saem da tela inicial e vão para o Monitoramento.
3. Meta do mês e Restrições em andamento ficam no mesmo jeito dos quadros novos.
4. Tarefas: botões em "Você pediu recentemente", "Feito por alguém" e "Concluir como está" nas missões, com uma notícia que diz quantos foram aprovados.
5. Ficha do entregador nova: a página do entregador, com as funções ligadas a ele.
6. Calendário com 9 funções novas.

## Problema

- A tela inicial mostra tabelas longas, como "Entregadores que mais tiram do SLA" e "Parceiros", mas não ajuda a decidir o que fazer primeiro.
- Quem clica num número da tela inicial cai numa tela cheia:
  - o período pode ser outro, então o número nem bate;
  - não fica claro o que olhar.
- Quando uma missão da equipe é concluída antes da meta, a notícia diz "Fulano concluiu: Aprovar 20 entregadores", como se a pessoa tivesse feito as 20.
- Quando alguém faz uma tarefa aberta sem ter clicado em "Eu faço", não há como registrar quem fez.
- A ficha é antiga:
  - fica escondida em Restrições › Consultar;
  - a tabela de restrições espreme o texto;
  - não mostra entregas, SLA nem os problemas que o entregador está gerando;
  - as ações (restrição, adicional, contato, combinar) ficam espalhadas pelo app.
- O Calendário não diz:
  - quem volta de restrição;
  - quem convocar;
  - com qual dia passado o dia se parece;
  - o que funcionou antes;
  - se a chuva é na hora de pico.

## Quem usa

- **Monitorador e moderador das restrições, responsáveis e sub-responsáveis:** a tela Tarefas para hoje, o Monitoramento, o Calendário e a ficha.
- **Suporte:** a ficha (para ler e agir no que já pode hoje), "Você pediu recentemente" e "Feito por alguém". A tela inicial do suporte (Atendimento) não muda.
- **Moderador:** "Concluir como está" nas missões.

## Regras gerais (valem para tudo)

- Pílula de situação no topo de um quadro **só quando é boa notícia**. Problema aparece pelo número em vermelho e pelo "o que fazer", nunca por uma pílula vermelha no cabeçalho.
- O "o que fazer" numerado fica **escondido atrás de um botão "Detalhes"** no rodapé do quadro.
- Cada linha tem **um botão principal**. O resto vai para **Ações** (o mesmo menu das tabelas de hoje).
- Nada de emoji. O texto da tela diz "restrição", nunca "bloqueio". Sem cor fora do `:root`. Sem `innerHTML`.
- Item vazio não aparece. Um quadro inteiro vazio vira uma linha ("Nada aqui agora").
- **Vi/Resolvido saem** das telas para onde as tabelas vão (a tela inicial não tem mais essas listas). As linhas antigas de `feitos_hoje` ficam no banco.

## O que deve acontecer

### A. Tela inicial (Tarefas para hoje)

**A1. Quadro "Entregadores novos" (resumo)**
- Quando a pessoa abre a tela inicial numa cidade, então aparece o quadro com os quadrados numerados abaixo, cada um com um botão "Ver … ›":
  1. **Horas sem gente:** quantas horas ficaram com o associar acima do alvo e quais são as piores.
  2. **Pararam de entregar:** dois números separados, "pararam | começaram", nas últimas 2 semanas.
  3. **Começam a rodar:** "rodando 1 de 3 | aprove 2", com "N cadastros aguardando" embaixo.
  4. **Até associar, média do dia.**
  5. **Até associar, piores horários:** uma mini lista de hora | tempo, com a pior em vermelho.
  6. **Ativos:** "agora | 2 semanas antes", a variação colorida ("+2 (+5%)") e os pedidos por ativo (agora e antes).
  7. **Impacto no SLA dos entregadores:** o impacto (−2,6 pt) e quantos passaram de 20%. Leva ao Monitoramento › Entregadores.
  8. **Parceiros:** "pararam | chamando menos" e "uns N pedidos a menos". Leva ao Monitoramento › Parceiros.
- Quando os quadrados 1, 2 e 3 não têm número, então viram quadrados de atenção ao aceite:
  - % de aceite acima do alvo;
  - cancelados sem entregador;
  - atrasos por demora no aceite.
- Quando há só **1** entregador que parou, então o quadrado 2 abre a ficha dele, não a lista. *(dúvida aberta)*
- Abaixo dos quadrados vai o "o que fazer" (1, 2, 3) com botões, atrás de "Detalhes".

**A2. Saem da tela inicial**
- A tabela "Entregadores que mais tiram do SLA" vai para o Monitoramento › Entregadores (B1).
- A tabela "Parceiros" vai para o Monitoramento › Parceiros (B3).
- As sugestões de preventiva continuam, dentro de Restrições em andamento (A4).

**A3. Meta do mês**
- Um cartão por meta:
  - **entregas em até 30 min:** no mês | meta, a barra com a marca da meta e "últimos 7 dias: X%";
  - **cancelamentos:** no mês | meta;
  - **entregas no mês:** até agora | meta e a projeção no ritmo de hoje. Volta para a tela inicial; tinha saído na 009z41.
- Quando a meta está batida, então aparece a pílula "dentro da meta". Fora dela, só o número fica em vermelho.
- Os botões levam a:
  - entregas em até 30 min → Calendário (B5);
  - cancelamentos → Monitoramento › Cidade, no modo Cancelamentos (B4);
  - entregas no mês → Calendário.
- "Detalhes" mostra:
  - quanto precisa por dia;
  - quantos atrasos e cancelamentos ainda cabem;
  - quantas entregas faltam por dia e quanto os parceiros parados representam.

**A4. Restrições em andamento**
- No topo, filtros com o número: Tratativa pendente · Preventiva · Terminam hoje · Todas. Abre no primeiro que tiver algo.
- Uma linha por restrição: nome e uma linha cinza (infração, vez), a pílula de situação, um botão principal e Ações.
  - Situações: tratativa pendente; preventiva parada há N dias (em vermelho a partir de 2 dias); "o entregador ainda não sabe".
  - Botão principal: Resolver, Liberar ou Gerar mensagem.
  - Ações: Gerar mensagem · Copiar ID · Ver a ficha · Ver no Histórico.
- Bloco "Sugeridos para preventiva": quem passou de 20% de atrasos por culpa dele, com o botão Restrição preventiva.
- "Ver todas (Cidade) ›" abre a lista já filtrada (B6).
- "Detalhes" mostra o "o que fazer" numerado.

### B. Telas citadas pela tela inicial

**B0. Faixa "Você veio da tela inicial"** (em todas as telas citadas)
- Quando a pessoa chega por um número da tela inicial, então a tela abre:
  - **no mesmo período e na mesma cidade** da tela inicial, com "dados até DD/MM" igual nos dois lados (o número tem que bater);
  - com a faixa no topo, em três partes:
    - **O número**, igual ao da tela inicial;
    - **Por que está assim:** as causas;
    - **Relacionado:** até 3 itens, cada um com botão.
  - a faixa tem "Voltar ao início" e "Fechar".
- Quando a pessoa abre a mesma tela pelo menu, então ela aparece como hoje, sem a faixa e no período padrão.
- O que entra em cada faixa:

| Número da tela inicial | Por que está assim | Relacionado |
|---|---|---|
| Horas sem gente | as horas e o associar de cada uma | quem costuma rodar nessas horas (Combinar); aviso já planejado; cancelados "ninguém aceitou" |
| Pararam de entregar | quantos pararam depois de uma restrição × sem motivo | contato já aberto; quem voltou depois de um contato; cadastros aguardando |
| Começam a rodar | aprovados sem rodar há mais de 7 dias; tempo médio até aprovar | missão da equipe na cidade; o mais antigo esperando; aprovados que não rodaram (Criar contato) |
| Até associar | piores horas | entregadores ao mesmo tempo × o que precisava; cancelados nessas horas; aviso planejado |
| Ativos | variação contra 2 semanas antes | quem entrou e quem saiu; pedidos por ativo |
| Impacto no SLA | as causas que mais tiram ponto | quem já tem restrição; quem está combinado; sugeridos para preventiva |
| Parceiros | pedidos perdidos, o maior | bairro com demora para associar; acordo que vence; contato já pedido |
| Meta: em até 30 min | os dias que mais puxaram a meta para baixo | maior motivo dos atrasos; dias de risco sem planejamento |
| Meta: cancelamentos | a etapa em que os pedidos caíram | horas com mais "ninguém aceitou"; lojas com mais cancelados |
| Restrições: tratativa pendente | quantas e há quanto tempo | responsável pela cidade; mensagem pronta; sugeridos para preventiva |
| Sugerido para preventiva | % de atrasos por culpa dele | restrições anteriores; combinado; os pedidos atrasados dele |

**B1. Monitoramento › Entregadores**
- Filtros: Mais tiram do SLA · Ativos · Pararam · Mais ajudam.
- Em Mais tiram do SLA, a linha "Sem estes N, o SLA de Cidade iria de X% para Y%".
- Etiquetas na linha:
  - "com restrição até DD/MM";
  - "preventiva";
  - "combinado DIA hh–hh";
  - "sugerido para preventiva".
- Ações por linha: Restrição preventiva · Ver a ficha · Pedidos atrasados · Copiar ID.
- Em Ativos, a coluna "dias que rodou na semana".

**B2. Mesma tela, filtro Pararam**
- Cada linha traz:
  - a última entrega ("há N dias");
  - quanto rodava antes (dias por semana);
  - a etiqueta "parou depois de uma restrição" quando for o caso;
  - o botão Criar contato. Com contato já pedido, aparece "contato pedido por Fulano" no lugar.
- Clicar no nome abre a ficha.

**B3. Monitoramento › Parceiros**
- Faixa com os pedidos perdidos na semana.
- Uma tabela só, com os filtros Todos · Pararam de chamar · Chamando menos · Subindo.
- Colunas: parceiro (com bairro e situação), pedidos perdidos e último contato ou acordo.
- O botão Criar contato vira "contato pedido por Fulano" quando já existe tarefa aberta.
- Etiqueta "bairro com demora para associar" quando o bairro do parceiro está acima do alvo. Assim dá para ver se é falta de entregador, e não do parceiro.
- Ações: Criar contato · Registrar acordo · Mensagem de agradecimento (em Subindo) · Ver na Cidade.

**B4. Monitoramento › Cidade**
- Modo novo do mapa: **Até associar** (ao lado de Atrasos e Cancelamentos). Quem vem de "Horas sem gente" ou de "piores horários" abre nele, com as horas marcadas.
- O painel da hora mostra:
  - o associar;
  - **entregadores ao mesmo tempo × quantos precisava**;
  - os pedidos;
  - se já tem aviso planejado para a próxima vez desse dia e hora;
  - o botão "Marcar atenção no Calendário".
- Quem vem de "Cancelamentos" (meta ou quadrado de aceite) abre no modo Cancelamentos, no período do mês. Se o maior motivo for "Ninguém aceitou", ele vem destacado.
- Quem vem de "Atrasos por demora no aceite" abre nos maiores motivos, com "Demora no aceite" destacado.

**B5. Calendário (vindo da meta)**
- Linha da meta do mês no topo: em até 30 min, cancelamentos e entregas contra a meta.
- Os **3 dias que mais puxaram a meta para baixo** ficam com borda vermelha.

**B6. Restrições › Com restrição agora**
- Abre filtrada pela cidade, com os mesmos filtros de A4 (Tratativa pendente · Preventiva · Terminam hoje · Todas) e o seletor de cidade.

**B7. Cadastros**
- Quem vem de "aprove N" abre em Aguardando análise da cidade.
- No topo, a barra "Faltam N aprovações para a meta de Cidade", que anda a cada aprovação. Se houver missão da equipe na cidade, a barra é a dela.
- A faixa mostra os aprovados que ainda não rodaram, com Criar contato.

**B8. Ficha (vindo de "Sugeridos para preventiva")**
- No topo, a faixa "Sugerido para restrição preventiva: N% das entregas atrasadas por culpa dele", com o botão ali mesmo.

### C. Aprovar mais rápido

- Quando a busca do topo não acha um ID, então aparecem dois botões:
  - "Enviar cadastro para aprovação", que abre o Novo cadastro com o ID preenchido;
  - "Cadastrar entregador".
- Na ficha, conforme a situação, aparece:
  - "Enviar para aprovação" quando o ID não tem cadastro;
  - "Ver o cadastro na fila" quando o cadastro está aguardando;
  - "Reenviou os dados" quando foi reprovado.

### D. Tarefas

**D1. "Você pediu recentemente" com botões**
- Cada linha vira botão, com uma seta (›) no fim.
  - Tarefa aberta ou em andamento: abre na Minha fila com os Detalhes abertos.
  - Missão da equipe: abre o cartão da missão.
  - Tarefa concluída: abre no Histórico.

**D2. "Feito por alguém"**
- Nas tarefas abertas para a equipe, o cartão ganha o botão **"Feito por alguém"**, ao lado de "Eu faço" e "Pedir para alguém".
- Quando a pessoa clica, então abre uma janela com:
  - **Quem fez?**: a lista da equipe;
  - **O que foi feito**: a nota, obrigatória.
- Quando confirma, então:
  - a tarefa fica concluída **no nome de quem fez**. Ela conta para essa pessoa no Painel, no placar e nas metas, e aparece nas notícias como dela;
  - o histórico guarda "marcada como feita por Fulano, registrado por Sicrano";
  - a pessoa escolhida recebe o aviso "Sua tarefa X foi registrada como feita por você".
- Fica de fora: missão da equipe (fecha sozinha) e escolher alguém fora da equipe.

**D3. Missão da equipe: "Concluir como está"**
- O botão Concluir das missões vira **"Concluir como está"**, só para moderador, como hoje.
- Quando o moderador clica, então aparece a confirmação "Encerrar a missão de Cidade com **N de M** aprovados?", com a observação **opcional** *(dúvida aberta)*.
- Notícias na tela inicial:
  - encerrada antes da meta: **"N entregadores foram aprovados para Cidade"**;
  - meta batida: **"N entregadores foram aprovados para Cidade: a equipe bateu a meta"**;
  - um só: "1 entregador foi aprovado para Cidade";
  - parceiros: "N parceiros foram ativados em Cidade";
  - encerrada com 0: não vira notícia.

### E. Ficha do entregador nova

- **Vira a página do entregador**, não mais uma aba de Restrições.
  - Todo nome clicável do app leva para ela.
  - A busca é a do topo (Ctrl+K).
  - `#ficha/<id>` continua funcionando, e o endereço antigo (`#bloqueios/consultar`) leva para lá.
- **Topo:**
  - nome, ID com Copiar, cidade, data da aprovação ("há N dias") e há quanto tempo roda;
  - pílulas de agora: restrição até, tratativa pendente com, combinado;
  - botão Acompanhar;
  - ações (0.11.2, pedido do usuário): tudo num botão só, **Ações**, que abre a lista: Gerar mensagem · Nova restrição · Restrição preventiva · Registrar adicional · Criar contato · Combinar horário · Dedicar · Alterar dados · os "Ver…". Cada ação aparece só para quem pode fazê-la hoje.
- **Precisa de atenção** (some quando não há nada): os problemas numerados, cada um com o botão para resolver.
  - % de entregas atrasadas por culpa dele acima de 20%, com a etapa (chegada na loja, em tela);
  - tratativa pendente;
  - combinado não cumprido;
  - parou de entregar;
  - nomes diferentes em registros;
  - sugerido para preventiva.
- **Entregas (7 ou 30 dias):**
  - SLA dele × cidade × período anterior, entregas, tempo médio e impacto no SLA da cidade (com a posição: "3º que mais tira");
  - entregas por dia, com os dias de mais atrasos em vermelho;
  - **horas em que roda**, com as horas em que a cidade precisa e ele quase nunca está em vermelho;
  - lojas onde mais entrega, com o botão Ver no Monitoramento.
- **Restrições:** em linhas curtas (infração, vez, data, duração, quem registrou, situação). Os Detalhes abrem como no Histórico: tratativa, anexos, Gerar mensagem, Corrigir. A tabela larga sai.
- **Planejamento:** os próximos combinados (com Ajustar) e quantos cumpriu no mês.
- **Cadastro e financeiro:**
  - aprovado em, enviado por e reprovado N vezes;
  - adicionais e ajustes do mês, com o total e os não lançados.
- **Coluna do lado:**
  - comentários com "Lembrar de retornar";
  - linha do tempo com filtros (Tudo · Restrições · Cadastro · Planejamento) e "Ver mais";
  - responsável pela cidade e quantas pessoas acompanham.
- **Celular:** uma coluna. A ordem é topo, precisa de atenção, entregas, restrições, comentários e o resto.
- **Sem dados do Tableau** (ID sem entregas): o bloco Entregas vira uma linha, "Ainda sem entregas nos dados".

### F. Calendário: 9 funções novas

1. **Voltam de restrição.**
   - Cada dia mostra a etiqueta "N voltam".
   - O detalhe do dia lista quem volta e a que horas a restrição termina, com Gerar mensagem ou Combinar.
2. **Convocação pronta.**
   - Nas horas sem gente do dia, o bloco mostra quem costuma rodar nessas horas, sem quem tem restrição ou já está combinado.
   - "Convocar" gera a mensagem de convocação para copiar, com a cidade, o dia e as horas. Depois, quem aceitou é marcado e entra nos combinados em lote.
3. **Dia parecido.**
   - Para o dia futuro, o Calendário acha o dia passado mais parecido: mesmo dia da semana, clima, feriado ou evento e volume de pedidos parecido.
   - Mostra o resultado dele (no prazo, associar na pior hora, cancelados) e "Ver DD/MM".
4. **O que funcionou antes.**
   - Junta os "Como foi o planejamento" da cidade: por tipo de aviso, dia da semana e hora, quantas vezes melhorou o associar.
   - Exemplo: "convocação às 18h nas sextas melhorou 3 de 4 vezes".
5. **Clima por hora.**
   - Faixa de chuva de 16h a 23h no detalhe do dia e a etiqueta "chuva 18h–21h" no mês.
   - Botão "Marcar atenção nessas horas".
6. **Eventos da cidade.**
   - "+ Evento" (monitorador ou moderador) marca nome, dia e hora.
   - O dia ganha a etiqueta. Depois que o dia passa, o Calendário mostra o efeito: pedidos contra o mesmo dia da semana anterior.
7. **Parceiros no dia.**
   - Acordos que vencem no dia.
   - Parceiros que pararam e costumam ter pedidos nesse dia da semana, com Criar contato ou Ver o acordo.
8. **Quem está de plantão.**
   - "+ Plantão" marca o responsável e o sub de cada dia.
   - O aviso de dia de risco sem planejamento vai para quem está de plantão (sem plantão marcado, para o responsável e os subs, como hoje).
9. **Resumo da semana.**
   - Uma página para imprimir ou copiar (semana de segunda a domingo) com:
     - os números contra a semana anterior e a meta (em até 30 min, cancelamentos, entregas, ativos);
     - os dias de risco;
     - o que foi planejado e como foi;
     - os maiores motivos dos atrasos;
     - os dias de risco da próxima semana, com quantos estão sem planejamento.
- No mês, cada dia mostra **no máximo 3 etiquetas novas**. O resto fica no detalhe do dia.
- A cor do dia continua sendo o nível. As funções novas **não mudam os pontos** do dia.

## O que precisa no banco (SQL que o usuário roda no Supabase)

- **A1:**
  - os números dos quadrados com o mesmo período do Monitoramento;
  - "pedidos por ativo" agora e antes;
  - quadrados de aceite: % de aceite acima do alvo, cancelados sem entregador e atrasos por demora no aceite (de `pedidos_resumo` e `pedidos_resumo_cancel`).
- **B:**
  - "parou depois de uma restrição", "última entrega" e "dias que rodou na semana" por entregador;
  - "bairro com demora para associar" para o parceiro;
  - último contato ou acordo do parceiro;
  - associar por dia da semana × hora para o mapa da Cidade, com entregadores ao mesmo tempo × precisava (de `pedidos_resumo_hora` e `ent_suficientes`).
- **D2:** `concluir_atividade` com "quem fez" (corpo inteiro), aviso a essa pessoa e o registro no histórico.
- **D3:**
  - `concluir_atividade` da missão sem motivo obrigatório;
  - `noticias_rapidas` devolve quantos foram aprovados até a missão fechar e se bateu a meta.
- **E:** adicionais e ajustes por ID; combinados cumpridos no mês por ID; horas em que a cidade precisa e ele não está.
- **F:**
  - tabelas `eventos_cidade` e `plantoes` (as duas entram na lista do `drop table` do `schema.sql`);
  - "dia parecido" e "o que funcionou antes" como funções novas;
  - clima por hora (a tabela de clima ganha as horas, buscadas no navegador como hoje);
  - quem volta de restrição por dia.
- Funções novas com `grant execute ... to authenticated`. As internas entram na lista de revogadas.
- Cada função nova ou reescrita do Monitoramento usa a consulta direta das cidades (não `cidade_monitorada`). As listas de cidades vêm de `pedidos_dia`.

## Fica de fora

- A tela de Atendimento (suporte) não muda.
- Vi/Resolvido não vão para as telas do Monitoramento.
- As funções novas do Calendário não mudam as regras de ponto nem os níveis.
- Convocação **não** manda mensagem sozinha: só gera o texto para copiar (a equipe não fala pelo app com o entregador).
- Plantão não é escala de trabalho: só diz para quem vai o aviso do dia.
- Ficha: o entregador não vê nada disso. Sem telefone do entregador.
- O "o que funcionou antes" só conta planejamentos que já têm "Como foi" (dias passados com dados).

## Pronto quando

- Cada "Quando…, então…" acima tem um teste (no `test:pedidos`, `test:tarefas`, `test:casa` ou num teste novo, e no e2e).
- O número de cada quadrado da tela inicial é igual ao número da faixa na tela de destino (teste no e2e com os mesmos dados).
- A tela inicial a 360 px não rola para o lado, e os quadros vizinhos ficam da mesma altura a partir de 1024 px.
- A varredura do e2e passa: sem "null", sem "bloqueio", sem cor fora do `:root`, contraste e axe.
- A ficha abre por `#ficha/<id>`, pela busca e por qualquer nome clicável.
- Prints novos no e2e: tela inicial, cada tela citada com a faixa, ficha e Calendário com as etiquetas.

## Dúvidas abertas

1. Ao encerrar a missão antes da meta, a observação fica **opcional** (proposta) ou continua obrigatória?
2. Com só 1 entregador parado, o quadrado 2 abre direto a ficha dele?
3. "Entregas no mês" volta para a Meta do mês da tela inicial? (Tinha saído na 009z41.)
4. Funções do Calendário: entram as 9, ou só algumas?
5. Plantão: quem pode marcar? Proposta: monitorador e moderador, para qualquer pessoa da cidade.

## Entregas (proposta, cada uma com o SQL dela e publicada depois que o usuário rodar)

1. **0.9.2** (pronta no ramo): Previsão × o que aconteceu, gráfico dos avisos e quadros de planejar em linhas.
2. **0.10.0 Tela inicial que leva às telas certas:** A, B e C.
3. **0.10.1 Tarefas:** D1, D2 e D3.
4. **0.11.0 Ficha do entregador:** E.
5. **0.12.0 Calendário que antecipa:** F, em duas partes:
   - 0.12.0: 1, 2, 3, 5 e 9 (feita em 22/12/2026);
   - 0.12.1: 4, 6, 7 e 8.
