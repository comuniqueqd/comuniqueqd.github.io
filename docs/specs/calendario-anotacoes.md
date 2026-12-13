# Anotações da spec do Calendário (12 e 13/12/2026)

O que o usuário foi pedindo, na ordem em que pediu. A spec organizada é `calendario.md`; quando os dois discordarem, vale a `calendario.md`.

Interno (não faz parte do app). Pedido do usuário em 12/12/2026: ir acumulando aqui o que ele for falando; **nada muda no app até a spec ser fechada e aprovada**.

## Pedido
Repaginar o Calendário do Monitoramento para virar a ferramenta de planejar o dia da cidade: regras de ponto mais justas, um detalhe do dia mais claro, dados de movimento e de entregadores, e um planejamento que gera avisos para a equipe.

## Problema
- O ponto de "tempo pior" sobe por diferenças pequenas (ex.: 1 min), e o dia fica laranja sem motivo prático.
- Os quadrados dos dias têm alturas diferentes.
- No detalhe do dia faltam dados (ver "Dados que não aparecem") e não fica claro de onde vem cada número.
- O planejamento do dia é pequeno demais para o que vai entrar (combinados, convocação, avisos).

## Quem usa
Monitorador e moderador das restrições (responsáveis pelas cidades). Os avisos gerados chegam a toda a equipe.

## O que deve acontecer

### 1. Topo (números)
- Quando houver um dia de atenção (ou pior) à frente, então o primeiro quadrinho passa a ser **"Próximo dia de atenção"** (hoje é "próximo dia crítico") e, embaixo, um botão **"Gerar planejamento"** para esse dia.

### 2. Regras de ponto
- Quando o tempo de entrega piorar, então só ganha ponto se **a diferença passar de 6 minutos** e/ou **a piora fizer o tempo passar da meta da cidade**. (A definir: "e/ou" = basta uma das duas? Proposta: basta uma.)

### 3. Quadrados do calendário
- Quando o mês for desenhado, então **todos os quadrados têm o mesmo tamanho**, mudando o mínimo possível o desenho atual.

### 4. Detalhe do dia (ao clicar numa data)
Dois blocos:
- **Bloco A, o que já temos** (clima, tempo de entrega, cancelamentos, meta do mês, feriado), com textos mais claros sobre de onde vem cada número.
- **Bloco B, movimento da cidade**, com quadros novos:
  - **Tempo médio de associação**, no mesmo formato dos outros (dia, semana passada, mês passado, média, ponto se houver).
  - **Motivos dos problemas nos indicadores** (de onde vieram os atrasos e os cancelamentos naquele dia ou na referência).
- Prévia antes de mudar (pedido do usuário).

### 5. Parte nova, abaixo do detalhe (quadros separados)
- **Entregadores ativados recentemente que começaram a rodar nesta semana** (efeito das ativações).
  - Cada entregador com dois botões (pedido do usuário, 12/12): **"Registrar no planejamento"** (entra na lista de combinados do dia) e **"Criar contato"** (tarefa de contato para chamar ele para os dias de demanda).
- **Sugestão de bons entregadores para contato** para combinar aquele dia, com botão para marcar o combinado: o entregador topou ficar no dia ou rodar em **manhã, tarde, noite** (um, dois ou todos).
- **Probabilidade** de pedidos e de atrasos, olhando o dia anterior e o mesmo dia da semana passada.
- **Tarefas agendadas para o dia.**
- Espaço para mais quadros depois (o usuário vai pensar em outros; sugestões são bem-vindas).

### 6. Planejamento do dia (repaginado)
- Botão para abrir a **lista de entregadores combinados**: adicionar e tirar.
- **Mensagem de convocação**: quando marcada, cria um **aviso geral de 2 horas** para a equipe lembrando de fazer a mensagem de convocação na cidade.
  - **Quantidade de entregadores a convocar** com uma sugestão baseada nos dados.
