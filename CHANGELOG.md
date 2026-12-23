# Registro de mudanças

A partir da 0.1.0 o Comunique usa versões no formato semver (`MAIOR.MENOR.CORREÇÃO`). A história das versões 008 e 009 está no `CLAUDE.md`.

## 0.12.7 (23/12/2026)

Só front, sem SQL, silenciosa. Prévia aprovada pelo usuário.

- **Tarefas para hoje no celular**, o começo arrumado: sem a saudação e a data; "Pedir cidades" na linha do aviso, as cidades juntas e o seletor ao lado de "Visão de atendimento"; Mês/Semana encostado na direita da Meta.
- Em tela de 320 px a tela inicial não rola mais para o lado (o campo de "Tempo de um estabelecimento" passava da borda).
- Barra de cima do celular com tudo da mesma altura, e a busca sem "(Ctrl+K)" em tela de toque.
- Os quadros da Meta e dos Entregadores novos não ficam mais com a borda escura presa depois de um toque.
- Teste: bloco 0.12.7 do e2e (print `m3-inicio-celular`).

## 0.12.6 (23/12/2026)

Só front, sem SQL, silenciosa. Pedido do usuário.

- **Tela inicial, "Esperando seu aceite"**: **Feita por alguém** no lugar de Devolver, igual à Minha fila. Devolver fica na Minha fila, em Detalhes; nas tarefas de aprovar, que contam sozinhas, continua no cartão.
- Teste: o bloco 0.12.6 do e2e (print `e13-aceite-inicio`).

## 0.12.5 (22/12/2026)

Só front, sem SQL. Prévia aprovada pelo usuário.

- **Minha fila**: o botão da próxima tarefa, os filtros e o Histórico ficam num quadro com fundo (antes soltos no bege da página), com a borda dos filtros mais escura.
- Saíram a frase do topo e as descrições embaixo de "Esperando seu aceite", "Com você" e "Que você pediu".
- "Esperando seu aceite": **Feita por alguém** no lugar de Devolver (pedido do usuário): conclui a tarefa no nome de quem fez. Devolver fica em Detalhes; nas tarefas de aprovar, que contam sozinhas, continua no cartão.
- "Tudo" aparece marcado logo que a tela abre (antes nenhum filtro ficava marcado).
- Teste: o bloco 0.12.5 do e2e (prints `m2-fila-aceite`, `m2-fila-celular` e `m2-fila-escuro`).

## 0.12.4 (23/12/2026)

Só front, sem SQL. Pedido do usuário.

- **De onde vem só com os motivos** (Monitoramento, aba Cidade): com uma cidade e sem horário escolhido, a parte mostra os motivos dos atrasos e as etapas dos cancelamentos em barras, sem parceiro nenhum. Ao clicar num horário do mapa, o desenho com os parceiros aparece só com aquele horário. "Ver todos os horários" volta aos motivos.
- Em Todas as cidades nada muda: o desenho liga os motivos às cidades. "O que mais subiu" era por parceiro e fica só no horário escolhido e em Todas as cidades.
- Todas as cidades abre sempre em 7 dias inteiros: quando os dados paravam antes de ontem, o período saía menor ou maior.
- Teste: bloco 0.12.4 do e2e.

## 0.12.3 (22/12/2026)

`supabase/v0.12.2-busca-com-aprovacao.sql` (só a função `busca_rapida`, de leitura; pode rodar de novo; rodar **antes** de publicar). Prévia aprovada pelo usuário em 22/12/2026.

- **Busca do topo com um cartão por entregador** (antes o mesmo ID aparecia na ficha, no cadastro e em "Procurar nas fichas"): nome, ID com copiar, cidade e a situação em etiqueta. Clicar no nome abre a página do entregador.
- **Botões da aprovação:** sem cadastro, Enviar para aprovação; aguardando análise, Aprovar e Reprovar (só monitorador e moderador, com a janela de motivos); reprovado, o motivo e Reenviou os dados. Clicar em "Aguardando análise" ou "Reprovado" abre a fila de Pendentes só com aquele cadastro. Depois de decidir, a lista volta com a situação nova.
- **Restrito**, **Entregador dedicado** e **Parceria encerrada** entram no lugar de "Aprovado" (juntas, quando for o caso).
- **Ctrl+K** com um resultado por entregador; com um resultado só, "Ver a aprovação" ou "Enviar para aprovação" logo abaixo.
- No celular, a lista da busca não sai mais da tela.
- Teste: `npm run test:busca` e o bloco 0.12.3 do e2e (prints `s1` a `s5`).

## 0.12.2 (22/12/2026)

`supabase/v0.12.2b-glossario.sql` (refaz `inicio_entregadores` e `descartar_pedido` e muda um alvo; pode rodar de novo; rodar antes de publicar). Decisões do usuário no `docs/glossario.md`.

- **Uma palavra só para o pedido: associar.** A causa do atraso é "Demora para associar" (era "Demora no aceite" ou "Demora para aceitar") e o cancelado é "Sem entregador" (era "Ninguém aceitou"), em todas as telas. "Aceitar" continua para tarefa e pedido de ajuda, e no nome da infração da política.
- **Ativo = entregou nos últimos 7 dias.** O quadro Ativos da tela inicial contava 14 dias e abria uma lista de 7; agora os dois batem, e a comparação é com os 7 dias antes. No Calendário, a conta de 14 dias se chama "saldo de entregadores".
- **Alvo do tempo até associar = 1,5 min em tudo.** O quadro Entregadores novos do Calendário usava 1 min e pedia gente nas horas entre 1 e 1,5 min.
- "Pegar a próxima" virou **Fazer a próxima**, na Minha fila.
- No Calendário, "Pequenas demoras" virou "Soma de pequenas demoras", como nas outras telas.
- Testes: `npm run test:pedidos`, `npm run test:casa` (nenhuma tela diz aceite para o pedido) e o e2e.

## 0.12.1 (22/12/2026)

Só front, sem SQL. Pedido do usuário. Sai com o aviso de versão nova, porque a 0.12.0 saiu no mesmo dia.

- Atendimento: "Notícias sobre parceiros" passa a ser o segundo quadro da coluna da direita, logo depois de "Seus registros" (antes era o último).

## 0.12.0 (22/12/2026)

`supabase/v0.12.0-calendario-mais-util.sql` (funções novas, uma coluna em `clima_dia` e dois modelos de mensagem; pode rodar de novo; rodar antes de publicar). Spec `docs/specs/inicio-ficha-calendario.md` (parte F, itens 1, 2, 3, 5 e 9).

- **Voltam de restrição**: o dia do mês ganha a etiqueta "2 voltam"; no detalhe, quem volta, a que horas, com Combinar e Gerar mensagem (quem "ainda não sabe" continua travado).
- **Convocação pronta** (monitorador e moderador): as horas do dia sem gente, quantos faltam (a mesma conta da Previsão para o dia) e quem costuma rodar nelas; Convocar abre a mensagem para copiar e Combinar os marcados grava todos de uma vez. O app não envia nada.
- **Dia parecido**: o dia passado mais parecido (mesmo dia da semana, movimento, chuva e feriado), o resultado dele e "Ver DD/MM".
- **Chuva por hora**: faixas de 3 em 3 horas no Clima, etiqueta "chuva 18h–21h" no mês e Marcar atenção nessas horas.
- **Resumo da semana** (`#calendario/resumo`, para imprimir ou copiar): números contra a semana anterior e a meta, dias de risco, o que foi planejado e como foi, motivos dos atrasos e a semana seguinte.
- A cor e os pontos do dia não mudaram. Também: "nos últimos 4 domingos" (era "nas últimas"), "Dezembro de 2026" e os números do mapa de calor com mais contraste.
- Teste: `npm run test:calendario012` e o bloco 0.12.0 do e2e (prints `r1` e `r2`).

