# Spec: Calendário do Monitoramento e planejamento do dia

Interno (não faz parte do app). Montada com o usuário em 12 e 13/12/2026. A prévia está em https://claude.ai/artifact/C2GjySB6sdSaQeoJafFYNq (dados fictícios). As anotações na ordem em que foram pedidas estão em `calendario-anotacoes.md`. **Nada muda no app até o usuário aprovar esta spec.**

## Pedido

Transformar o Calendário do Monitoramento na ferramenta de planejar o dia da cidade. Ele precisa de:
- regras de ponto mais justas;
- um detalhe do dia que diga de onde vem cada número;
- dados de movimento, de entregadores e de parceiros;
- um planejamento que gere combinados, missões e avisos;
- um resumo desse planejamento que chegue a quem precisa: a equipe, o suporte e a gestão.

## Problema

- O ponto de "tempo de entrega pior" sobe por diferenças pequenas, como 1 min, e o dia fica laranja sem motivo prático.
- Os quadrados dos dias têm alturas diferentes.
- No detalhe do dia faltam dados:
  - os pedidos do mês passado e a média saem "—";
  - há uma coluna vazia no dia futuro;
  - "0,0%" de cancelamentos parece erro.
- No detalhe do dia não fica claro de onde vem cada número.
- O planejamento é pequeno demais para o que precisa guardar: combinados, convocação, missões e avisos.
- Hoje só quem planeja vê o planejamento. O suporte não sabe o que esperar do dia.
- Quando ninguém planeja um dia difícil, nada avisa.

## Quem usa

- **Monitorador e moderador das restrições, responsáveis e sub-responsáveis pelas cidades:** planejam o dia, combinam com entregadores e criam missões.
- **Suporte:** vê a semana da cidade e o planejamento, só para ler.
- **Gestão:** vê a bandeira de "missão de cidade" nos dias sugeridos.
- **Toda a equipe:** recebe os avisos gerais que o planejamento gera.

## O que deve acontecer

### 1. Topo do Calendário
- Quando houver um dia de atenção ou pior à frente, o primeiro quadrinho passa a ser **"Próximo dia de atenção"**. Hoje ele é "Próximo dia crítico". Embaixo dele aparece o botão **"Gerar planejamento"** para esse dia.

### 2. Regras de ponto
- **Tempo de entrega:** quando o tempo de entrega piorar, o dia só ganha ponto se a piora passar de **6 min** (decisão do usuário). Estar fora da meta não entra aqui, porque o fator "meta do mês" já dá o ponto dele.
- **Tempo até associar:** ganha até **2 pontos**, um por regra, com o ícone da **ampulheta** e a legenda "demora para associar":
  - +1 quando a média do dia passa de **5 min**;
  - +1 quando a média passa **1,6 min** acima da referência, que é o mesmo dia da semana usado nos outros fatores.
  - Medido em 70 dias (614 dias de cidade):
    - acima de 5 min: 12 dias;
    - +1,6 min: 25 dias;
    - as duas regras juntas: 9 dias;
    - algum ponto: 28 dias (4,6%).
- **Clima, cancelamentos, meta do mês e feriado:** como estão hoje.

### 3. Quadrados do calendário
- Quando o mês é desenhado, **todos os quadrados têm o mesmo tamanho**, mudando o mínimo possível o desenho de hoje.
- Cada dia mostra a cor do nível e até 3 ícones do que deu ponto. O dia com planejamento ganha o ícone de "planejado". O dia sugerido para missão de cidade ganha a **bandeira**.
- **Transição para a regra nova:**
  - O dia cujo nível mudou com a regra nova ganha, no canto de cima, o ícone de histórico numa bolinha clara. Ao passar o mouse: "Antes da regra nova: alto. O tempo de entrega deixou de dar ponto."
  - A legenda ganha a linha "nível mudou com a regra nova".
  - O banco guarda o nível antigo do dia (calculado pela regra de antes) junto com o novo, só para os dias até 4 semanas depois da publicação; passado esse período, o ícone e a linha da legenda somem.

### 4. Detalhe do dia (ao clicar numa data)
- **Cabeçalho:** "Planejar este dia", ao lado do "Fechar", abre o planejamento daquele dia. Quando o dia já tem planejamento, o botão vira "Editar o planejamento" e aparece a faixa "Planejado por Fulano · atenção … · combinados …".
- **Bloco "O que já temos", na coluna da esquerda:**
  - Clima, Tempo de entrega, Cancelamentos e Tempo até associar.
  - O quadro do Tempo até associar mostra também manhã, tarde e noite, com uma barrinha cada.
  - Os pontos aparecem como **ícone no canto do título** de cada quadro, o mesmo ícone do calendário:
    - apagado e com "0" quando não pontua;
    - colorido e com "+1" quando pontua.
  - A regra aparece ao passar o mouse e é lida pelo leitor de tela.
- **Bloco "Movimento da cidade", na coluna da direita:**
  - Uma tabela com o dia, a semana passada, o mês passado e a média de 4 semanas.
  - **Motivos dos problemas**: num quadro só, de onde vieram os atrasos e os cancelamentos.
  - Meta do mês.
- **Previsão para o dia, na largura toda:**
  - **4 quadrinhos numa linha** (pedido do usuário; no celular, 2 por linha), com o rótulo em cima e o valor embaixo, todos na mesma altura: **Pedidos** (em faixa), **Entregadores** (quantos costumam rodar; antes "Entregadores no dia"), **Até associar** e **Atrasos** (faixa da % acima de 30 min; "acima de 30 min" ao passar o mouse);
  - por turno: pedidos, entregadores necessários (pela **regra do tamanho da rota**, abaixo) e o turno em que falta gente.
  - **A Probabilidade para o dia entra aqui** (decisão do usuário): pedidos e atrasos olhando o dia anterior e o mesmo dia da semana passada viram uma linha da Previsão.
- **Correções de dados:**
  - os pedidos do mês passado e a média de 4 semanas passam a vir do banco (`monitor_calendario`);
  - a coluna "Este dia" some no dia futuro;
  - cancelamentos mostram "0 cancelados de 528" no lugar de só "0,0%";
  - "contra a média" passa a mostrar a média.
- **Alinhamento:** as duas colunas terminam na mesma altura. A sobra é dividida nos espaços entre os quadros, sem esticar nenhum.