- **Atenção na cidade**: continua o aviso geral de "atenção em cidade X", **sem** falar de convocação.
- Os dois avisos são coisas diferentes e podem acontecer juntos; os textos do aviso geral precisam fazer sentido sozinhos e juntos.

## Dados que não aparecem (verificado em 12/12, Lagarto, quarta 16/12)
- **Pedidos do mês passado e da média de 4 semanas** saem "—" sempre: a tela escreve "—" fixo, o banco não manda esses números (`monitor_calendario` não tem `m_pedidos` nem a média de pedidos). Corrigir no banco e na tela.
- **Coluna "—"** no comparativo de um dia futuro: é a coluna "Este dia", que não existe para o futuro; a coluna fica inteira vazia. Tirar a coluna no futuro.
- **Cancelamentos do mês passado = 0,0%**: é real. Lagarto não teve cancelado em 16/11 (outras cidades tiveram), então o número está certo, mas parece erro. Mostrar "0 cancelados de 528" no lugar de só a porcentagem.
- **"18 min · 17 min … contra a média"**: o texto diz "contra a média", mas a média não aparece no quadro. Deixar claro (semana passada, mês passado, média).

## Fica de fora (por enquanto)
- Mudar o calendário antes de a spec fechar.

## Pronto quando
(a preencher quando a spec fechar; cada "Quando…, então…" aprovado vira teste)

## Dúvidas abertas
- Regra do tempo: basta uma das duas condições (passar de 6 min OU estourar a meta)?
- "Bons entregadores": critério (menos atraso, mais entregas, sem restrição recente, já rodou naquele horário)?
- Sugestão de quantos convocar: a partir de quê (pedidos previstos ÷ pedidos por entregador no horário)?
- Os combinados e a convocação ficam guardados por dia e cidade (tabela nova)?

## Sugestões do Cláudio para a mesma linha (para o usuário escolher)
- **Oferta × procura por hora** no dia (já guardada em `guardado/oferta-por-horario/`): mostra onde faltam entregadores e casa com a convocação.
- **Como foi o dia planejado**: depois que o dia passa, o resultado ao lado do planejado (combinados que rodaram, convocação feita, SLA do dia).
- **Parceiros que costumam pesar naquele dia da semana** (lojas com mais atraso nas últimas 4 semanas, no mesmo dia).

### Ajuste no planejamento (13/12, depois da 1ª prévia)
- Sem as descrições embaixo de "Mensagem de convocação" e "Atenção na cidade".
- "Mensagem de convocação" ganha um horário sugerido (das / até), tirado do mapa de calor da cidade para aquele dia da semana; o aviso geral leva esse horário.
- Bloco separado **Combinar com entregadores**: quantos a sugestão indica, quantos serão convocados (editável), horário sugerido para combinar (mapa de calor) e a lista de quem já está combinado ou será convidado (situação "combinado" / "a convidar"; adicionar pelo ID e tirar).