## 0.11.5 (22/12/2026)

`supabase/v0.11.5-horarios-sem-gente.sql` (refaz `inicio_entregadores` com um campo a mais; pode rodar de novo). Sai com o aviso de versão nova, porque a 0.11.4 saiu no mesmo dia.

- **Quadros da tela inicial sem caixinhas**: os dois números ficam lado a lado, com uma linha fina entre eles (opção 1 da prévia, escolhida pelo usuário). Vale também para a meta na aba Cidade.
- **Meta do mês** com a mesma largura do quadro de baixo, e Cancelamentos com a frase "últimos 7 dias: X% (subindo)".
- **Horários sem gente** no lugar de "Horas sem gente": conta os horários do dia que passaram do alvo em 3 dias ou mais dos últimos 7. Antes somava cada hora de cada dia (Tobias Barreto: 38 horas viraram 7 horários). A faixa "Você veio da tela inicial" lista cada horário com os dias e o tempo.
- Saiu a frase "Poucos dias de dados…" embaixo da meta, no mês e na semana (pedido do usuário).
- Testes: `npm run test:pedidos` e o bloco 0.11.5 do e2e.

## 0.11.4 (22/12/2026)

`supabase/v0.11.4-todas-as-cidades.sql` (pode rodar de novo; rodar **antes** de publicar). Prévia aprovada pelo usuário em 21/12/2026.

- **Todas as cidades** na aba Cidade do Monitoramento: o mapa, os dias, o mês anterior e o tempo até associar somam as cidades da Regras de equipe. A tabela **Por cidade** mostra primeiro as mais longe da meta e abre a cidade; bairros e parceiros dizem de que cidade são.
- **De onde vem**, logo abaixo de Quando acontece: motivos do atraso, cidades (ou parceiros, com uma cidade só) e etapas do cancelamento ligados por faixas. Escolher uma cidade mostra só o que é dela. No celular, em barras. Os maiores motivos saíram do quadro do mapa e ficam aqui.
- Escolher um horário no mapa filtra De onde vem; cada origem tem o botão da tela em que se resolve, já na cidade certa; a frase "O que mais subiu" compara com o período anterior (só com diferença de 5 pedidos ou mais).
- Vindo da tela inicial com "Todas as cidades", a aba Cidade abre em todas, no mesmo período.
- Sem período escolhido, "Todas as cidades" abre nos últimos 7 dias (30 dias levam cerca de 4 segundos na primeira leitura). Dá para escolher outro período.
- A escolha "Todas as cidades" vale para as três abas. Os quadros que são de uma cidade só (falta de entregador, rotas grandes, de quem a cidade depende e aviso planejado) aparecem ao escolher a cidade.
- Nomes do glossário: "Entregador" (antes "Atraso do entregador") e "Demora no aceite" (antes "Demora para associar") nos motivos.
- Teste: `npm run test:todas` e o bloco 0.11.4 do e2e (print `e9b-mon-todas.png`).

## 0.11.3 (22/12/2026)

`supabase/v0.11.3-tres-abas-do-monitoramento.sql` (só funções novas, de leitura; pode rodar de novo).

- **Monitoramento, as três abas**: a cidade escolhida vale para Entregadores, Parceiros e Cidade.
- **Parceiros**: "Ativados sem pedido" é o primeiro grupo, com o caminho da ativação até o primeiro pedido; pedidos perdidos na semana; menu Ações em toda linha. No lugar de "bairro com demora para associar", os **motivos** da loja nos 14 dias até o último pedido: demora para associar com os horários, % de atrasados contra a da cidade e cancelados. O bairro só aparece quando a demora se repete nele em 3 dos últimos 7 dias, acima do dobro da média daquele horário no mês e em 30% ou mais dos pedidos. A linha também diz o que aconteceu depois do último contato.
- **Entregadores**: etiquetas de combinado, dedicado e "Entregador ainda não sabe"; motivo mais comum do atraso; últimos 7 dias contra os 7 anteriores; filtros **Rodando menos** e **Novos**.
- **Cidade**: meta no topo, aviso planejado e resultado do último aviso no horário escolhido, "Planejar este horário", horários com mais falta de entregador, rotas com 3 pedidos ou mais e de quem a cidade depende.
- **Meta com Mês ou Semana** na tela inicial e na aba Cidade.
- **Vi e Resolvido** nas Ações de Entregadores e Parceiros, com a etiqueta de quem já marcou hoje; de cada loja, um atalho para o Tempo de um estabelecimento.
- **Acordos** saiu do Financeiro e virou aba de Parceiros (`#parceiros/acordos`; o endereço antigo leva para lá). O número de acordos vencidos passou para o menu Parceiros.
- Testes: `npm run test:pedidos` e o bloco 0.11.3 do e2e (prints `r1` a `r8`).

## 0.11.2 (silenciosa, 22/12/2026)

Só front, pedidos do usuário na página do entregador:

- **Topo com um botão só:** Acompanhar e **Ações**. Tudo o que estava solto (mensagem, restrição, preventiva, adicional, contato, combinar, dedicar) entrou no menu, com uma linha separando o que leva para outras telas. O menu aberto não fecha mais quando chegam dados novos.
- **Quem já tem nome não tem mais "Enviar para aprovação"** em lugar nenhum da página.
- **Cadastro só enquanto importa:** sem nome, sem primeira entrega ou esperando a análise, a parte mostra a situação e o próximo passo. Nos outros casos ela é só **Financeiro**. Restrição registrada conta como quem já entregou.

## 0.11.1 (silenciosa, 22/12/2026)

Sem SQL.

- **Atendimento**: quadro "Notícias sobre parceiros" no fim da coluna da direita, com 5 notícias e "Ver mais". Os primeiros pedidos (14 dias) vêm antes, em verde, e depois os parceiros novos; quem já recebeu o primeiro pedido aparece uma vez só. Sem notícias, o quadro some.
- **A semana em [cidade]** e **Próximos dias de risco**: o quadradinho de hoje tem a mesma altura e alinhamento dos outros dias (a margem do quadro `.hoje` da tela inicial pegava nele).

## 0.11.0 (22/12/2026)

`supabase/v0.11.0-ficha-do-entregador.sql` (só funções novas; pode rodar de novo). Spec `docs/specs/inicio-ficha-calendario.md` (parte E), aprovada pelo usuário em 21/12/2026.

- **A ficha virou uma página própria** (`#ficha/<id>`), no lugar da Consultar entregador: abre pela busca do topo (Ctrl+K), por qualquer nome clicável e pelos avisos. O endereço antigo leva para ela.
- **Topo**: situação de agora (restrição, tratativa, combinado, dedicado) e as ações do dia a dia (mensagem, aprovação, restrição, preventiva, adicional, contato, combinar horário, dedicar); o resto fica em Ações.
- **Precisa de atenção**: numerado, cada item com o botão que resolve. Quem passou de 20% das entregas atrasadas por culpa dele nos últimos 7 dias aparece como "Sugerido para restrição preventiva", com a etapa que atrasou. Também tratativa pendente, combinado não cumprido, 14 dias ou mais sem entregar e nomes diferentes no mesmo ID.
- **Entregas (Tableau)**, 7 ou 30 dias: SLA dele e da cidade, tempo médio, impacto, entregas por dia, horas em que roda (em vermelho as horas em que a cidade precisa e ele quase nunca está) e lojas.
- **Restrições** em linhas curtas com Detalhes; **Planejamento** com os próximos combinados (Ajustar, Tirar) e quantos cumpriu no mês; **Cadastro e financeiro**; ao lado, comentários, linha do tempo com filtros, responsável pela cidade e quem acompanha.
- Entregador que só aparece nas entregas do Tableau também tem página, com "Cadastrar este entregador".
- Teste: `npm run test:ficha011` e o bloco 0.11.0 do e2e (prints `q1`, `q2` e `q3-ficha-*.png`).