### 5. Para planejar o dia (quadros abaixo do detalhe, dois a dois)
Cada quadro tem **"Citar no planejamento"** no título (ver o item 7). Em cada par, o último elemento fica no fim do quadro, alinhado com o quadro vizinho. Os títulos são curtos, para o botão caber na mesma linha.
- **Começaram a rodar** (antes "Ativados rodando nesta semana"):
  - aprovados nos últimos 30 dias que fizeram a primeira entrega nesta semana, cada um com as entregas, a 1ª entrega, "Combinar" e "Criar contato";
  - aviso com quantos aprovados nos últimos 30 dias ainda não fizeram a 1ª entrega ("um contato agora ajuda a não perder o cadastro");
  - ao citar, entra como **"Engajamento dos novos entregadores"**: quem começou a rodar e quantos aprovados ainda não entregaram, com a sugestão de chamar para o horário de atenção e acompanhar a 2ª semana.
- **Bons para combinar o dia:**
  - cada entregador com os turnos (Dia todo, Manhã, Tarde, Noite) e **"Combinar"**;
  - a ordem segue o item 6.3.
- **Tarefas agendadas para o dia:** as tarefas com previsão para o dia e as missões da equipe com o andamento.
- **Entregadores novos:**
  - começaram a entregar em 14 dias (contra os 14 anteriores), pararam e saldo de ativos;
  - demanda e tempo até associar;
  - o gráfico "Começaram e pararam por semana" (8 semanas);
  - o veredito "bom" ou "ainda é pouco: continue aprovando", com as aprovações por semana sugeridas;
  - **as aprovações levam em conta a conversão da cidade** (pergunta do usuário; provisória, mas o mais precisa possível com os dados de hoje): aprovações = entregadores ativos que faltam ÷ conversão da cidade. A conversão é calculada assim:
    - **começou a entregar** = 1ª entrega no Tableau em até **14 dias** depois da aprovação (dos aprovados que um dia começam, 94% começam nesse prazo: 20 em até 3 dias, 25 em até 7, 29 em até 14, 30 em até 21, de 31);
    - **fica de fora** quem já entregava antes da aprovação (não é entregador novo);
    - **aprovados recentes também contam**, pela parte que costuma começar até a idade deles: quem foi aprovado há menos de 3 dias e ainda não entregou conta 0,65; de 3 a 6 dias, 0,81; de 7 a 13, 0,94 (quem já começou conta 1). Assim a conta usa todos os aprovados, não só os de mais de 14 dias;
    - **cidade com poucos aprovados é puxada para a média do estado** (e o estado para a média geral), com **peso 5**, que foi o peso que os dados mostraram: as cidades diferem muito entre si (Pernambuco converte bem menos que Sergipe e Bahia). Conta: (começaram + 5 × média do estado) ÷ (aprovados + 5);
    - recalculada a cada envio dos dados; a tela mostra "provisório" e com quantos aprovados foi calculada.
  - Texto: "Em Lagarto, cerca de 6 em cada 10 aprovados começam a entregar em até 14 dias: umas 7 aprovações, 4 por semana." A missão "Aprovar N entregadores" usa o mesmo número;
  - botões "Criar missão: aprovar N entregadores" e "Ver cadastros aguardando";
  - o critério fica em "Como é medido", ao passar o mouse.
- **Ativos nesta semana** (no lugar de "Parceiros que pesam", pedido do usuário), **em blocos como "Bons para combinar o dia"**:
  - quem fez pelo menos uma entrega na semana (terça a segunda) na cidade;
  - cada bloco: nome e ID; "N entregas na semana · X de 7 dias · roda [turno] (horas)"; a linha do **encaixe** ("60% no horário de atenção · encaixa (31 entregas nesse horário)"); os turnos (Dia todo, Manhã, Tarde, Noite) e **"Combinar"**, que somem para quem fica fora do horário;
  - **encaixe** = parte das entregas da semana que caiu no horário de atenção do dia: "encaixa" (50% ou mais), "parcial" ou "fora do horário" (0%); acompanha a faixa escolhida no mapa;
  - ordem: **Mais entregas** (padrão; empate pelo encaixe) ou **Encaixe no horário**; mostra 4 e "Ver todos (N)";
  - no topo: "N entregadores rodaram nesta semana; M costumam entregar no horário de atenção";
  - precisa do resumo por entregador × hora (o mesmo das sugestões, ver Banco).
- **Sem espaço em branco nos pares:** as listas de entregadores (Ativos nesta semana, Bons para combinar, Começaram a rodar) mostram **quantos couberem na altura do quadro vizinho**, e o resto vai para "Ver todos (N)". Na prévia: Ativos mostra 3 (cada bloco tem uma linha a mais, a do encaixe) e Bons mostra 4, e os pares ficam com diferença de cerca de 20 px. Se ainda sobrar alguns pixels, o gráfico "Começaram e pararam por semana" cresce para ocupar a sobra (as barras sobem junto); ele nunca aumenta a altura do próprio quadro, então não abre espaço em branco no vizinho.
  - **Só pode ficar espaço em branco quando a cidade não tem entregadores suficientes para encher a lista** (decisão do usuário). Nesse caso, o quadro menor fica com o espaço no fim, sem empurrar os botões para baixo.
- **Ordem dos quadros (dois a dois, alturas parecidas):** Ativos nesta semana | Entregadores novos; Bons para combinar | Começaram a rodar; Tarefas agendadas na largura toda. A Probabilidade não tem quadro próprio: os atrasos previstos e a comparação com ontem e com a semana passada ficam dentro da Previsão para o dia.
- **Guardado para depois:** oferta × procura por hora (`guardado/oferta-por-horario/`).

### 6. Planejamento do dia (um quadro só, na largura toda)
Ordem: Combinar com entregadores → Missão para o dia → Avisos para a equipe → Observação → Salvar. As partes são separadas por linhas finas, sem cartões dentro de cartões.

#### 6.1 Combinados × mensagem de convocação (são coisas diferentes)
- **Combinados:** entregadores acionados antes, um a um, que toparam rodar no dia.
- **Mensagem de convocação:** mensagem no grupo de WhatsApp dos entregadores (ou comunicação parecida), pedindo gente para o horário de atenção.

#### 6.2 Combinar com entregadores
- **Sugestão de quantos combinar:** é o número **a mais** do que costuma rodar.
  - Cálculo: entregadores necessários no pico do turno mais cheio pela **regra do tamanho da rota** menos a média dos que rodaram nesse horário nas últimas 4 vezes do mesmo dia da semana.
  - **Começo do resumo por hora** (decisão do usuário): enquanto não há 4 semanas, a média usa as semanas que já existem (1 a 3), e o texto diz quantas: "nas últimas 2 quartas". Com nenhuma semana ainda, o quadro mostra "Ainda sem histórico por hora nesta cidade: aparece depois do primeiro envio de dados" e os avisos que dependem da hora (rotas grandes) não saem. O tempo até associar não depende do resumo novo e vale desde o começo.
  - **Regra do tamanho da rota** (no lugar dos "2,5 pedidos por entregador", pedido do usuário): o tamanho da rota é quantos pedidos saem juntos com o mesmo entregador (a mesma regra de "rota com vários pedidos" do Monitoramento). Com rotas de até **1,25 pedido em média** na hora, o atraso fica no normal; acima disso sobe (ver a conferência). Os horários a olhar são os que mais têm rotas grandes naquele dia da semana; neles, entregadores necessários na hora = pedidos previstos na hora ÷ 1,25 ÷ rotas que cada entregador faz por hora naquele horário (tirado do histórico da cidade). Na tela: "No pico das 19h, as rotas estão saindo com 1,4 pedido em média: faltam entregadores para baixar para 1,25".
  - Texto: "+6 entregadores · a mais do que costuma rodar: no pico da noite precisa de 24 ao mesmo tempo e, nas últimas 4 quartas, rodaram 18".