### Quadros novos pedidos em 13/12 (2ª prévia)
- **Guardado para depois (13/12, pedido do usuário; ver `guardado/oferta-por-horario/`):** ~~Oferta e procura por hora~~ (largura toda): média das últimas 4 vezes daquele dia da semana; por hora: pedidos, entregadores diferentes que entregaram, barras procura × oferta, pedidos por entregador, tempo até associar; marca "falta entregador" (proposta: mais de 2,5 pedidos por entregador ou mais de 2 min até associar) e diz quantos combinar nessas horas. Precisa calcular entregadores distintos por dia × hora no envio (ver `guardado/oferta-por-horario/`).
- **Entregadores novos começando**: quantos começaram a entregar em 14 dias (contra os 14 antes), quantos pararam, saldo de ativos, variação da demanda e do tempo até associar; veredito "bom" (saldo acompanha a demanda e o tempo até associar fica estável ou cai) ou "ainda é pouco: continue aprovando" com a sugestão de aprovações por semana; botões "Criar missão: aprovar N entregadores" e "Ver cadastros aguardando". Dúvidas: limites do veredito e a taxa de aprovados que começam a rodar.
- **Previsão para o dia** (fim do bloco "O que já temos", preenche o espaço vazio): pedidos previstos (faixa), entregadores no dia, tempo até associar previsto e, por turno (manhã, tarde, noite), pedidos, entregadores rodando ao mesmo tempo necessários (proposta: até 2,5 pedidos por entregador na hora mais cheia) e tempo até associar; o turno que falta gente fica marcado. Talvez substitua o quadro "Probabilidade" de baixo (decidir).
- Arrumação dos dois blocos do detalhe (para alinharem): à esquerda Clima, Tempo de entrega, Cancelamentos e Tempo até associar; à direita a tabela do movimento, Motivos dos problemas e Meta do mês; a Previsão para o dia fica embaixo, na largura toda; o último quadro de cada bloco estica até o fim.
- **Avisos para a equipe com mapa de calor (13/12):** no lugar dos campos de horário, uma faixa clicável com as horas do dia da semana (% de atrasos das últimas 4 vezes, mesmas cores do mapa da Cidade). Clicar nos horários (vermelhos ou não) escolhe o período (da menor à maior hora clicada); aparece "Das Xh às Yh · N% dos atrasos" com as opções Mensagem de convocação, Atenção na cidade e "Usar no combinar com entregadores" (leva o horário para o bloco de combinar). Os dois avisos usam o horário escolhido.
- **Quadro em teste no lugar vazio (13/12): Parceiros que pesam no dia da semana**: lojas com mais pedidos nas últimas 4 vezes daquele dia da semana, % acima de 30 min e espera na loja (já está em `pedidos_resumo`), com "Criar contato" (Verificar tempo de entrega) nas que passam do limite. Outras opções com dados que já temos: restrições que terminam até o dia (entregadores que voltam e podem ser combinados), como foi o último dia parecido (planejamento feito × resultado), bairros com mais demora para associar nesse dia.
- **Planejamento num bloco só (13/12, corrigido):** um quadro só na largura toda, no estilo da página, sem cartões dentro de cartões: Combinar com entregadores, Missão para o dia e Avisos para a equipe um embaixo do outro, separados por linhas finas; "Avisos gerais que vão sair" vira uma seta para expandir (com o número de avisos) no fim do bloco Avisos para a equipe.
- **Parceiros que pesam (13/12):** colunas "Pedidos por quarta" (média por dia), "Chamados juntos em até 10 min (Xh às Yh)" (quando a loja chama, quantos pedidos chama em até 10 min, em média, na faixa escolhida no mapa de Avisos para a equipe; sem escolha = a faixa sugerida) e "Saem com o mesmo entregador" (% que saiu na mesma rota). Precisa de um resumo novo calculado no envio (os pedidos sem sinal são apagados e a rota hoje só é guardada nos pedidos com sinal); "Criar contato" embaixo do nome da loja, sem rolagem para o lado.
- **Cada convocado na lista (13/12):** nome, situação (combinado / a convidar), ID, turno; SLA, entregas em 30 dias, quando costuma rodar, bairro com mais pedidos, última entrega; "novo" com a data da aprovação; aviso se está com restrição e se volta a tempo do dia; botões Marcar como combinado, Copiar ID, Tirar. Sem entregas no Tableau: "Sem entregas no Tableau nos últimos 30 dias". Telefone não aparece (LGPD).
- **Marcar como combinado (13/12):** abre, no próprio cartão, "Combinado para qual turno?" (Dia todo, Manhã, Tarde, Noite; a Noite vem com o horário para combinar, os outros com o horário do turno) e o horário das/até, com Confirmar combinado e Cancelar. Confirmado: etiqueta vira "combinado", o turno e o horário aparecem ao lado do ID, a linha "Combinado por Fulano hoje às HH:MM" e o contador "N combinados · N a convidar" se atualiza; o combinado entra na mensagem de convocação e no aviso para a equipe.
- **Valor no combinado (13/12):** na confirmação, a caixinha "O combinado envolveu valor" abre o valor (R$) e a forma (fechado no turno, por hora, por entrega, garantia mínima no turno). Confirmado, o cartão mostra a etiqueta "valor" com "R$ 25,00 fechado no turno" e o contador ganha "· N com valor". Dúvida: o valor deve virar um lançamento pendente no Financeiro (adicional) depois do dia?
- **Missão para o dia (13/12):** bloco entre Combinar e Avisos com botões de sugestão, cada um com o motivo escrito no próprio botão: "Sugerir missão: aprovar N entregadores em CIDADE · Motivo: faltam N dos M sugeridos (X já combinados)" e "Sugerir missão: buscar entregadores para as Xh às Yh · Motivo: horário com mais atrasos (N% dos atrasos do dia)"; com todos combinados, "confirmar os combinados no dia". Clicar cria a missão da equipe (sem prazo, aparece em Tarefas para hoje e na Minha fila) com o motivo na descrição; "Desfazer" logo depois. Os números acompanham o "Serão convocados", os combinados e o horário escolhido no mapa.
- **Alinhamento dos quadros lado a lado (13/12):** em cada par de "Para planejar o dia", o último elemento (botões ou frase de resumo) fica no fim do quadro, alinhado com o vizinho; textos de explicação curtos (o detalhe das colunas vai no título da coluna).
- **Missão de cidade para a gestão (13/12):** no bloco Missão para o dia, separado em "Para a equipe" e "Para a gestão", o botão "Sugerir missão de cidade para a gestão" com o motivo (nível do dia, previsão de pedidos, horário com falta de entregadores). Não cria tarefa (o Comunique não controla as missões do aplicativo do entregador): só marca o dia no calendário com um ícone novo de bandeira ("sugerido para missão de cidade", na legenda) e no detalhe do dia, para a gestão saber que é um bom dia para uma ação de valor na cidade. "Desfazer" tira a marca.
  - Substitui a caixinha de hoje "Sugerir missão para os entregadores" (que só gravava `missao` em `planejamentos_dia.acoes`, sem aparecer em lugar nenhum). Reaproveita esse mesmo registro; a novidade é a bandeira no dia do calendário e o motivo.