## 0.10.1e (22/12/2026)

- O **Calendário** saiu das abas do Monitoramento e virou um item próprio do menu, logo abaixo dele (`#calendario/mes`; no celular, em Mais; também no Ctrl+K). Quem pode abrir continua igual: qualquer papel nas restrições.
- Os links antigos continuam: `#monitoramento/calendario` e o dos avisos já gravados, `#monitoramento/calendario/<cidade>/<dia>`, abrem o Calendário na cidade e no dia certos. Sem mudança no banco.

## 0.10.1d (silenciosa, 22/12/2026)

- Calendário, Para planejar o dia/a semana: os quadros da mesma linha terminam juntos. O mais baixo mostra mais entregadores até a altura do vizinho, sem espaço em branco; "Ver todos" continua para o resto.
- Previsão × o que aconteceu: "como previsto" para entregadores só até 10% de diferença (no máximo 2; com menos de 10 previstos, só o número igual). Antes aceitava sempre até 2, e 2 de 4 previstos saía como "como previsto"; agora diz "faltaram 2".

## 0.10.1c (silenciosa, 22/12/2026)

`supabase/v0.10.1c-noticias-com-aprovados.sql` (só `noticias_rapidas`, corpo inteiro) e `supabase/v0.10.1c2-feita-por-alguem.sql` (uma coluna e uma função novas). Os dois podem rodar de novo.

- Notícias rápidas: a missão de aprovar entregadores/parceiros diz quantos foram aprovados ("A equipe bateu a meta: 36 entregadores aprovados em CARPINA - PE (a meta era 34).") e, quando foi encerrada antes, "Missão encerrada antes da meta: 28 de 34 entregadores aprovados em …".
- Com "Todas as cidades", os botões da Meta do mês que abrem a aba Cidade (cancelamentos, o que mais atrasa) abrem na cidade com mais entregas; antes a tela ficava vazia.
- Meta do mês: os Detalhes ficam num quadro branco, com uma linha entre os passos.
- Tela inicial, Da equipe: as tarefas abertas para a equipe ganharam "Feita por alguém" ao lado do "Eu faço": escolhe a pessoa e a tarefa fica concluída no nome dela, não de quem clicou. A pessoa e quem criou a tarefa recebem um aviso.

## 0.10.1b (silenciosa, 22/12/2026)

- Quadros da tela inicial (Meta do mês, Entregadores novos) com fundo branco e sombra leve, números em caixinhas com borda e os links alinhados ao texto.

## 0.10.1 (21/12/2026)

`supabase/v0.10.1-entregador-dedicado.sql` (tabela e funções novas; pode rodar de novo). Prévias aprovadas pelo usuário em 21/12/2026.

- **Entregador dedicado**: na ficha (Consultar entregador), monitorador e moderador têm "Dedicar entregador": dias da semana, até 3 horários, cidade, valor semanal, começa em e observação. Dedicado, a ficha mostra a faixa verde com Ajustar e Encerrar; o valor só aparece para monitorador e moderador.
- **Nos calendários, como o planejamento**: os dias de risco da tela inicial e A semana em [cidade] do Atendimento mostram em cada dia quantos dedicados tem; a tela inicial lista quem e em que horário ("Dedicados nesta semana", e os dias sem dedicado); o suporte vê os dedicados do dia aberto junto do planejamento, sem valor e sem botões. No Calendário, o dia que vem lista os dedicados.
- **Como foram os dedicados**: nos dias que já passaram (e na semana), a régua de cada dedicado com as entregas por hora, as horas livres (tracejado) e os pedidos cancelados sem entregador na cidade dentro do horário dele (contorno vermelho).
- Banco: `entregadores_dedicados` (um ativo por ID), `dedicar_entregador` (também ajusta), `encerrar_dedicado`, `dedicado_do_entregador`, `dedicados_dias(p_cidade, p_de, p_ate)` (`*` = cidades da Regras de equipe) e `como_foram_dedicados(p_cidade, p_de, p_ate)`. Teste: `npm run test:dedicado` e o bloco 0.10.1 do e2e (print `n5-dedicado-ficha.png`).

## 0.10.0 (21/12/2026)

`supabase/v0.10.0-inicio-telas-citadas.sql` (só funções novas; pode rodar de novo). Spec `docs/specs/inicio-ficha-calendario.md` (partes A, B e C), aprovada pelo usuário em 21/12/2026. Sai junto com a 0.9.2.

- **Quadro Entregadores novos na tela inicial** (A1): 8 quadrinhos que são botões e levam à tela certa: Horas sem gente, Pararam de entregar × começaram, Começam a rodar (rodando x de y · aprove n), Até associar (média e piores horários), Ativos (agora × 2 semanas antes, pedidos por ativo), Impacto no SLA dos entregadores e Parceiros (pararam × chamando menos, pedidos a menos). Sem dados para os três primeiros, entram os do aceite (% acima do alvo, cancelados sem entregador, atrasos por demora no aceite). O que fazer, numerado, fica atrás de "Detalhes". `inicio_entregadores(p_cidade)`.
- **Saíram da tela inicial** as tabelas dos entregadores do SLA e dos parceiros (A2; continuam no Monitoramento, com o Vi/Resolvido de antes fora da tela).
- **Meta do mês** (A3) em cartões "no mês | meta" com a barra e a marca da meta; a meta de entregas volta; "Ver no Calendário" marca os 3 dias que mais puxaram a meta para baixo; "Ver os cancelamentos" abre a Cidade no modo Cancelamentos com "Ninguém aceitou" em destaque; a conta do que falta atrás de "Detalhes".
- **Restrições em andamento** (A4): filtros Tratativa pendente · Preventiva · Terminam hoje · Todas com o número, uma linha por restrição com a situação, um botão principal e Ações (mensagem, Copiar ID, ficha, sigilo); "Ver todas" abre Com restrição agora na cidade, com os mesmos filtros (B6).
- **Faixa "Você veio da tela inicial"** (B0, `js/veio.js`, `App.veio`): quem chega por um número da tela inicial vê o número, por que está assim e até 3 itens relacionados, com Voltar ao início e Fechar; pelo menu, a tela fica como sempre.
- **Telas citadas**: Monitoramento › Entregadores com os filtros Ativos (dias que rodou na semana) e Pararam (última entrega, quanto rodava, "parou depois de uma restrição", Criar contato), etiquetas e Ações (`entregadores_ativos_semana`, `entregadores_pararam`); Parceiros com o bairro, "bairro com demora para associar", último acordo e "contato pedido por" (`parceiros_contexto`); Cidade com o modo **Até associar** no mapa (entregadores ao mesmo tempo × precisava, `cidade_associar`) e os motivos em destaque; Cadastros com a barra "Faltam N aprovações".
- **Da busca e da ficha para a ativação** (C): a busca do topo sem resultado oferece "Enviar cadastro para aprovação" e "Cadastrar entregador"; a ficha mostra "Enviar para aprovação", "Ver o cadastro na fila" ou "Reenviou os dados".

## 0.9.2 (21/12/2026)

`supabase/v0.9.2-previsao-x-aconteceu.sql` (função nova `realizado_dia` e `como_foi_avisos` com corpo inteiro; pode rodar de novo).