- **"Serão convocados":** o número fica editável.
- **Horário sugerido para combinar:** os horários daquele dia da semana em que **mais saem rotas com vários pedidos** (pedidos por rota acima de 1,25 nas últimas 4 vezes), porque é ali que falta entregador (pedido do usuário). Ex. (Lagarto, dados de dez/2026): domingo às 19h as rotas saem com 1,69 pedido e 35% das entregas passam de 30 min. Se nenhum horário passa de 1,25, vale o horário com mais atrasos do item 6.5.
- **Lista "Combinados com entregadores":** mostra **só os combinados**.
  - O contador diz "N combinados · N com valor · faltam N".
  - **O "faltam" só aparece aqui, para quem planeja.**
- **Campo do ID:** ao focar, abre os **"Mais indicados para [dia], das Xh às Yh"** (item 6.3), filtrados pelo que se digita. Escolher um, ou digitar um ID e apertar Adicionar/Enter, abre o preenchimento do combinado.
- **Preenchimento do combinado:** é o mesmo caminho para o "Combinar" dos quadros de cima e para o campo do ID.
  - "Combinado para qual turno?": Dia todo 10h às 23h, Manhã 10h às 14h, Tarde 14h às 18h, Noite com o horário para combinar. Vindo dos quadros de cima, o turno já vem marcado.
  - O horário "das/até".
  - **"O combinado envolveu valor"**: valor em R$ e forma (fechado no turno, por hora, por entrega, garantia mínima no turno). **O combinado com valor não vira adicional sozinho**: o adicional de hoje pede o código do pedido e a entrega, que o "por hora" e a "garantia mínima" não têm. No dia seguinte, quem combinou recebe na Minha fila o lembrete "Registrar o adicional combinado com NOME (R$ X, forma)", que abre o Registrar adicional com o ID preenchido; "Feito" ou "Não foi preciso" fecha o lembrete. Editar o valor antes do dia muda o lembrete; tirar o combinado apaga.
  - "Confirmar combinado" e "Cancelar". Cancelar tira da lista quem ainda não foi confirmado.
- **Cartão de cada combinado:**
  - nome, ID, turno e horário;
  - SLA, entregas em 30 dias, quando costuma rodar, bairro com mais pedidos e última entrega;
  - "novo" com a data da aprovação;
  - aviso de restrição, dizendo se ela termina a tempo do dia;
  - "Combinado por Fulano hoje às HH:MM";
  - valor e forma, se houver;
  - botões Copiar ID e Tirar.
  - Sem entregas no Tableau, mostra: "Sem entregas no Tableau nos últimos 30 dias".
  - **Telefone nunca aparece** (LGPD).

#### 6.3 Ordem das sugestões de entregadores (horário, quantidade e SLA)
Vale para os "Mais indicados" do campo do ID e para o quadro "Bons para combinar o dia".
- **Nota de encaixe (proposta):**
  - 50% = entregas no horário que o dia precisa, nos últimos 30 dias, comparadas com quem mais fez;
  - 30% = SLA, de 80% a 100%;
  - 20% = parte das entregas dele que cai nesse horário.
- O SLA de quem fez poucas entregas é **puxado para a média das cidades (hoje 94%)**, com peso de 20 entregas. Assim, um novo com 3 entregas e 100% não passa na frente de quem fez 41 com 94%.
- **Na tela:**
  - a etiqueta "encaixe ótimo" (nota ≥ 0,70), "bom" (≥ 0,45) ou "fraco";
  - o porquê: "41 entregas das 19h às 22h · 180 em 30 dias · SLA 94%";
  - o título diz o horário usado: o de atenção escolhido ou, sem escolha, o pico do dia.
- **Fica de fora da lista:** quem já está combinado, quem tem restrição que não termina antes do horário e quem está com restrição preventiva (não tem fim). Digitar o ID de alguém assim no campo continua possível: o cartão mostra o aviso da restrição.

#### 6.4 Missão para o dia
- **Para a equipe:** botões de sugestão com o motivo escrito no próprio botão.
  - "Sugerir missão: aprovar N entregadores em CIDADE · Motivo: faltam N dos M sugeridos (X já combinados)"
  - Com todos combinados, a sugestão vira "confirmar os combinados no dia".
  - Clicar cria a missão da equipe, sem prazo e com o motivo na descrição. Ela aparece em Tarefas para hoje e na Minha fila. "Desfazer" fica disponível logo depois.
- **Buscar entregadores (tarefa para o responsável):** "Sugerir tarefa: buscar entregadores para as Xh às Yh · Motivo: é o horário com mais atrasos nas [dia da semana] (N% dos atrasos do dia)".
  - **Só aparece quando há horários marcados** no mapa de "Avisos para a equipe"; o horário e a % são os marcados. Sem horário marcado, o botão não aparece.
  - Clicar cria a tarefa **Buscar novos entregadores** (cidade e os horários marcados, motivo na descrição) **pedida ao responsável pela cidade**, como tarefa pessoal (regra de 24 horas da 0.2.0): aparece só na Minha fila dele, em "Esperando seu aceite"; sem aceite em 24 horas, vai para a equipe. Se quem planeja é o próprio responsável, já nasce aceita. Não é missão da equipe.
  - Texto embaixo do botão: "Vai para NOME, responsável por CIDADE, como tarefa pessoal de Buscar novos entregadores: tem 24 horas para aceitar; sem aceite, a tarefa vai para a equipe." Depois de clicar: "Tarefa pedida a NOME: Buscar novos entregadores · CIDADE · Xh às Yh", com "Desfazer".
  - Cidade sem responsável: o botão não aparece (fica o aviso de cidade sem responsável que a tela já mostra).
- **Para a gestão:** "Sugerir missão de cidade para a gestão", com o motivo (nível, previsão de pedidos, horário com falta de entregadores).
  - **Não cria tarefa:** o Comunique não controla as missões do aplicativo. Só marca o dia com a **bandeira** no calendário e no detalhe. "Desfazer" tira a marca.
  - Usa o mesmo `missao` de `planejamentos_dia.acoes`, que já existe.
  - **Não aparece no resumo do planejamento** (decisão do usuário).