- **Pontos em ícone (13/12):** nos quadros do detalhe do dia (Clima, Tempo de entrega, Cancelamentos, Meta do mês), a etiqueta "sem ponto: …"/"+1 ponto: …" vira o ícone do fator no canto do título (o mesmo do calendário), apagado com "0" quando não pontua e colorido com "+1" quando pontua; a regra completa fica no texto ao passar o mouse e para o leitor de tela.
- **Tempo até associar por turno (13/12):** o quadro mostra também manhã, tarde e noite do dia de referência, com uma barrinha cada. Os quadros das duas colunas se alinham dividindo a sobra entre os espaços entre eles, sem esticar nenhum quadro.
- **Ponto da associação (13/12, decidido pelo usuário):** ícone da **ampulheta** (esperando alguém aceitar; o relógio já é do tempo de entrega), legenda "demora para associar". **Até 2 pontos, um por regra:** +1 quando a média do dia passa de **5 min**; +1 quando passa **1,6 min** da referência (o mesmo dia da semana usado nos outros fatores). Números reais de 70 dias (614 dias de cidade): acima de 5 min em 12 dias (atrasos +8,7 pontos contra a referência), +1,6 min em 25 dias (+9,9), os dois juntos em 9 dias (+13,6); algum ponto em 28 dias (4,6%).
- **Entregadores novos sem espaço em branco (13/12):** o quadro ganha "Começaram e pararam por semana" (8 semanas, barra verde = começaram, vermelha = pararam, total no rodapé); a explicação de bom/ruim sai do texto e vai para "Como é medido" (ao passar o mouse); o aviso fica mais curto.
- **Atalho no detalhe do dia (13/12):** ao lado do "Fechar", o botão "Planejar este dia" leva direto ao Planejamento do dia aberto (mesma ação do "Gerar planejamento" do topo).
- **Combinados só com quem topou (13/12):** a lista "Combinados com entregadores" mostra só os combinados (as sugestões já estão nos quadros de cima). Ao clicar no campo do ID, abre a lista dos **mais indicados** para o dia (bons entregadores + ativados há pouco que começaram a rodar, sem os já combinados; SLA, entregas em 30 dias, turno em que roda, "novo", "com restrição"), filtrada pelo que se digita; escolher um (ou digitar um ID e Adicionar/Enter) abre direto o "Combinado para qual turno?" com o valor; Cancelar tira da lista. O contador fica "N combinados · N com valor · faltam N".
- **Combinado pelos quadros de cima (13/12):** "Combinado" em "Bons entregadores para combinar o dia" e "Registrar no planejamento" em "Ativados há pouco" não marcam mais na hora: levam ao preenchimento do combinado na lista de baixo (turno, horário e valor), com o turno escolhido nos botões já marcado e o horário dele preenchido (manhã 10h às 14h, tarde 14h às 18h, noite = horário para combinar, dia todo 10h às 23h). O mesmo vale para quem é escolhido pelo campo do ID.
- **"Antes: alto" vira ícone (13/12):** o dia cujo nível mudou com a regra nova ganha, no canto de cima, o ícone de histórico (relógio com seta voltando) numa bolinha clara, na mesma posição do melhor/pior dos dias que passaram; ao passar o mouse: "Antes da regra nova: alto. O tempo de entrega deixou de dar ponto." Entra na legenda como "nível mudou com a regra nova". É só da transição: some depois de algumas semanas.