- **Previsão × o que aconteceu** (pedido do usuário): no Calendário, dia que já passou mostra pedidos, % de atrasos, entregadores e tempo até associar previstos (a mesma conta do dia futuro, recalculada) ao lado do que aconteceu, com o veredito (dentro, acima ou abaixo da faixa; entregadores como previsto com ±2; associar mais lento ou mais rápido com mais de 0,2 min de diferença), a tabela por turno e uma frase de resumo. `realizado_dia(p_cidade, p_dia)`; `previsaoPassado()` em `js/calendario-dia.js`. Só no dia, não na semana.
- **Gráfico dos avisos com todas as horas**: `como_foi_avisos` devolve as horas do dia com pedidos (deste dia ou da semana anterior) e marca `aviso` nas horas do aviso; as outras ficam apagadas.
- **Quadros de planejar em linhas** (prévia aprovada): Ativos, Bons para combinar, Começaram a rodar e Tarefas agendadas com pílulas de resumo em cima e uma linha por entregador (`linhaEnt`); Combinar é um botão que abre os turnos e "Escolher horário" (das/às); "Citar" curto. Pílula do cabeçalho de Entregadores novos só quando é boa notícia.

## 0.9.1 (21/12/2026)

`supabase/v0.9.1-pedir-cadastros.sql` (só função nova; pode rodar de novo). Sai junto com a 0.9.0.

- **Entregadores novos com a conta contida** (prévia aprovada pelo usuário: em Carpina o quadro pedia 106 aprovações, 36 por dia): quando faltam entregadores, o quadro mostra três passos: (1) cobrir as horas em que faltou gente (as 3 horas com mais pedidos fora do alvo nas últimas 2 semanas); (2) trazer de volta quem parou de entregar nas últimas 2 semanas (lista com SLA, Copiar ID e Criar contato); (3) pedir mais X cadastros nas próximas 2 semanas. `escada_entregadores(p_cidade)`: meta = o menor entre os ativos que faltam e 1,5 × as aprovações da cidade nas últimas 2 semanas (mínimo 2); cadastros = meta ÷ taxa de aprovação (60 dias; cidade com 10+ decididos, senão o estado, senão todas; mínimo 20%) − os que aguardam análise, até o dobro dos cadastros recebidos em 2 semanas (mínimo 4); prazo para pedir = 14 dias − o tempo médio do envio à aprovação. Os quadrinhos do topo seguem os passos (pedido do usuário: o foco não é mais saldo e conversão): Horas sem gente (em destaque), Pararam de entregar, Começam a rodar ("2 de 5 aprovados começaram a rodar em até 14 dias · Aprove 8? · nesse ritmo, uns 3 começam a rodar · peça uns 10 cadastros até 02/01") e Tempo até associar; demanda, saldo e começaram/pararam viram uma linha de texto. A conversão não multiplica a meta, só dá a expectativa. "Criar tarefa: buscar X cadastros" (Buscar novos entregadores, com as horas e a conta) e a missão de aprovar usam a meta.

## 0.9.0 (21/12/2026)

`supabase/v0.9.0-como-foi-o-planejamento.sql` (só função nova; pode rodar de novo).

- **Como foi o planejamento** (prévia aprovada pelo usuário): no Calendário, dia que já passou e semana com dias passados mostram cada entregador combinado, as horas com entrega (hora do chamado, de `pedidos_resumo_entregador_hora`) e a situação: rodou no horário (entrega em pelo menos metade das horas combinadas), rodou parte, rodou fora do horário, não rodou (com o valor do combinado, só para monitorador/moderador) e aguardando os dados. No dia, uma régua de horas das 6h à meia-noite; na semana, as horas combinadas de cada dia. "Copiar resumo" para a reunião. `como_foi_planejamento(p_cidade, p_de, p_ate)`; `comoFoi()` em `js/calendario-dia.js`.
- **Avisos do planejamento** (pedido do usuário, na mesma versão): cada convocação e atenção do dia ganha um gráfico por hora (barras deste dia × o mesmo dia da semana anterior; na atenção, a linha do alvo do tempo até associar) e o veredito ("+N entregadores", "Dentro do alvo", "Melhorou, ainda acima", "Piorou"); `como_foi_avisos()` (interna).


## 0.8.7 (15/12/2026, silenciosa)

`supabase/v0.8.7-missao-com-cidade.sql` (pode rodar de novo).

- **Número das cidades em Tarefas para hoje** (pergunta do usuário: "por que todas as cidades estão com 1?"): uma tarefa sem cidade entrava no número de todas as cidades. A missão "Confirmar os combinados de … · cidade", sugerida pelo Calendário, era criada sem cidade. Agora "Outra tarefa" (tipo livre) aceita a cidade (`validar_campos_tarefa`), o Calendário a envia, as missões que já existem ganham a cidade do título e a tarefa sem cidade não conta em nenhuma (`contaCidade()` em `js/inicio.js`).

## 0.8.6 (15/12/2026, silenciosa)

Só front.

- **A abertura também nas frases já salvas** (pedido do usuário): ao clicar num quadro citado (A semana em [cidade] e o resumo do planejamento no Calendário), a frase aparece como antes, com a abertura na frente ("Visualizando os entregadores ativos na semana: 21 entregadores rodaram…"). Vale para as citações gravadas antes da 0.8.4 (`comAbertura()` na hora de mostrar; Bons entregadores ganhou abertura própria).

## 0.8.5 (15/12/2026, silenciosa)

Só front.

- **A semana em [cidade], só o dia aberto** (pedido do usuário): o bloco "Trabalhado nesta semana" virou "Trabalhado para esse dia" e mostra só os quadros citados no dia escolhido e os citados para a semana toda (etiqueta "semana toda"); os citados em outros dias da semana não aparecem. A observação da semana continua (`citados()` em `js/semana.js`).

## 0.8.4 (15/12/2026, silenciosa)

Só front.

- **Frase de Bons entregadores no resumo** (texto do usuário): citar o quadro Bons para combinar grava "Visualizando os entregadores bons na semana para ajustar combinados e horários, podem surgir entregadores como A, B e C ativos na semana." Os outros quadros citados começam dizendo o que está sendo feito ("Visualizando o movimento da cidade: …", "Utilizando no planejamento a previsão: …", "Trabalhando no engajamento dos novos entregadores: …"; `ABRE`/`comAbertura()` em `js/calendario-dia.js`). As citações já salvas mantêm a frase antiga até serem citadas de novo.

## 0.8.3 (15/12/2026, silenciosa)

Banco: `supabase/v0.8.3-sla-comecaram.sql` (pode rodar de novo).

- **SLA em Começaram a rodar** (pedido do usuário): no detalhe do dia do Calendário, cada entregador que começou a rodar mostra o SLA (entregas em até 30 min) em cor (verde 90%+, âmbar 80%+, vermelho abaixo); `entregadores_do_dia().comecaram` ganha `sla` (via `pg_get_functiondef`).
- **Maiores motivos dos atrasos no planejamento do dia** (pedido do usuário): em A semana em [cidade] (Atendimento), o quadrinho "Combinados" (que repetia a lista logo abaixo) virou os 3 maiores motivos dos atrasos da cidade nas últimas 4 semanas (`monitor_cidade_causas`, a mesma da aba Cidade do Monitoramento; `quadroMotivos()` em `js/semana.js`).
- **Combinados no Calendário** (pedido do usuário): cada combinado do planejamento do dia tem **Ajustar horário** (abre o formulário com o turno, o horário e o valor dele), **Repetir amanhã** e **Repetir na semana** (os dias que faltam até domingo; quem já está combinado num desses dias não é mexido) e só o botão **Copiar ID** (o botão grande com o ID saiu). No **resumo do planejamento**, Repetir amanhã/Repetir na semana em cada entregador combinado e **Repetir amanhã** em Trabalhado para esse dia (cita os mesmos quadros no dia seguinte, sem mexer nos que ele já tem; `repetirCitados()`). `repetirCombinado()`/`restoSemana()` em `js/calendario-dia.js`, com `combinar_entregador`.
- **Formatação** do planejamento do dia: espaço entre "Planejamento do dia" e "por Fulano"; combinados em colunas (nome, horário e a situação numa pílula colorida, uma linha entre cada um); "Avisos que vão sair" com o ícone separado do texto.