#### 6.5 Avisos para a equipe
- **Faixa clicável com as horas do dia da semana:**
  - mostra a % de atrasos das últimas 4 vezes, com as cores do mapa da Cidade;
  - embaixo de cada hora, o tamanho médio das rotas ("1,7"), em destaque quando passa de 1,25: são os horários de rotas grandes, os primeiros a escolher;
  - clicar nas horas escolhe o período, da menor à maior hora clicada;
  - aparece "Das Xh às Yh · N% dos atrasos".
- **Opções:**
  - **Mensagem de convocação:** cria um aviso geral de 2 horas lembrando a equipe de mandar a mensagem no grupo, com o horário e quantos pedir.
  - **Atenção na cidade:** aviso geral de atenção, sem falar de convocação.
  - **"Usar no combinar com entregadores":** leva o horário para o item 6.2.
- Os dois avisos podem sair juntos, e os textos fazem sentido sozinhos e juntos.
- "Avisos gerais que vão sair" fica numa seta para expandir, com o número de avisos.

#### 6.6 Salvar
- Ao salvar, aparecem logo abaixo o **resumo do planejamento** (item 8) e **"Onde este planejamento aparece"** (item 9).
- **Duas pessoas no mesmo dia:** cada combinado e cada citação é gravado em separado (adicionar ou tirar um não regrava os outros); atenção, convocação e observação guardam quem mudou por último e quando ("Atualizado por Fulano às HH:MM").
- **Dia que já passou:** abre só para ler ("Planejamento de DD/MM"), sem "Planejar este dia" nem "Editar".
- **Quem planeja:** monitorador e moderador das restrições (como o `salvar_planejamento` de hoje). Responsável e sub-responsável planejam quando têm um desses papéis.

### 7. Citar no planejamento
- **Onde fica o botão:** no título de Movimento da cidade, Previsão para o dia, Começaram a rodar, Bons para combinar o dia, Tarefas agendadas, Entregadores novos e Ativos nesta semana.
- **Como funciona:** o botão liga e desliga, e o texto muda para "Citado no planejamento".
- **O que grava:** cada quadro citado entra em **"Trabalhado para esse dia"** com uma frase gerada dos números do quadro naquele momento. A frase fica gravada e não muda depois.
- **O que aparece ao tocar na etiqueta** (no resumo e no quadro da semana do suporte): a frase e, embaixo, os números do quadro gravados naquele momento, um por linha ("rótulo · valor"):
  - **Movimento da cidade** (o mesmo dia da semana passada): pedidos, entregues em até 30 min, pior horário com a % de atraso, de onde veio o atraso, tempo até associar.
  - **Previsão para o dia** (com a probabilidade dentro): pedidos previstos, pico, entregadores ao mesmo tempo no pico (e quantos costumam rodar), atrasos e cancelamentos previstos, com qual dia se parece.
  - **Começaram a rodar** (citado como "Engajamento dos novos entregadores"): cada entregador com as entregas e a 1ª entrega, quantos aprovados ainda não entregaram e a sugestão de engajamento.
  - **Bons para combinar o dia:** cada entregador com o turno, o SLA e as entregas em 30 dias.
  - **Tarefas agendadas para o dia:** cada tarefa com o motivo, com quem está e a situação; a missão da equipe com o andamento ("2 de 5 aprovados").
  - **Entregadores novos:** começaram a entregar (e antes), pararam, saldo, demanda, conversão da cidade e as aprovações sugeridas.
  - **Ativos nesta semana:** os primeiros da ordem escolhida com as entregas e a % no horário, e quantos costumam entregar no horário de atenção.
- No celular, rótulo e valor ficam um embaixo do outro.

### 8. Resumo do planejamento
- **Cabeçalho:** "Resumo do planejamento · [dia]", o nível numa pílula colorida e "salvo por Fulano às HH:MM".
- **Números (4 quadros de altura parecida + a faixa "Fique de olho em"):**
  - **Combinados:** o número e "N com valor".
  - **Atenção na cidade:** o horário e, embaixo, a mensagem de convocação ("mensagem de convocação às 17h, no grupo · pedindo N", ou "sem mensagem de convocação").
  - **Missão da equipe:** "Aprovar N entregadores" e, embaixo, "X por dia até [véspera do dia]" (N dividido pelos dias que faltam).
  - **Fique de olho em:** sai dos quadros e vira uma faixa na largura toda, logo abaixo deles, com a mesma regra do quadro do suporte (item 10): só o que está fora do normal, ou "Nada fora do normal · …" numa linha.
  - **Avisos que vão sair.**
  - Sem "faltam" e sem missão de cidade.
- **Entregadores combinados** ("já acionados por você ou pela equipe"), **em lista** (decisão do usuário): uma linha por entregador com o nome, o horário combinado e "cobre a atenção", "cobre parte" ou "fora da atenção". O **ícone de moeda** fica ao lado do nome de quem tem valor combinado, no lugar do valor em reais.
- **Trabalhado para esse dia:** aparece sempre. Etiquetas com o nome dos quadros citados; clicar numa abre a frase logo abaixo. Sem nenhum citado: "Nenhum quadro citado ainda. Use “Citar no planejamento” nos quadros acima para registrar no que você está trabalhando."
- **Observação.**
- **Botões:** "Editar o planejamento" e "Copiar resumo".

### 9. Onde o planejamento aparece
Logo abaixo do resumo, uma miniatura de cada tela que muda, mostrando como muda:
- **Calendário:** o dia ganha o ícone de planejado e, se houver, a bandeira.
- **Detalhe do dia:** a faixa "Planejado por …" e o botão "Editar o planejamento".
- **Tarefas para hoje, no próprio dia:** "Hoje tem planejamento em [cidade]", com a atenção e os combinados, sem o "faltam".
- **Tela do suporte:** o dia na semana com o ícone de planejado.
- **Minha fila:** a missão da equipe, quando houver.
- **Avisos da equipe:** o aviso geral na hora marcada, quando a convocação está ligada.
- **Gestão:** a bandeira da missão de cidade, quando sugerida.