## Suporte: a semana na tela inicial (13/12)

- **Pedido:** o suporte também precisa ver o planejamento. Na tela inicial dele (Atendimento), um quadro pequeno com o resumo da semana; clicar num dia mostra o planejamento e como o dia está.
- **Onde:** abaixo do campo do ID, no Atendimento. Só leitura: o suporte não edita nada do planejamento.
- **O que deve acontecer:**
  - Quando o suporte abre o Atendimento, então vê "A semana em [cidade]" com 7 dias (hoje e os 6 seguintes), cada um com a cor do nível e até 3 ícones do calendário (o ícone "planejado" quando há planejamento). Cidade: a escolhida da última vez (guardada no navegador); a 1ª vez, a cidade em que ele mais registrou.
  - Quando clica num dia (ou usa as setas), então aparece abaixo: o nível com os pontos e o porquê; pedidos previstos, entregadores no dia, horário mais cheio, tempo até associar previsto; clima. Hoje mostra "hoje" em vez de "previsão".
  - Quando o dia tem planejamento, então mostra: atenção na cidade (horário), combinados (nome e turno, **sem valor**), missão, avisos que vão sair, observação e quem planejou ("Dúvidas sobre o dia: fale com quem planejou").
  - Quando o dia é de atenção ou pior e não tem planejamento, então diz "Sem planejamento para este dia. A responsável pela cidade já foi avisada de que é um dia de atenção."
  - "Ver o calendário" abre o Calendário do Monitoramento (só leitura para o suporte).
- **Fica de fora:** editar o planejamento, valores combinados, telefones.
- **Banco:** função de leitura para todos os papéis da ativação/restrições (`semana_cidade(p_cidade)` ou o `monitor_calendario` liberado só com os campos acima); o planejamento sem os valores.
- **Dúvidas abertas:** o suporte vê o Calendário inteiro do Monitoramento (só leitura) ou só este quadro?

## Resumo do planejamento e "Citar no planejamento" (13/12)