## 0.8.2 (15/12/2026, silenciosa)

Banco: `supabase/v0.8.2-resolver-preventiva.sql` (pode rodar de novo).

- **Resolver a preventiva no Atendimento** (pedido do usuário): na lista Com restrição agora → Preventiva, cada linha tem **Resolver**; pede o que foi conversado (fica no histórico) e retira a restrição, fechando a tratativa do responsável. Qualquer papel nas restrições, inclusive o suporte: `liberar_bloqueio` (corpo inteiro) aceita o suporte só na preventiva; liberar antes do prazo e reverter encerramento continuam com monitorador e moderador.

## 0.8.1 (15/12/2026)

Banco: `supabase/v0.8.1-entregador-nao-sabe.sql` (pode rodar de novo).

- **O entregador ainda não sabe** (pedido do usuário): caixinha "O entregador não pode saber da restrição ainda" na Nova restrição e nas duas telas da restrição preventiva (Atendimento e Tarefas para hoje), e o botão "Entregador não pode saber ainda" / "Entregador já pode saber" na restrição (Histórico, Com restrição agora, Tratativas pelo menu Ações, Atendimento e tela inicial). Com a marca, todo "Gerar mensagem" (e Mensagens prontas escolhendo o entregador) mostra "ATENÇÃO: VERIFICAR COM O RESPONSÁVEL ANTES DE ENVIAR MENSAGEM (observação)", e a restrição ganha a etiqueta "Entregador ainda não sabe". Marcar: todos que registram restrições; desmarcar: monitorador, moderador ou quem marcou. `bloqueios.sigilo`/`sigilo_por`/`sigilo_por_nome`/`sigilo_em`, `marcar_sigilo_restricao(p_bloqueio, p_marcar)`, eventos `sigilo_marcado`/`sigilo_desmarcado` (avisam como os outros), `json_bloqueio` com `sigilo` e `pode_tirar_sigilo`.

## 0.8.0 (15/12/2026)

Banco: `supabase/v0.8.0-semana-segunda.sql` (pode rodar de novo).

- **Semana de segunda a domingo em todas as telas** (pedido do usuário): `inicio_semana` (antes terça) e `semana_de` (antes domingo) começam na segunda; o que estava gravado com a semana de domingo (citações da semana e a semana do planejamento) foi para a segunda seguinte. Análises, Resumo semanal, metas, parceiros, Calendário, planejamento e a semana do suporte. A apresentação da reunião de terça continua puxando terça a segunda direto do Tableau.
- **Ativos na última semana com dados:** a semana atual sem entregas ainda (os dados chegam com 1 dia de atraso) cai na última semana com dados, com os dias no título.
- **Começaram a rodar = 1ª entrega nos últimos 20 dias** (pedido do usuário): sai da lista ao completar 20 dias; vale para aprovados nos últimos 60 dias. Antes só contava a 1ª entrega na semana atual, e quem começou na semana anterior sumia.
- **Entregadores novos:** com o associar abaixo de 1,5 min, "Dá para melhorar: continue aprovando" (diminuir ainda mais o tempo de associação e os pedidos por rota no mesmo entregador); a meta é só referência.

## 0.7.3 (14/12/2026, silenciosa)

Banco: `supabase/v0.7.3-entregadores-pelo-servico.sql` (pode rodar de novo).

- **Entregadores novos decide pelo serviço:** o quadro do detalhe do dia olhava só a quantidade de gente (ativos de antes × demanda). Agora olha as últimas 2 semanas nas horas da cidade: tempo até associar até 1 min (`parametros_monitor.novos_assoc_alvo`) e até 1,25 pedido por rota (`rota_alvo`). Com os dois no alvo, "Tudo ok por aqui" e nenhuma missão, mesmo com o saldo negativo. Com um deles acima, a falta vem das horas que passaram: entregadores ao mesmo tempo que faltaram (pela `associar_referencia` da 0.7.2) convertidos em ativos. O quadro mostra a lógica ("Últimas 2 semanas: associar em 0,6 min (alvo 1,0 min) · 1,25 pedido por rota…"). `servico_entregadores()` (interna) e `entregadores_do_dia().novos.servico`; cidade sem o resumo por hora continua com a conta antiga.
- **Aprovações por dia até o dia aberto:** a sugestão "umas N aprovações, M por semana" virou "umas N aprovações até sex 19/12, cerca de X por dia" (de hoje até o dia aberto; na semana, até o fim dela; num dia que já passou, só o total).
- **Tudo ok por aqui, verifique o indicador…:** quando o quadro está bom, aponta outro quadro do dia que pede atenção (turno com falta na Previsão, meta do mês fora no Movimento da cidade, aprovados sem a 1ª entrega em Começaram a rodar), com um botão que leva até ele; sem nenhum, aponta o que está menos bom para o tempo (pior horário e de onde veio o atraso, ou o turno que mais demora para associar).

## 0.7.2 (14/12/2026, silenciosa)

Banco: `supabase/v0.7.2-aumentar-missao.sql` (pode rodar de novo).

- **Entregadores ao mesmo tempo (previsão do Calendário):** a conta olha os dois sinais de falta de entregador no turno: o pedido demora a ser aceito (tempo até associar acima de 1,5 min, `parametros_monitor.assoc_alvo`) ou cada entregador leva muitos pedidos de uma vez (mais de 1,25 pedido por rota). Com um dos sinais, "precisa" = o maior entre a conta da rota, os que costumam rodar + 1 e o menor número de entregadores que costuma deixar os dois sinais dentro do alvo com esse movimento (`associar_referencia`, todas as cidades da Regras de equipe nas últimas 4 semanas, refeita a cada envio; até 20 pedidos por hora sem nenhum dentro = o maior visto + 1). A linha do turno diz o porquê ("poucos entregadores: associar em 3,5 min"). `detalhe_dia_calendario` devolve `rota_turno` e `regras.assoc_alvo`.
- **Aumentar a missão:** com uma missão "Aprovar entregadores" da equipe aberta na cidade, quando a estimativa do quadro "Entregadores novos" passa do que ainda falta na missão, o detalhe do dia mostra "Aumentar a missão para N entregadores" (no bloco da missão e no lugar do "Criar missão", para não criar outra). `aumentar_missao(p_id, p_meta, p_motivo)`: monitorador ou moderador, só a missão da equipe aberta, meta maior (até 500); anota o aumento e avisa quem participa.
- **Detalhe do dia:** "Movimento da cidade" sem o espaço em branco acima da tabela; o motivo da missão sem ponto duplo.

## 0.7.1 (14/12/2026, silenciosa)

Banco: `supabase/v0.7.1-apagar-planejamento.sql` (pode rodar de novo).

- **Apagar o planejamento:** botão no resumo do planejamento do dia (hoje ou dia que vem; pede confirmação). Saem os avisos do dia (os que se repetem ficam pulados só nesse dia), os combinados, os quadros citados e a observação; a missão da equipe continua (`apagar_planejamento_dia`). `estender_repeticoes` só cria o planejamento do dia quando acrescenta um aviso, para o dia apagado não voltar vazio.
- **Resumo do planejamento:** sem o "Onde este planejamento aparece"; título sem maiúscula em cada palavra; "Entregadores combinados" e "Trabalhado para esse dia" com o rótulo em cima, e o vazio vira um tópico; a missão não diz mais "N por dia até" uma data que já passou.
- **Atendimento, Seus registros:** quando todos são do mesmo tipo, o tipo aparece uma vez em cima ("Todos são cadastros.") e a coluna sai; com tipos misturados, a coluna continua.
- **Tarefas para hoje:** "Tempo de um estabelecimento" e "Detalhes de um entregador" saem do quadro de cima e ficam juntos num cartão próprio, com borda âmbar e o selo "Novo" (até 27/12), entre os números e Da equipe (opção B da prévia, com os dois juntos).
- **Suporte, A semana em [cidade]:** "Fique de olho em" com o nome, o motivo embaixo e o número à direita (antes tudo numa linha); "Nada fora do normal" sem caixa dentro de caixa; "Cidades em atenção hoje" com título; sem horário grave hoje, mostra as cidades pelo nível do dia, da maior prioridade para a menor.