### 10. Tela inicial do suporte: a semana da cidade
- **Onde e para quem:** no Atendimento, num **quadro separado** (decisão do usuário). Ordem da coluna da esquerda: quadro do ID → **Avisos gerais** → **A semana em [cidade]** → **Valor do bairro** (hoje os Avisos gerais ficam depois do Valor do bairro; passam para cima). É só leitura: o suporte não edita nada.
- **Por enquanto o suporte só vê este quadro da semana** na tela inicial; o Calendário inteiro fica para depois (decisão do usuário). "Ver o calendário" sai do quadro até lá.
- **Quadro do ID mais fino** (pedido do usuário, vale para o Atendimento de hoje): o rótulo pequeno "ID do entregador" no lugar do título numerado "1 Qual o ID do entregador?", o campo com borda de 1 px e letra de tamanho normal (hoje é 22 px com borda grossa), o botão "Com restrição agora" do mesmo tamanho do campo e, embaixo, a frase "Mostra o cadastro, a restrição e o que dá para fazer com esse entregador.". Comportamento igual ao de hoje.
- **"Avisos gerais" mais fino** (pedido do usuário, mesmo jeito do ID e do Valor do bairro; comportamento igual ao de hoje):
  - título "Avisos gerais" com o link "+ Fazer um aviso" à direita (no lugar do botão grande embaixo);
  - cada aviso numa linha: à esquerda até quando fica ("até 19h", em âmbar); à direita o texto e, pequeno embaixo, quem fez e quando ("Ana · há 20 min"); linhas separadas por um fio, sem cartões;
  - sem aviso: uma linha discreta "Nenhum aviso agora." (sai o "Quer fazer um aviso agora? Aproveita que tá vazio.");
  - ao clicar em "+ Fazer um aviso", o formulário abre no próprio quadro, abaixo dos avisos: campo "Aviso" com borda de 1 px (cresce com o texto), "Fica na tela por" com as durações de hoje em pílulas pequenas (15 min, 30 min, 1 h, 2 h, 4 h, 8 h, 12 h, 24 h; 2 h marcado), "Publicar aviso" e o link "Cancelar".
- **"Valor do bairro" mais fino** (pedido do usuário, mesmo jeito do quadro do ID; comportamento igual ao de hoje):
  - sem a caixa tracejada dentro do quadro: Cidade e Bairro lado a lado, rótulos pequenos, campos com borda de 1 px e letra normal;
  - o resultado numa linha: "Povoado Alto · R$ 12,99 para o entregador", com "valor R$ 14,99 − taxa do log R$ 2,00" pequeno embaixo;
  - a caixinha "Comparar com o bairro do pedido" vira um link "+ Comparar com o bairro do pedido" ("− Tirar a comparação" quando aberto); aberto, o 1º campo passa a se chamar "Bairro onde entregou" e aparece "Bairro que o cliente colocou no pedido" na largura toda;
  - o ajuste numa faixa verde clara: "Ajuste: R$ 5,50 a mais para o entregador" (ou "Mesmo valor: sem ajuste." / "O bairro do pedido paga mais: sem ajuste.");
  - no celular, Cidade e Bairro um embaixo do outro.
- **"Seus registros" mais enxuto, continua na coluna da direita** (pedido do usuário):
  - os três números numa linha de texto: "0 hoje · 20 na semana · 0 esperando dados" (o "esperando" explica ao passar o mouse);
  - cada registro em **uma linha só**, cabendo na coluna lateral: tipo, ID encurtado (4 primeiros…4 últimos) com o ícone de copiar, situação curta em etiqueta ("Aprovado", "Novo contato"; a situação inteira ao passar o mouse) e a hora ("ontem 17:47");
  - mostra os 3 mais recentes e "Ver todos (N)" abre o resto ali mesmo.
- **"A semana em [cidade]":**
  - **Lista de cidades por ordem de atenção** (pedido do usuário): ao abrir a escolha da cidade, primeiro o grupo "Atenção hoje" (nível de hoje do pior para o melhor; empate pelo pior nível da semana, depois o nome), com o nível ao lado ("Lagarto · alto hoje"); depois "Outras cidades", na mesma ordem pelo pior nível da semana. O campo mostra só a cidade escolhida e o nível, sem vazar a largura.
  - **"Atenção hoje:"** ao lado do título (pedido do usuário; na coluna estreita desce para a linha de baixo): uma etiqueta por cidade com atenção em algum momento de hoje (nível atenção ou pior, ou um horário com mais problema), com o horário ("Lagarto 19h–22h"). Cidade com planejamento: etiqueta verde com o ícone de planejado; sem planejamento: etiqueta âmbar com o ícone de alerta (ao passar o mouse: "Com planejamento · atenção das 19h às 22h"). Ordem por atenção, a mesma da lista de cidades. Clicar troca a cidade da semana. Sem nenhuma cidade em atenção, mostra "Nenhuma cidade em atenção hoje". Vale para todas as cidades da Regras de equipe.
  - 7 dias (hoje e os 6 seguintes), com a cor do nível e até 3 ícones; o dia com planejamento mostra o ícone de planejado;
  - a cidade é a escolhida da última vez, guardada no navegador; na 1ª vez, é a cidade em que o suporte mais registrou;
- **Ao clicar num dia, ou usar as setas:**
  - o nível, os pontos e o porquê;
  - pedidos previstos, entregadores, horário mais cheio e tempo até associar, em 4 quadrinhos com os valores na mesma altura;
  - **o clima fica dentro do quadrinho "Horário mais cheio"** (pedido do usuário), embaixo do horário, com o ícone (sol, nuvem ou chuva) e o texto ("Chuva fraca à tarde"); não tem linha própria;
  - no dia de hoje, aparece "hoje" no lugar de "previsão".
  - **botão "Reduzir"** no título do dia (pedido do usuário): deixa só o título, o nível e a linha dos pontos (com "· com planejamento" quando houver); vira "Ver detalhes" para abrir de novo. Trocar de dia mantém reduzido. A escolha fica guardada no navegador de cada pessoa.