- **Resumo ao salvar:** quando o planejamento é salvo, aparece logo abaixo o "Resumo do planejamento" do dia: nível e pontos, atenção na cidade, combinados (nome, turno e valor para a equipe; sem valor para o suporte), quantos faltam, missão para a equipe, missão de cidade, avisos que vão sair, "O que está sendo trabalhado", observações, quem salvou e quando, "Aparece também em" (calendário, detalhe do dia, tela inicial do suporte, Tarefas para hoje no dia, Minha fila quando há missão, avisos da equipe na hora marcada), "Editar o planejamento" e "Copiar resumo". Esse resumo é o mesmo que o detalhe do dia e o quadro do suporte mostram.
- **Citar no planejamento:** botão no título de Movimento da cidade, Previsão para o dia, Ativados há pouco, Bons entregadores, Probabilidade, Tarefas agendadas e Entregadores novos (**Parceiros que pesam fica sem o botão por enquanto**, decisão do usuário). Liga e desliga ("Citado no planejamento"). Cada quadro citado entra em "O que está sendo trabalhado" com uma frase gerada dos números do quadro naquele momento (fica gravada, não muda depois), e aparece para o suporte como "Em trabalho".
- **Banco:** `planejamentos_dia` ganha `citados` jsonb (`[{quadro, frase}]`).
- **Resumo menos textual (13/12):** cabeçalho com o nível em pílula colorida e "salvo por … às …"; 5 números (combinados N de M com barra, atenção na cidade, missão da equipe, missão de cidade, avisos que vão sair); **Convocação** em linha do tempo das 10h às 23h: a faixa de atenção, uma barra por combinado no horário dele (valor ao lado do nome, só para a equipe) e "Faltam N" tracejado na faixa de atenção, com a frase da mensagem de convocação (hora e para quantos); "Em trabalho" em etiquetas com o nome do quadro (a frase aparece ao passar o mouse); "Aparece em" em etiquetas curtas.
- **Sugestão de entregadores = a mais (13/12, confirmado):** o número sugerido para combinar é **quantos faltam além dos que costumam rodar**, não o total do dia: no pico do turno mais cheio, entregadores necessários ao mesmo tempo (até 2,5 pedidos por entregador) menos a média dos que rodaram nesse horário nas últimas 4 semanas do mesmo dia da semana. Na tela: "+6 entregadores · a mais do que costuma rodar: no pico da noite precisa de 24 ao mesmo tempo e, nas últimas 4 quartas, rodaram 18". O total do dia fica na Previsão para o dia.
- **Onde o planejamento aparece (13/12, no lugar do "Aparece em"):** a linha de etiquetas saiu do resumo. Abaixo dele, "Onde este planejamento aparece" mostra uma miniatura de cada tela que muda e como muda: Calendário (o dia ganha o ícone de planejado e, se houver, a bandeira da missão de cidade); Detalhe do dia (faixa "Planejado por …" e o botão vira "Editar o planejamento"); Tarefas para hoje, no próprio dia ("Hoje tem planejamento em [cidade]" com a atenção e os combinados); tela do suporte (o dia na semana com o ícone de planejado); Minha fila (a missão da equipe, quando há); Avisos da equipe (o aviso geral na hora marcada, quando a convocação está ligada); Gestão (a bandeira da missão de cidade, quando sugerida).
- **Missão de cidade no resumo (13/12):** dois estados: "Não sugerida" (o dia não pediu) e "Sugerida à gestão" (aguardando a gestão acionar). **Em aberto:** um 3º estado "Acionada pela gestão", marcado por quem é da gestão (só uma marca; o Comunique não controla as missões do app).
- **Faltam só no calendário de quem planejou (13/12):** "faltam N" aparece só no planejamento (contador dos combinados) para quem planeja; sai do resumo, do quadro do suporte e de Tarefas para hoje. O número de combinados no resumo vira só "N" (com "N com valor" embaixo), sem a barra.
- **Valor como ícone (13/12):** no resumo, no lugar do valor em reais, um ícone de moeda ao lado do nome do entregador ("Combinado com valor" ao passar o mouse). O valor continua só na lista de combinados do planejamento.
- **Combinados × mensagem de convocação (13/12, correção do usuário):** são coisas diferentes. **Combinados** = entregadores já acionados antes, um a um, por combinado. **Mensagem de convocação** = mensagem no grupo de WhatsApp dos entregadores (e comunicações parecidas), pedindo gente para o horário de atenção. No resumo: o número "Mensagem de convocação" ("17h, no grupo · pedindo N para 19h às 22h" ou "não vai sair") e, separado, o bloco "Entregadores combinados". **A missão de cidade sugerida à gestão não aparece no resumo** (decisão do usuário; a bandeira continua no calendário e para a gestão).
- **Entregadores combinados, jeitos de mostrar (13/12, em escolha):** 1 por turno (Manhã, Tarde, Noite e Dia todo com os nomes, a caixa da atenção destacada); 2 hora a hora na atenção (uma caixa por hora do horário de atenção, "N combinados" e os nomes; quem não pega a atenção fica numa linha "Fora da atenção"); 3 lista (nome, horário e "cobre a atenção / cobre parte / fora da atenção"). O gráfico de barras saiu (confuso, disse o usuário). Ícone de moeda em quem tem valor. O quadro do suporte usa por turno até a escolha.
- **Planejamento no quadro do suporte (13/12, pedido do usuário: estava simples demais):** ao abrir um dia com planejamento, o suporte vê "Planejamento do dia · por [quem]" e:
  - 4 quadros (13/12, pedido do usuário):
    - **Atenção na cidade**, com o horário da atenção e, embaixo, a hora de envio da mensagem de convocação ("mensagem de convocação às 17h, no grupo"); os dois ficam num quadro só.
    - **Combinados**: quantos são e o horário de cada um ("Carlos M. · 19h às 22h").
    - **Missão da equipe**.
    - **Fique de olho em**: só o que está fora do normal, com o motivo embaixo (normal = média do mesmo dia da semana nas 4 semanas anteriores):
      - tempo até associar: acima de 5 min, ou 1,6 min ou mais acima do normal (a mesma regra do ponto da associação);
      - entregadores ativos: 10% ou mais abaixo do normal;
      - entregas por entregador (pedidos previstos ÷ entregadores): 10% ou mais acima do normal.
      Sem nada fora do normal, o quadro diz "Nada fora do normal". Os limites de 10% são proposta e estão em aberto.
  - **"Trabalhado para esse dia"** (antes "Em trabalho"; mesmo nome no resumo), de volta, em etiquetas com o nome dos quadros citados; tocar numa abre a frase dela logo abaixo (no celular não há "passar o mouse");
  - combinados por turno;
  - avisos que vão sair em cartões (hora em destaque e o texto);
  - observação em destaque;
  - "Dúvidas sobre o dia: fale com [nome]".