- **Calendário:** o dia de hoje ficava mais baixo que os outros (a classe `hoje` pegava a margem do bloco da tela inicial); agora é `e-hoje`, e todos os dias têm o mesmo tamanho. O e2e confere.
- **Marcar os piores horários da semana:** não marca mais na hora; mostra os horários graves dos dias que faltam, cada um com a caixinha, e as opções "Pedir atenção na cidade" (marcada) e "Gerar aviso de convocação"; só grava no **Confirmar** (Cancelar não marca nada).

## 0.7.0 "A semana planejada" (14/12/2026)

Banco: `supabase/v0.7.0-semana.sql` (pode rodar de novo). Prévias aprovadas pelo usuário.

- **Avisos para a equipe por horário:** no mapa do dia, clicar num horário (ou num dos até 3 piores horários) abre a caixa com **Gerar aviso de convocação** (a equipe é lembrada uma hora antes de mandar a mensagem no grupo dos entregadores) e **Pedir atenção na cidade**. Vários por dia, sem quantidade de entregadores. Cada hora marcada fica em `planejamento_faixas` (`marcar_faixas`); as colunas antigas do planejamento continuam em sincronia (`sincronizar_faixas`).
- **Repetir:** os avisos podem se repetir nas próximas 2, 4 ou 8 semanas ou até tirar (`planejamento_repeticoes`, `estender_repeticoes`); "Tirar só desta semana" e "Parar de repetir" (`parar_repeticao`).
- **Planejamento da semana:** botão de semana ao lado de cada linha do Calendário (`semanas_planejamento`, com o status); o detalhe da semana usa os mesmos quadros do dia com os números da semana (`detalhe_semana_calendario`), o mapa de 7 dias por hora (horário grave tracejado, poucos pedidos apagado), "Marcar os piores horários da semana" (atenção, depois a convocação para todos ou alguns), Avisos que vão sair na semana (o mesmo aviso em vários dias numa linha só), **Trabalhado nesta semana**, Observação da semana e **Salvar a semana** (`salvar_semana`, cada dia com algo vira planejamento). Atalho "Planejar esta semana".
- **Citar no planejamento:** todos os quadros, inclusive O que já temos; as citações valem para a semana do dia (`planejamento_citados.semana`/`da_semana`, `citar_no_planejamento(..., p_semana)`).
- **Horário grave:** `horas_graves()` (5+ pedidos, atraso ≥ média + 5 pontos e ≥ 1,3 × a média); `detalhe_dia_calendario` devolve `graves` e `movimento.piores` (até 3); `tarefas_hoje` devolve `piores`.
- **Atendimento, A semana em [cidade]:** Atenção hoje no fim do quadro, só com as cidades com horário grave hoje (cada uma com os horários e a marca "planejado"); Fique de olho em sempre no detalhe; Trabalhado nesta semana e a observação da semana para o suporte; avisos pela faixa.
- **Avisos:** `verificar_avisos_calendario` junta as faixas seguidas: convocação uma hora antes, atenção pela manhã.
- **Testes:** `schema.sql` passa a apagar as 21 tabelas criadas da 009z18 em diante (o banco de teste guardava dados de rodadas que quebraram); o e2e esconde o `navigator.install()` do Chromium novo e usa o dia de Brasília no dado do estabelecimento.

## 0.6.2 (13/12/2026, só banco)

Banco: `supabase/v0.6.2-nome-do-tableau.sql` (pode rodar de novo).

- **Calendário, Começaram a rodar:** quem já tem entrega aparecia só com o ID (o nome vinha do cadastro, que não tem mais nome, ou da ficha); agora cai no nome das entregas do Tableau.

## 0.6.1 (13/12/2026, só front, silenciosa)

- **Calendário:** o detalhe do dia escrevia "null" acima e abaixo do aviso de feriado (as partes vazias do cabeçalho iam para a tela).

## 0.6.0 "Detalhes de um entregador" (13/12/2026)

Banco: `supabase/v0.6.0-detalhes-entregador.sql` (pode rodar de novo). Teste: `npm run test:entregador`.

- **Tarefas para hoje:** o quadro **Detalhes de um entregador**, no formato do Tempo de um estabelecimento: busca por nome ou ID (`lista_entregadores_tableau`), 7 ou 30 dias até o último dia enviado (`detalhes_entregador`): SLA contra a cidade e o período anterior, tempo médio, entregas, atrasos por culpa dele, entregas por hora (marcando os horários com 4% ou mais dos pedidos da cidade em que ele roda em menos de 1 a cada 10 dias), dias da semana (rodou X de Y; fim de semana), tempo médio por dia e lojas em que mais entrega. As lojas vêm do resumo novo `pedidos_resumo_entregador_loja`, preenchido no envio (os últimos 7 dias já entram; os mais antigos, no reenvio).
- **Calendário:** os quadros para planejar o dia ficam da mesma altura; o cabeçalho do Planejamento do dia sem o fundo verde e os títulos de dentro do dia sem as iniciais maiúsculas.

## 0.5.0 "Calendário que planeja" (13/12/2026)

Banco, nesta ordem: `supabase/v0.4.1-aviso-cadastro.sql`, `supabase/v0.5.0-calendario.sql` e `supabase/v0.5.0b-planejamento.sql` (cada um pode rodar de novo). Spec: `docs/specs/calendario.md`. Inclui a 0.4.1, que não chegou a ser publicada.

- **Ativação (0.4.1):** Pendentes é a primeira aba. O Novo cadastro abre numa tela própria pelo botão "+ Novo cadastro" e, depois de enviar, a pessoa continua nele, com **Seus últimos envios** ao lado. O aviso de cadastro novo diz "Cadastro novo em Tobias Barreto, agora são N aguardando análise. Enviado por Fulana." (sem o "sem nome").
- **Calendário, regras de ponto:** o tempo de entrega só pontua quando piora mais de 6 min; o **tempo até associar** dá até 2 pontos (média acima de 5 min; 1,6 min acima da referência), com o ícone da ampulheta. Os dias cujo nível mudou com a regra nova ganham o ícone de histórico por 4 semanas.
- **Calendário, tela:** quadrados do mesmo tamanho; o primeiro quadro do topo é o **Próximo dia de atenção**, com "Gerar planejamento". O detalhe do dia mostra O que já temos, o Movimento da cidade e a Previsão (pedidos, entregadores, até associar e atrasos) e, embaixo, os quadros para planejar o dia (entregadores ativos, bons, que começaram a rodar, novos, tarefas).
- **Planejamento do dia:** horário de atenção, convocação no grupo (com a hora), aviso de atenção, missão, observação e **combinados** com entregadores (ID, turno, horário, valor e forma). Os quadros podem ser **citados** no planejamento. O resumo mostra o que foi planejado e onde aparece. Dia que já passou fica só para leitura.
- **Avisos do calendário:** em dia de risco sem planejamento, o responsável pela cidade (e os sub-responsáveis) recebe um aviso com o horário de mais problema, uma vez por dia; o suporte é avisado nos dias fora da curva. A convocação e o horário de atenção viram avisos gerais na hora certa.
- **Lembrete do adicional combinado:** no dia seguinte, quem combinou vê na Minha fila "Registrar o adicional combinado com Fulano", com Registrar adicional, Feito e Não foi preciso.
- **Tarefas para hoje:** a faixa "Hoje tem planejamento em X" com o resumo e "Ver o planejamento".
- **Atendimento do suporte:** o quadro **A semana em [cidade]** (os 7 dias com a cor do nível, atenção de hoje e o que foi planejado, sem valores) e os quadros do ID, Avisos gerais, Valor do bairro e Seus registros mais finos.