- **Com planejamento**, "Planejamento do dia · por [quem]" mostra:
  - **3 quadros lado a lado e, embaixo, a faixa "Fique de olho em" na largura toda** (pedido do usuário: nada de quadro alto ao lado de quadros curtos com espaço em branco; o que tem tamanho variável vai para uma faixa própria):
    - **Atenção na cidade:** o horário e, embaixo, "mensagem de convocação às 17h, no grupo".
    - **Combinados:** quantos são e o horário de cada um ("Carlos M. · 19h às 22h"), sem valor.
    - **Missão da equipe:** com "X por dia até [véspera]" quando é de aprovar.
    - **Fique de olho em** (a faixa): um item por linha, "valor · nome · por que está fora"; só o que está fora do normal, com o motivo. O normal é a média do mesmo dia da semana nas 4 semanas anteriores (com menos semanas, as que houver), o mesmo normal dos avisos dos itens 11 e 12.
      - **tempo até associar:** **2 min ou mais**, desde que esteja pelo menos 0,5 min acima do normal da cidade (decisão do usuário: limite de 2 min; a condição do normal evita marcar todo dia numa cidade que sempre demora), **só em dia com 50 pedidos ou mais** (cidade pequena tem média instável). Nos dados: 8% dos dias marcados, 78% deles com atraso a mais. Texto: "2,2 min · Tempo até associar · 2 min ou mais · +0,8 min sobre o normal";
      - **rotas grandes:** um horário com **30 pedidos ou mais** em que **25% ou mais** dos pedidos saem com entregadores levando 3 ou mais (com 15%, quase todo dia teria horário marcado). Horários seguidos viram uma faixa só ("das 19h às 21h"). Texto: "31% · Rotas grandes das 19h às 21h · dos pedidos saem com entregadores levando 3 ou mais; nessas rotas 27% atrasam (sozinho: 9%)";
      - entregadores ativos e entregas por entregador **não marcam mais** o "Fique de olho": nos dados reais não separam os dias com atraso. Continuam só como informação no detalhe do dia.
      - Sem nada fora do normal, o quadro mostra "Nada fora do normal".
  - **Trabalhado para esse dia:** etiquetas; tocar numa abre a frase dela logo abaixo, porque no celular não há "passar o mouse".
  - **Combinados:** em lista, como no resumo (pedido do usuário): uma linha por entregador com o nome, o horário ("19h às 22h") e se "cobre a atenção", "cobre parte" ou está "fora da atenção"; sem valor. Sem combinados: "Nenhum entregador combinado ainda."
  - **Avisos que vão sair**, em cartões com a hora em destaque.
  - **Observação**, em destaque.
  - "Dúvidas sobre o dia: fale com [nome]".
- **Sem planejamento:** mostra "Sem planejamento para este dia." Depois do aviso do item 11, acrescenta "O responsável pela cidade foi avisado."

### 11. Aviso ao responsável quando o dia não tem planejamento
- **Quando avisa:** o dia não tem planejamento e tem pelo menos uma destas coisas:
  - nível atenção ou pior;
  - um horário com mais problema (atrasos ou cancelamentos acima do normal no mapa do dia);
  - algum item do "Fique de olho em" fora do normal.
- **Só nas cidades da Regras de equipe**, com os mesmos limites do "Fique de olho em" (50 pedidos no dia para o tempo até associar; 30 pedidos no horário para as rotas grandes).
- **Para quem:** o responsável pela cidade e os **sub-responsáveis**. Sem responsável, vai para os moderadores. Quem cuida de várias cidades recebe **um aviso só por rodada**, juntando as cidades ("Lagarto 19h–21h · Itabaiana 18h–20h").
- **Quando sai:** **1 hora antes** de começar o horário com mais problema, no próprio dia. Exemplo: horário das 19h às 22h, aviso às 18h.
  - Um aviso por dia e cidade. Com dois horários, vale o primeiro.
  - Se o planejamento for feito antes, o aviso não sai. Planejamento só com observação conta como planejado para o responsável (ele já olhou o dia).
  - **Só para hoje e até as 21h** (decisão do usuário): aviso que sairia depois das 21h não sai. O horário avisado fica gravado na hora em que o aviso é decidido; um envio de dados depois não muda o aviso nem manda outro.
  - Se o aviso sai atrasado (ninguém com o Comunique aberto), ele sai enquanto o horário não acabou e o texto diz o horário, nunca "daqui a 1 hora".
  - A marca de "já avisado" é gravada no banco antes do aviso (por dia, cidade e tipo), para várias pessoas com o app aberto não mandarem dois.
- **O que diz:** não fala que falta planejamento. Exemplo: "Lagarto, hoje das 19h às 21h: horário com mais problema. 31% dos pedidos saem em rotas de 3 ou mais." Só entram os indicativos fora do normal.
  - O botão **"Verificar dia"** abre o detalhe do dia, para incentivar o responsável a registrar o que está verificando e no que está trabalhando.
- **Como chega:** aviso pessoal, que não se silencia, com som de nível 3.

### 12. Aviso ao suporte nos dias fora da curva
- **Quando avisa:** o dia não tem planejamento e tem um horário **muito** fora da curva. O limite é maior que o do responsável, para não virar aviso diário. Proposta:
  - nível alto ou pior;
  - tempo até associar de **3 min ou mais**, pelo menos 1 min acima do normal (4% dos dias com 50 pedidos ou mais);
  - ou rotas grandes: 30% ou mais dos pedidos de um horário saindo com entregadores levando 3 ou mais.
- **Quando sai:** junto com o aviso do responsável, com as mesmas regras de horário (só hoje, até as 21h, uma vez por dia e cidade) e os mesmos mínimos de pedidos; só nas cidades da Regras de equipe. Várias cidades na mesma rodada viram um aviso só.
- **Para quem:** todo o suporte (decisão do usuário).
- **O que diz:** "Lagarto, hoje das 19h às 22h: fique de olho. …", com o botão "Ver o dia", que abre o quadro da semana.
- **Como chega:** aviso da cidade, com som de nível 2. O suporte pode silenciar.
- **Com planejamento:** o suporte não recebe esse aviso, porque o planejamento já está no quadro da semana dele. Planejamento só com observação **não** desliga o aviso ao suporte (não diz nada do horário).

### Regra de alinhamento (vale para todas as telas desta spec)
- Quadros lado a lado têm conteúdo de tamanho parecido: texto curto (a cidade sai do nome da missão, "convocação às 17h, no grupo" no lugar de "mensagem de convocação…").
- O que tem tamanho variável (listas, "Fique de olho em") vai numa faixa própria na largura toda, nunca num quadro ao lado de quadros curtos.
- Em coluna estreita, as listas quebram em duas linhas em vez de espremer (ex.: Seus registros: tipo e ID em cima; situação e hora embaixo).

### Casos de borda (textos)
- **Cidade sem responsável:** o detalhe do dia mostra "Lagarto ainda não tem responsável" com "Pedir para ser responsável"; o aviso do item 11 vai para os moderadores; a sugestão de buscar entregadores não aparece.
- **Cidade ou dia sem dados do Tableau:** "Ainda não chegaram os pedidos deste dia" (dia passado) ou "Sem histórico suficiente para prever" (dia futuro); sem avisos.
- **Todas as cidades:** só o calendário e o detalhe somados (como hoje); sem planejar, sem citar, sem combinar e sem "Fique de olho em": "Escolha uma cidade para planejar o dia".
- **Feriado:** o detalhe mantém o aviso de hoje ("a comparação pode enganar") e o "Fique de olho em" diz "dia de feriado: o normal pode não valer".
- Todos os textos montados pelo banco passam por `texto_restricao` e o teste confere que não há emoji nem a palavra "bloqueio".

## Banco (o que muda)