## Aviso automático quando não há planejamento (13/12, pedido do usuário)

- **Pedido:** quando um dia tem horário com mais problema e ninguém fez o planejamento, o responsável pela cidade recebe um aviso para dar uma olhada nos indicativos.
- **Quando avisa:** o dia não tem planejamento e tem pelo menos uma destas coisas:
  - nível atenção ou pior no calendário;
  - um horário marcado como de mais problema (atrasos ou cancelamentos acima do normal no mapa do dia);
  - algum item do "Fique de olho em" fora do normal (tempo até associar, entregadores ativos, entregas por entregador).
- **Para quem:** o responsável pela cidade (`responsavel_cidade_email`) e os sub-responsáveis (`cidades_sub`) (decisão do usuário, 13/12); sem responsável, os moderadores.
- **Quando (13/12, decisão do usuário):** **1 hora antes** de começar o horário com mais problema, no próprio dia (ex.: horário das 19h às 22h → aviso às 18h). Um aviso por dia e cidade; se houver dois horários, vale o primeiro. Se o planejamento for feito antes, o aviso não sai.
- **O que diz (sem "ainda não há planejamento"):** "Lagarto, hoje das 19h às 22h: horário com mais problema. Entregadores ativos 11% abaixo do normal." (só os indicativos fora do normal), com o botão **"Verificar dia"**, que abre o detalhe do dia no Calendário. A ideia é incentivar o responsável a registrar o que está verificando e em que está trabalhando naqueles horários (o planejamento, o "Trabalhado para esse dia"), mesmo que seja pouco.
- **Categoria:** aviso pessoal do responsável (não se silencia), nível de som 3.
- **Sem cron:** a rotina de 5 min do front (`verificar_*`) chama a função que confere e grava o aviso, como `verificar_previsoes()`; a marca de "já avisado" fica no dia e cidade. Se ninguém estiver com o Comunique aberto naquela hora, o aviso sai na próxima vez que alguém abrir, enquanto o horário não tiver acabado.
- **Na tela do suporte:** o dia de risco sem planejamento diz "Sem planejamento para este dia." e, depois do aviso, "O responsável pela cidade foi avisado."