## 0.4.0 "Entregadores mais perto" (12/12/2026, só front)

Sem mudança no banco. Prévia aprovada pelo usuário (Cláudia a4, com partes do Claudinei a3).

- **Ativação → Cadastros:** o Novo cadastro fica em cima, ao lado de **Você enviou hoje** (os cadastros que a pessoa enviou no dia, com a situação de cada um), e os **Pendentes** logo embaixo. As abas ficam Cadastros e Histórico. O endereço antigo `#ativacao/novo` (e a extensão) abre Cadastros.
- **Restrições → Restrições:** a Nova restrição fica em cima, ao lado da prévia da punição e de **Você registrou hoje**, e o **Com restrição agora** logo embaixo. As abas ficam Restrições, Tratativas, Histórico e Regras. `#bloqueios/ativos` abre a aba e rola até o Com restrição agora.
- **Tratativas em tabela:** pílulas com o número (Todas, Comigo, Sua cidade, Preventivas, Encerramento de parceria, Leves acumuladas, Completar dados), uma linha por entregador com a infração e a vez, a cidade, com quem está e quando a restrição termina. **Resolvida** (com nota opcional; na preventiva, libera) e **Mensagem** ficam na linha; em **Ações**: Detalhes (abre o cartão completo embaixo: liberar, completar dados, anexos, corrigir), Realocar (moderador) e Ver a ficha. Nas Concluídas, quem resolveu, quando e a nota.
- **Consultar** saiu das abas: o campo "Consultar por ID ou nome" fica no fim da linha das abas das Restrições e abre a ficha (a tela da consulta continua, com "Corrigir os registros" para IDs com nomes diferentes).
- **Atenção** saiu da tela por enquanto (decisão do usuário). A função `entregadores_atencao` continua no banco; `#bloqueios/atencao` abre Restrições.
- **Celular:** os quadros ficam um por vez (pedido do usuário); lado a lado só a partir de 1024 px. As Tratativas viram blocos abaixo de 1280 px.

## 0.3.0 "Atendimento que acompanha" (12/12/2026)

Banco: `supabase/v0.3.0-atendimento-e-parceiros.sql` (pode rodar de novo).

- **Atendimento, botões do ID:** Enviar cadastro (em verde), Nova restrição, Registrar adicional e Resolução com parceiro, nessa ordem. Restrição preventiva só para quem já entregou (aparece nos pedidos do Tableau ou já teve restrição). **Ver o perfil** para todo ID com nome. **Acompanhar entregador** / Acompanhando (o "de olho nele" dos avisos).
- **Nova tentativa:** cadastro reprovado há 7 dias (contando da reprovação) vira "Nova tentativa", e o responsável pela cidade (sem responsável: os moderadores) recebe um aviso uma vez. No Atendimento: **Reenviou** (verde, devolve para a fila de quem aprova) para todos e **Encerrar a tentativa** (com o motivo) só para monitoramento e moderador. Nos Pendentes, a etiqueta "nova tentativa" e o botão "Encerrar a tentativa". Os que já passaram de 7 dias antes desta versão ficaram marcados sem aviso.
- **Mural de Avisos gerais** no Atendimento, abaixo do Valor do bairro ("Quer fazer um aviso agora? Aproveita que tá vazio."), com a duração escolhida de 15 min a 24 h. O aviso geral (janela) também vai até 24 h.
- **Notícias sobre parceiros** (tela inicial): o primeiro pedido de um parceiro ativado vira notícia em destaque, e quem ativou e o responsável pela cidade recebem um aviso, uma vez. Quem já chamava antes de ser ativado não vira notícia. A conta roda só quando chega envio novo do Tableau ou parceiro novo.
- **Menu:** o item Atendimento saiu da barra lateral. Para o suporte o Atendimento é o Início; monitoramento e moderador entram pelo botão "Visão de atendimento" da tela inicial.

## 0.2.1 "Sua cidade primeiro" (10/12/2026, só front, silenciosa)

- No cartão "cadastros aguardando análise" da Minha fila, o selo com o ícone de local diz quantos são de cidades em que você é responsável ou sub-responsável ("N da sua cidade"), e a prévia começa por eles.
- Em "Ver os cadastros", os da sua cidade vêm primeiro, com "Sua cidade:" e outra cor. Na fila de Pendentes, também vêm primeiro, com a etiqueta "sua cidade"; dentro de cada parte, a ordem de espera continua.

## 0.2.0 "Tarefas pessoais" (10/12/2026)

Banco: `supabase/v0.2.0-tarefas-pessoais.sql` (pode rodar de novo).

- **Tarefa pedida para uma pessoa espera o aceite dela por 24 horas** (pessoas escolhidas ou o responsável pela cidade). Ninguém mais vê enquanto isso. Faltando 2 horas, a pessoa recebe um aviso. Sem aceite, a tarefa vai para a equipe e quem pediu é avisado. Quem recebe pode **Aceitar** ou **Devolver** com o motivo ("Não é da minha cidade", "Precisa de outra pessoa", "Outro"). Pedida para si mesmo, ou quando a própria pessoa é a responsável da cidade, a tarefa já nasce aceita.
- **Continuam indo direto para a equipe:** tarefas sem pessoa escolhida, missões da equipe, recorrentes sem pessoa, resolução com parceiro e as abertas de antes.
- **Aprovar entregadores/parceiros para uma pessoa** conta as aprovações dela desde a criação. Sem aceite, ou devolvida, vira missão da equipe.
- **Minha fila em dois blocos:**
  - **Seu:** Esperando seu aceite (com o relógio das 24 horas), Com você (tarefas, cadastros e tratativas, com prévia de até 3 linhas e "e mais N", retornos, pedidos de cidade) e Que você pediu.
  - **Da equipe:** Missões, Abertas para a equipe, Em andamento com a equipe e Opcionais.
  - Filtros por grupo e o tipo da tarefa acima do título.
- **Nova tarefa:** "Para quem" em todos os tipos, o nome do responsável pela cidade e a frase do que acontece em cada escolha. O aviso de envio diz para quem foi e o prazo de aceite. Cartões de tipo maiores e "Outra tarefa" na largura toda.
- **Tela inicial, Da equipe:** Esperando seu aceite, Missões e as 3 abertas mais antigas, com "Ver a fila" e "+ Nova tarefa".
- **Painel das tarefas:** pedidas para uma pessoa, aceitas em até 24 horas, foram para a equipe sem aceite, devolvidas, e as mesmas colunas por pessoa.
- **Passagem de turno fora da tela por enquanto** (o banco e o código continuam).
- **Tarefas para hoje:**
  - Parceiros com o filtro **Subindo** (voltaram a chamar ou chamando mais, os que mais ganharam pedidos primeiro).
  - As sugestões da restrição preventiva também trazem quem passou de **20% de atrasos** nos últimos 7 dias.
  - O título "Tempo de um estabelecimento" ficou sem a marca Tableau.

## 0.1.9 "Tabelas da tela inicial" (10/12/2026, silenciosa)

Só front.

- **Tarefas para hoje → Entregadores que mais tiram do SLA** virou tabela no estilo do Quero Log (proposta A aprovada pelo usuário): #, entregador (abre a ficha), atrasos dele, entregas, % atrasos, quanto tira do SLA, situação (com ou sem restrição) e o botão **Ações** (Ver os pedidos atrasados, Ver a ficha, Restrição preventiva, Vi, Resolvido).
- **Só entra quem passou de 20% das entregas atrasadas por culpa dele** nos últimos 7 dias (pedido do usuário); sem ninguém, o quadro avisa. O quadro ocupa a largura toda e as Restrições vêm logo abaixo.
- **Parceiros** numa tabela só (chamando menos e pararam de chamar juntos), os que mais perderam pedidos primeiro, com o filtro Todos · Chamando menos · Pararam de chamar e o mesmo botão Ações (Criar tarefa de contato, Registrar acordo, Ver no Monitoramento, Vi, Resolvido).