- **`monitor_calendario`:**
  - passa a devolver os pedidos do mês passado e a média de 4 semanas;
  - passa a devolver a média e a referência do tempo até associar, por dia e por turno;
  - aplica as regras novas do tempo de entrega e da associação (até 2 pontos);
  - devolve a previsão por turno e os entregadores que costumam rodar no pico.
- **Resumo novo por cidade × dia × hora** (`pedidos_resumo_hora` ou equivalente), calculado no envio antes da limpeza: pedidos, rotas (saídas), entregadores distintos, pedidos por rota e atrasos. Alimenta a regra do tamanho da rota e as sugestões por horário.
- **`planejamentos_dia`** ganha:
  - citações e combinados em tabelas próprias (`planejamento_citados`: dia, cidade, quadro, frase, quem; `planejamento_combinados`: dia, cidade, ID, nome, turno, de, até, valor, forma, quem, quando), com funções de adicionar e tirar, para duas pessoas não apagarem o trabalho uma da outra;
  - os planejamentos já gravados passam `convocar` e `acoes` para os campos novos na migração;
  - `convocacao` (horário, quantos);
  - `atencao` (horário);
  - a marca de missão de cidade, que continua em `acoes`.
- **Função de leitura da semana para o suporte**, `semana_cidade(p_cidade)` ou equivalente: o planejamento sem os valores, liberado para todos os papéis da ativação e das restrições (só cidades da Regras de equipe).
- **Detalhe do dia numa função própria** (`detalhe_dia_calendario` ou equivalente), chamada só no clique: o `monitor_calendario` já passou do tempo limite antes e não pode crescer. Índices por cidade, dia e hora nos resumos novos.
- **Lembrete do adicional combinado:** gerado pela rotina de 5 min no dia seguinte ao combinado com valor.
- **Nível antigo** guardado para os dias da transição (item 3).
- **Sugestões de entregadores:** entregas por entregador × horário, por cidade, nos últimos 30 dias (`pedidos_resumo_entregador` hoje não guarda a hora). Precisa de um resumo novo por entregador × hora, calculado no envio: cerca de 7.400 linhas e 1 MB por semana; com a guarda de 70 dias dos resumos, uns 10 MB. O banco tem hoje 182 MB de 500 MB (o que mais pesa é o `pedidos_log`, 103 MB).
- **Entregadores ativos nesta semana:** usa o mesmo resumo por entregador × hora (entregas da semana, dias rodando, horas de costume, entregas no horário de atenção).
- **Parceiros que pesam:** saiu (o quadro foi trocado pelos entregadores ativos); o resumo por loja × hora não é mais necessário nesta spec.
- **Avisos dos itens 11 e 12:**
  - função chamada pela rotina de 5 min do front;
  - marca de "já avisado" por dia, cidade e tipo, gravada antes de mandar (não duplica com várias pessoas com o app aberto);
  - sem cron: se ninguém estiver com o Comunique aberto na hora, o aviso sai na próxima vez que alguém abrir, enquanto o horário não acabar.
- Todas as funções do Monitoramento usam a consulta direta de cidades, não `cidade_monitorada`, conforme a regra da 009z26.

## Fica de fora (por enquanto)

- Oferta × procura por hora (guardado).
- Telefone de entregador em qualquer lugar.
- Criar ou controlar missão no aplicativo do entregador: a missão de cidade é só uma marca.
- O suporte editar o planejamento.

## Pronto quando

- Cada "quando…, então…" acima tem um teste:
  - **banco (`test:pedidos`):** regras de ponto, sugestões, avisos dos itens 11 e 12, função do suporte;
  - **e2e:** calendário com quadrados iguais, detalhe, citar, combinar, resumo, quadro do suporte, sem nada vazando a 360 px e sem "null"/"NaN" na tela.
- Os números de "Fique de olho em" e dos limites dos avisos foram conferidos nos dados reais antes de fechar.
- Todo dia cujo nível antigo é diferente do novo mostra o ícone de "nível mudou" nas 4 semanas da transição, e nenhum dia mostra depois disso.
- Testes também para: duas pessoas adicionando combinados ao mesmo tempo (nenhum some), aviso que não duplica com duas chamadas seguidas, aviso que não sai depois das 21h, `semana_cidade` sem valores para o suporte, casos de borda (sem responsável, sem dados, Todas as cidades, feriado) e o detalhe do dia com o volume de hoje abaixo de 1 s no Postgres local.

## Conferência nos dados reais (13/12/2026)

Consultas só de leitura no Supabase: 438 dias de cidade (14 cidades da Regras de equipe, 30/10 a 09/12), cada dia comparado com o mesmo dia da semana nas 4 semanas antes. "Dia ruim" = % de entregas acima de 30 min pelo menos 3 pontos pior que o normal; no geral, 19% dos dias são ruins.

| Regra | Dias marcados | Desses, dias ruins |
|---|---|---|
| Tempo até associar > 5 min ou +1,6 min | 3,9% | 71% |
| Entregadores ativos −10% (sozinho) | 18,9% | 25% |
| Entregas por entregador +10% (sozinho) | 27,6% | 21% |
| Regra antiga do "Fique de olho" (as três com 10%) | 38,8% | 25% |
| Regra intermediária do "Fique de olho" (associar > 5 ou +1,6; ou ativos −10% / entregas +15% com associar +0,5), substituída | 7,3% | 63% |
| Regra antiga do suporte (20% e 3 min) | 20,5% | 26% |
| Regra intermediária do suporte (associar > 5 ou +3; ou ativos −20% / entregas +20% com associar +1), substituída | 3,2% | 79% |