## Aviso ao suporte nos dias fora da curva (13/12, pedido do usuário)

- **Pedido:** nos dias sem planejamento que têm um horário muito fora da curva, o suporte também recebe um aviso antes, para ficar de olho no atendimento naquele horário.
- **Quando avisa:** o dia não tem planejamento e tem um horário **muito** fora da curva. Proposta: nível alto ou pior no calendário, ou algum indicativo do "Fique de olho em" bem acima do limite do responsável (tempo até associar acima de 5 min, ou 3 min acima do normal; entregadores ativos 20% ou mais abaixo do normal; entregas por entregador 20% ou mais acima do normal). O limite é maior que o do responsável para o suporte não receber aviso todo dia.
- **Quando sai:** junto com o do responsável, 1 hora antes do horário começar, uma vez por dia e cidade.
- **Para quem:** o suporte que segue a cidade (Avisos → seguir cidade) ou que mais registrou nela nos últimos 30 dias. Proposta em aberto: ou todo o suporte.
- **O que diz:** "Lagarto, hoje das 19h às 22h: fique de olho. Tempo até associar acima do normal (3,4 min) e menos entregadores que o normal." Botão "Ver o dia", que abre o dia no quadro "A semana em [cidade]" da tela dele, só leitura.
- **Categoria:** aviso da cidade, nível de som 2. O suporte pode silenciar nas preferências.
- **Se houver planejamento:** o suporte não recebe este aviso; o planejamento já aparece no quadro da semana dele.
- **Dúvidas abertas:** os limites de "muito fora da curva"; quem do suporte recebe (quem segue ou registra na cidade × todo o suporte).

## Sugestões de entregadores para combinar: horário, quantidade e SLA (13/12, pedido do usuário)

- **Regra:** toda sugestão de entregador para combinado (o campo do ID com os "Mais indicados" e o quadro "Bons entregadores para combinar o dia") leva em conta os três juntos e mostra os melhores primeiro:
  - **horário**: quantas entregas ele fez, nos últimos 30 dias, dentro do horário que o dia precisa (o horário de atenção escolhido; sem horário escolhido, o pico do dia), e que parte das entregas dele cai nesse horário;
  - **quantidade**: o número de entregas nesse horário;
  - **SLA**: % das entregas em até 30 min.
- **Nota de encaixe (proposta):** 50% quantidade no horário (comparada com quem mais fez), 30% SLA (de 80% a 100%) e 20% parte das entregas dele no horário. O SLA de quem fez poucas entregas puxa para a média (90%), para um novo com 3 entregas e 100% não passar na frente de quem fez 40 com 94%.
- **Na tela:** cada sugestão diz "encaixe ótimo / bom / fraco" e o porquê: "41 entregas das 19h às 22h · 180 em 30 dias · SLA 94%". O título diz o horário usado ("Mais indicados para qua 16/12, das 19h às 22h").
- **Fica de fora:** quem já está combinado; quem está com restrição que não termina antes do horário.
- **Dúvidas abertas:** os pesos (50/30/20) e os cortes de ótimo (0,70) e bom (0,45); conferir com os dados reais antes de fechar.
- **Títulos curtos (13/12, pedido do usuário):** para o "Citar no planejamento" caber na linha do título: "Ativados rodando nesta semana" (antes "Ativados há pouco que começaram a rodar nesta semana"), "Bons para combinar o dia" (antes "Bons entregadores para combinar o dia") e "Entregadores novos" (antes "Entregadores novos começando").