## 0.1.8b (08/12/2026, silenciosa)

Só front.

- **Tarefas para hoje → Tempo de um estabelecimento** separado e em destaque, como na prévia (pedido do usuário): borda âmbar, espaço em volta e o selo "Novo" até 21/12.

## 0.1.8 "Tempo de um estabelecimento" (08/12/2026, silenciosa)

Banco: `supabase/v0.1.8-tempo-estabelecimento.sql` (só funções novas).

- **Tarefas para hoje → Tempo de um estabelecimento** (prévia aprovada pelo usuário): digite o nome do estabelecimento e veja, no dia escolhido (o mais recente é ontem, os dados chegam com 1 dia de atraso), o tempo médio do pedido (chamado até a entrega), o preparo na loja, a espera do entregador na loja, os pedidos acima de 30 min e o tempo hora a hora.
- Cada número vem comparado com o mesmo dia da semana nas 4 semanas antes e com a cidade no dia.
- Botões: Criar tarefa de contato (já com "Verificar tempo de entrega" e o resumo do dia), Registrar acordo e Ver no Monitoramento.

## 0.1.7 "Preventiva para todos" (08/12/2026, silenciosa)

Banco: `supabase/v0.1.7-preventiva-para-todos.sql` (rodar depois da v0.1.3).

- **Restrição preventiva para todos**: o suporte também registra (Atendimento → ID → "Restrição preventiva", com cidade e observação).
- **A tratativa vai para o responsável pela cidade**: toda preventiva cria a tratativa dele; as que já estavam ativas ganham a delas.
- Liberar a preventiva resolve a tratativa; resolver a tratativa libera a preventiva. Liberar continua só com monitorador e moderador.

## 0.1.6 (07/12/2026, silenciosa)

Só front.

- **Atendimento**: o botão "Com restrição agora" fica sempre ao lado da caixa do ID (antes caía para baixo quando a coluna ficava estreita).

## 0.1.5 (07/12/2026, silenciosa)

Só front.

- **Atendimento → Com restrição agora**: botão "Copiar ID" em cada linha (com prazo e preventiva).
- **Atendimento → Cadastros que você enviou e ainda esperam**: os reprovados que esperam o entregador ganham "Reenviou os dados" (a mesma janela de Pendentes: o cadastro volta para análise sem criar outro).

## 0.1.4 "Cadastros à vista" (07/12/2026, silenciosa)

Só front.

- **Tarefas para hoje → Da equipe**: quadro com os cadastros aguardando aprovação nas cidades da pessoa (o total, quanto cada cidade tem e há quanto tempo espera o mais antigo). "Ir para a fila" abre Pendentes filtrado em "Aguardando análise"; clicar numa cidade filtra também a cidade. Só para quem aprova cadastros (monitorador e moderador da ativação).
- Troca de tela atropelada pela seguinte não deixa mais erro no console (transição abortada).

## 0.1.3 "Restrição preventiva" (07/12/2026, silenciosa)

Banco: `supabase/v0.1.3-restricao-preventiva.sql`. Os telefones dos responsáveis entram por SQL privado (fora do repositório).

- **Restrição preventiva** (Tarefas para hoje): o quadro de restrições ganhou as abas "Em andamento | Preventiva" e não estica mais quando a cidade não tem restrição com prazo (abre na Preventiva). Cada entregador de "Entregadores que mais tiram do SLA" tem o botão "Restrição preventiva" (ou "Com restrição"), que abre o formulário com o ID e a observação preenchidos; os piores tempos sem restrição aparecem como sugeridos. Sem horas e sem prazo: fica até o entregador falar com o responsável da cidade, que libera escrevendo o que foi conversado. Conta como ocorrência de atraso (a próxima restrição por atraso conta a preventiva). Só monitorador e moderador registram e liberam, e só em cidade com responsável.
- **Atendimento → Com restrição agora**: seletor "Com prazo | Preventiva" (o suporte vê e gera a mensagem).
- **Mensagens**: restrição, encerramento e aviso de infração leve terminam com "Dúvidas? Fale com {responsável}: {telefone}." (cidade sem responsável: "Dúvidas? É só responder esta mensagem que a nossa equipe analisa."); modelo novo da restrição preventiva, sem prazo.

## 0.1.2 (07/12/2026, silenciosa)

- **Atendimento**: sem a busca do topo e sem os atalhos (tudo sai do ID). ID que já está na base (ficha, registro, Tableau, aprovado ou com restrição agora) não mostra nada de cadastro ou aprovação e tem "Ver a ficha"; com restrição agora, "Gerar mensagem".
- **Valor do bairro**: logo abaixo do campo do ID; a caixinha "Comparar com o bairro do pedido" abre o bairro que o cliente colocou no pedido e mostra o ajuste (bairro onde entregou menos o do pedido; igual ou menor = sem ajuste).
- **O que aconteceu com o que você registrou**: só os 3 últimos.
- **Visão de atendimento**: botão em Tarefas para hoje; no Atendimento, "Voltar para Tarefas para hoje".
- **Menu**: Monitoramento antes de Entregadores.

## 0.1.1 (06/12/2026, silenciosa)

- **Consultar entregador**: cada restrição da ficha tem "Gerar mensagem" (restrição, encerramento, liberação ou leve; com a tratativa pendente e sua, "Contato feito: concluir a tratativa" depois de copiar).

## 0.1.0 "Cole o ID e pronto" (06/12/2026)

Banco: `supabase/v0.1.0-cole-o-id.sql` e `supabase/v0.1.0b-atendimento.sql`, nesta ordem.

- **Atendimento**: o Início do suporte. Cole o ID e veja o cadastro, as restrições e os atalhos; os formulários (restrição, cadastro, adicional, calculadora) abrem na própria tela. Com restrição agora, o que aconteceu com o que você registrou, seus registros e os cadastros que esperam. Monitorador e moderador das restrições continuam com Tarefas para hoje e chegam ao Atendimento pelo menu.
- **Só o ID**: restrição, adicional e cadastro não pedem o nome; nome e cidade chegam com os dados do Tableau. Cadastro sem nome não é mais "revisar" e não cria tarefa de completar.
- **Reprovação com vários motivos**: um cadastro pode ser reprovado de novo depois de reenviado; a mensagem gerada se apresenta, lista os motivos e diz que basta reenviar. Mensagens sem nome mantêm "Olá, {nome}!".
- **Pendentes**: só o ID com Copiar; quem voltou ao suporte sobe para o topo; reprovado que reenviou mostra o motivo de antes; filtros com contagem.
- **Cadastro que volta**: "Reenviou os dados" e "Voltou ao suporte".
- **Resolução com parceiro**: tarefa para o responsável da cidade, criada pelo Atendimento.
- **Registrar adicional**: duas opções (Bairro cobrado errado, Adicional combinado); sem lançar, o código do pedido é obrigatório (também na extensão).
- **Valor do bairro**: na tela Atendimento (fim da coluna da direita), na Calculadora e no Bairro cobrado errado: escolha a cidade, digite o bairro e veja quanto o entregador recebe, sem comparar dois bairros.
- **Seus registros** (Atendimento): hoje, nesta semana e esperando os dados de amanhã, com a situação de cada registro.
- **Tela inicial**: enquanto Tarefas para hoje carrega, a tela antiga não aparece por baixo.
- **Análises → Registros**: registros por pessoa (moderador vê todos; cada um vê os seus).