- **Conclusão:** entregadores ativos e entregas por entregador, sozinhos, marcavam muitos dias (quase 4 em 10) sem atraso a mais; o que separa os dias ruins é o tempo até associar, e por horário, o tamanho das rotas. **As regras de agora** (ver "onde começa a afetar" e "Rotas grandes" abaixo): "Fique de olho" e aviso ao responsável = associar 2 min ou mais (e 0,5 acima do normal) ou rotas grandes em 25% dos pedidos do horário (horários com 30 pedidos ou mais); aviso ao suporte = associar 3 min ou mais (e 1 acima do normal) ou rotas grandes em 30%. Os dois limites do tempo até associar valem só em dias com 50 pedidos ou mais: na revisão de 13/12 (428 dias com 50+ pedidos) o do responsável marcou 8% dos dias (78% ruins) e o do suporte 4%; sem esse mínimo, cidades pequenas marcavam um dia em cada quatro.
- **Sugestões de entregadores:** puxar o SLA de quem fez poucas entregas para a média melhora a previsão do SLA da semana seguinte (correlação 0,59 → 0,65; erro médio 4,9 → 4,6 pontos). Quem fez menos de 10 entregas teve 94% no período e 89% na semana seguinte: o número bruto engana. A média certa hoje é 94%, não 90%. O peso do horário (50%) e da parte das entregas no horário (20%) só podem ser conferidos depois do resumo por entregador × hora.
- **Tamanho da rota (no lugar dos 2,5):** nos últimos 9 dias (todos os pedidos ainda estão no banco), por cidade × hora:

  | Pedidos por rota na hora | Horas | % acima de 30 min |
  |---|---|---|
  | 1,0 a 1,1 | 131 | 8,2% |
  | 1,1 a 1,25 | 151 | 8,2% |
  | 1,25 a 1,4 | 127 | 11,9% |
  | 1,4 a 1,6 | 54 | 16,1% |
  | 1,6 a 2,0 | 25 | 22,7% |
  | 2,0 ou mais | 9 | 35,8% |

  Na média, as rotas saem com 1,2 pedido (pico de 1,31 às 12h). Até 1,25 o atraso não muda; daí para cima ele sobe a cada faixa. Por isso o limite é **1,25** e "2,5 por entregador" sai da spec. Precisa de um resumo novo por cidade × hora (pedidos, rotas, entregadores, atraso), calculado no envio dos dados, porque os pedidos sem sinal são apagados depois de 7 dias.
- **Tempo até associar, onde começa a afetar** (diferença para o normal → % de dias ruins): menos de 0,25 min 12% (331 dias); 0,25 a 0,5 min 28% (43); 0,5 a 1 min 35% (37); 1 a 1,6 min 75% (12); 1,6 min ou mais 73% (15). O atraso começa a subir em +0,25 e fica claro em +1. **Pelo valor do dia** (622 dias de cidade, mediana 1,0 min): menos de 1 min 10% de dias ruins; 1 a 1,5 min 21%; 1,5 a 2 min 29%; 2 a 3 min 35%; 3 a 5 min 62%; 5 min ou mais 71%. Regras testadas: "2 min ou mais" sozinho marca 21% dos dias com 51% de acerto (pega cidades que sempre demoram); **"2 min ou mais e 0,5 acima do normal" marca 13% com 67%** (a escolhida); "3 min e 1 acima do normal" marca 8% com 74% (a do suporte). Entregadores ativos abaixo do normal e entregas por entregador acima do normal não mudam a % de dias ruins em nenhuma faixa (16% a 29%): saem como gatilho.
- **Rotas grandes, por pedido** (o `pedidos_log` guarda 35 dias; esta conta usou os 9 dias que havia na primeira conferência): sozinho 9,0% acima de 30 min; rota de 2 pedidos 17,2%; de 3, 26,8%; de 4 ou mais, 42,9%. **Por cidade × hora**, conforme a % dos pedidos em rotas de 3 ou mais: até 10% → 8,2%; 10 a 15% → 10,7%; 15 a 20% → 13,1%; 20 a 30% → 13,6%; 30% ou mais → 21,9%. **Revisão de 13/12 (horários com 30 pedidos ou mais, 06/11 a 10/12, 63 dias de cidade):** 15% marcaria 55 dos 63 dias (4,3 horas por dia, 19% de atraso nesses horários); 20%, 51 dias (3,4 h, 22%); **25%, 42 dias (2,4 h, 27%)**; 30%, 30 dias (2,0 h, 35%). Por isso **25% no "Fique de olho"** e **30% no suporte**; as horas seguidas viram uma faixa, então na prática é um item por dia. Exemplo de Lagarto: sábado 12h (1,82 pedido por rota, 40% em rotas de 3+, 24% de atraso), domingo 19h (1,69; 31%; 35%).
- **Conversão dos aprovados** (todos os aprovados até 10/12, sem os que já entregavam antes; recentes contados pela parte que costuma começar até a idade deles):

  | Cidade | Aprovados até 10/12 (sem quem já entregava; recentes pela parte que costuma começar) | Começaram em 14 dias | Bruta | Usada (puxada para o estado, peso 5) |
  |---|---|---|---|---|
  | Itabaiana - SE | 23 | 15 | 66% | 63% |
  | Alagoinhas - BA | 10 | 7 | 71% | 70% |
  | Lagarto - SE | 10 | 6 | 61% | 57% |
  | Tobias Barreto - SE | 15 | 3 | 22% | 30% |
  | Carpina - PE | 7 | 2 | 30% | 24% |
  | Santa Cruz do Capibaribe - PE | 18 | 3 | 17% | 17% |
  | Gravatá - PE | 5 | 0 | 0% | 8% |
  | Vitória de Santo Antão - PE | 5 | 0 | 0% | 8% |

  Média dos estados: Sergipe 51%, Bahia 68%, Pernambuco 15%; geral 41%. O peso 5 saiu da diferença entre as cidades (método dos momentos): quanto mais as cidades diferem de verdade, menor o peso da média. Ainda são poucos aprovados (97 no total): por isso fica provisória. Na revisão, a Claudenice contou 113 aprovados até 13/12, contando inteiros os recentes e quem já entregava; os "começaram em 14 dias" bateram nas 8 cidades. A função refaz a conta todo dia com o mesmo método desta tabela (mesma data de corte que a tela mostra).

## Decisões do usuário (13/12/2026)

- Limites: tempo até associar de **2 min** no "Fique de olho" e no aviso ao responsável (com pelo menos 0,5 min acima do normal) e de 3 min no aviso ao suporte (com pelo menos 1 min acima do normal), só em dias com 50 pedidos ou mais; rotas grandes em 25% (Fique de olho e responsável) e 30% (suporte), só em horários com 30 pedidos ou mais (revisão da Claudenice e do Claudão, 13/12).
- Avisos automáticos: **só até as 21h**, só para hoje.
- Começo do resumo por hora: **média com as semanas que houver** até ter 4.
- Conversão por cidade: **provisória, o mais precisa possível com os dados de hoje** (método acima).
- Missão de cidade: **sem** o estado "Acionada pela gestão".
- Valor combinado: **vira lembrete na Minha fila** de quem combinou, no dia seguinte, para registrar o adicional (o adicional de hoje não cabe em "por hora" e "garantia mínima").
- Tempo de entrega: ponto só com a piora de mais de 6 min; a meta já tem o ponto dela.
- Aviso ao suporte: **todo o suporte** recebe.
- Suporte: **só o quadro da semana** na tela inicial, por enquanto, num quadro separado do ID.
- Probabilidade: **entra na Previsão para o dia**.
- Combinados no resumo: **em lista**.

## Dúvidas abertas

Nenhuma. Revisada pela Claudenice (a10, dados) e pelo Claudão (a9, do contra) em 13/12; as correções aprovadas pelo usuário estão aplicadas.

